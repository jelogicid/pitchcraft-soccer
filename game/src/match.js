/**
 * Match state machine, clock, team rosters, possession/shot/pass stats, and action execution.
 */

import { computeAIForPlayer, findNearestOutfielder, findPassTarget } from './ai.js';
import {
  GOAL_CELEBRATION_SECONDS,
  MATCH_DURATION_SECONDS,
  PHYSICS,
  PITCH,
  PLAYER_STATS,
  TEAMS,
} from './config.js';
import { clamp, createBall, resetBall, resolvePlayerCollisions, stepBallPhysics } from './physics.js';

export class MatchEngine {
  constructor(audio, crowd, statusEl) {
    this.audio = audio;
    this.crowd = crowd;
    this.statusEl = statusEl;

    this.state = 'kickoff'; // 'kickoff' | 'playing' | 'goal' | 'paused' | 'fulltime'
    this.elapsed = 0;
    this.humanIdleTimer = 0;
    this.goalTimer = 0;
    this.lastScorer = null;
    this.toast = { text: '', timer: 0 };

    this.score = { home: 0, away: 0 };
    this.stats = {
      shots: { home: 0, away: 0 },
      passes: { home: 0, away: 0 },
      possessionTime: { home: 0, away: 0 },
    };

    this.ball = createBall();
    this.players = this._createAllPlayers();
    this.controlled = this.players.find((p) => p.team === 'home' && p.role === 'FWD');
    this.passTarget = null;
    this.resetKickoff('home');
  }

  _createAllPlayers() {
    const all = [];
    for (const teamKey of ['home', 'away']) {
      const team = TEAMS[teamKey];
      for (const spec of team.roster) {
        all.push({
          team: teamKey,
          num: spec.num,
          role: spec.role,
          name: spec.name,
          homeX: spec.homeX,
          homeY: spec.homeY,
          x: PITCH.x + spec.homeX * PITCH.width,
          y: PITCH.y + spec.homeY * PITCH.height,
          vx: 0,
          vy: 0,
          facing: team.attackDir > 0 ? 0 : Math.PI,
          stamina: 100,
          stridePhase: Math.random() * Math.PI * 2,
          tackleTimer: 0,
          tackleCooldown: 0,
          stunTimer: 0,
          aiActionTimer: 0.4,
        });
      }
    }
    return all;
  }

  /** Resets the entire match for a fresh kickoff. */
  restartMatch() {
    this.score.home = 0;
    this.score.away = 0;
    this.stats.shots.home = 0;
    this.stats.shots.away = 0;
    this.stats.passes.home = 0;
    this.stats.passes.away = 0;
    this.stats.possessionTime.home = 0;
    this.stats.possessionTime.away = 0;
    this.elapsed = 0;
    this.humanIdleTimer = 0;
    this.lastScorer = null;
    this.toast.text = '';
    this.toast.timer = 0;
    this.crowd.reset();
    this.resetKickoff('home', true);
    this.state = 'playing';
    this.audio.playWhistle(false);
    this._announce('Kickoff! Sundial FC vs Ironvale United.');
  }

  /** Places both teams in kickoff formation and sets the ball on the center spot. */
  resetKickoff(kickoffTeam = 'home', fullStamina = false) {
    resetBall(this.ball, PITCH.centerX, PITCH.centerY, fullStamina);
    for (const p of this.players) {
      let hx = p.homeX;
      if (p.role === 'FWD') {
        hx = p.team === kickoffTeam ? (p.team === 'home' ? 0.485 : 0.515) : (p.team === 'home' ? 0.41 : 0.59);
      }
      p.x = PITCH.x + hx * PITCH.width;
      p.y = PITCH.y + p.homeY * PITCH.height;
      p.vx = 0;
      p.vy = 0;
      p.facing = p.team === 'home' ? 0 : Math.PI;
      p.stamina = fullStamina ? 100 : Math.max(p.stamina, 85);
      p.tackleTimer = 0;
      p.tackleCooldown = 0;
      p.stunTimer = 0;
    }
    this.controlled = this.players.find((p) => p.team === 'home' && p.role === 'FWD');
  }

  _announce(msg) {
    if (this.statusEl) {
      this.statusEl.textContent = msg;
    }
  }

  _showToast(text, duration = 1.4) {
    this.toast.text = text;
    this.toast.timer = duration;
  }

  /** Main per-tick update called at fixed timestep `dt`. */
  update(dt, input) {
    const actions = input.consumeActions();

    if (actions.mute) {
      this.audio.muted = !this.audio.muted;
      if (!this.audio.muted) {
        this.audio.unlock();
      }
      this._showToast(this.audio.muted ? 'SOUND OFF' : 'SOUND ON', 1.1);
    }

    if (typeof this.audio.updateAmbience === 'function') {
      this.audio.updateAmbience(this.crowd.excitement, this.state === 'playing' || this.state === 'goal');
    }

    if (actions.blurPause && this.state === 'playing') {
      this.state = 'paused';
      input.resetShot();
      return;
    }

    if (actions.pause && (this.state === 'playing' || this.state === 'paused')) {
      this.state = this.state === 'playing' ? 'paused' : 'playing';
      input.resetShot();
      if (this.state === 'playing') {
        input.resetMouseAim();
      }
      return;
    }

    if (this.state === 'kickoff') {
      if (actions.startOrRestart || actions.click) {
        this.audio.unlock();
        input.resetShot();
        input.resetMouseAim();
        this.state = 'playing';
        this.audio.playWhistle(false);
        this._announce('Match started!');
      }
      this.crowd.update(dt);
      return;
    }

    if (this.state === 'fulltime') {
      if (actions.startOrRestart || actions.click) {
        this.audio.unlock();
        input.resetShot();
        input.resetMouseAim();
        this.restartMatch();
      }
      this.crowd.update(dt);
      return;
    }

    if (this.state === 'paused') {
      if (actions.click) {
        input.resetShot();
        input.resetMouseAim();
        this.state = 'playing';
      }
      return;
    }

    if (this.toast.timer > 0) {
      this.toast.timer = Math.max(0, this.toast.timer - dt);
    }

    if (this.state === 'goal') {
      this.goalTimer -= dt;
      // Let ball settle inside the net with soft net bounce
      stepBallPhysics(this.ball, dt);
      const netMinX = PITCH.x - PITCH.goalDepth + PHYSICS.ballRadius + 2;
      const netMaxX = PITCH.right + PITCH.goalDepth - PHYSICS.ballRadius - 2;
      const netTopY = PITCH.centerY - PITCH.goalWidth / 2 + PHYSICS.ballRadius + 2;
      const netBotY = PITCH.centerY + PITCH.goalWidth / 2 - PHYSICS.ballRadius - 2;
      if (this.ball.x < netMinX) {
        this.ball.x = netMinX;
        this.ball.vx = Math.abs(this.ball.vx) * 0.3;
      } else if (this.ball.x > netMaxX) {
        this.ball.x = netMaxX;
        this.ball.vx = -Math.abs(this.ball.vx) * 0.3;
      }
      if (this.ball.y < netTopY) {
        this.ball.y = netTopY;
        this.ball.vy = Math.abs(this.ball.vy) * 0.35;
      } else if (this.ball.y > netBotY) {
        this.ball.y = netBotY;
        this.ball.vy = -Math.abs(this.ball.vy) * 0.35;
      }
      this.crowd.update(dt);
      if (this.goalTimer <= 0) {
        const concededBy = this.lastScorer?.team === 'home' ? 'away' : 'home';
        this.resetKickoff(concededBy);
        this.state = 'playing';
        this.audio.playWhistle(false);
      }
      return;
    }

    // Playing state
    this.elapsed += dt;
    if (this.elapsed >= MATCH_DURATION_SECONDS) {
      this.elapsed = MATCH_DURATION_SECONDS;
      this.state = 'fulltime';
      this.ball.owner = null;
      this.audio.playWhistle(true);
      this._announce(`Full time! Sundial FC ${this.score.home} - ${this.score.away} Ironvale United.`);
      return;
    }

    if (this.ball.owner) {
      this.stats.possessionTime[this.ball.owner.team] += dt;
    } else if (this.ball.lastTouchTeam) {
      this.stats.possessionTime[this.ball.lastTouchTeam] += dt * 0.5;
    }

    this._handleHumanControls(dt, input, actions);
    this._updateAllPlayers(dt);
    this._handleBallCapture();
    resolvePlayerCollisions(this.players, this.controlled);

    const event = stepBallPhysics(this.ball, dt);
    if (event) {
      this._handlePhysicsEvent(event);
    }

    this.crowd.update(dt);
  }

  _handleHumanControls(dt, input, actions) {
    // Auto-switch to home outfield player who has the ball
    if (this.ball.owner && this.ball.owner.team === 'home' && this.ball.owner.role !== 'GK') {
      this.controlled = this.ball.owner;
    }

    const ctrl = this.controlled;
    const aimAngle = input.mouse.aimActive
      ? Math.atan2(input.mouse.y - ctrl.y, input.mouse.x - ctrl.x)
      : ctrl.facing;

    this.passTarget = this.ball.owner === ctrl ? findPassTarget(ctrl, this.players, aimAngle) : null;

    if (actions.switchOrTackle) {
      if (this.ball.owner === ctrl) {
        // Quick pass if already on ball
      } else if (!this.ball.owner || this.ball.owner.team === 'away') {
        const distToBall = Math.hypot(this.ball.x - ctrl.x, this.ball.y - ctrl.y);
        if (distToBall < 75 && ctrl.tackleCooldown <= 0) {
          this._triggerTackle(ctrl, Math.atan2(this.ball.y - ctrl.y, this.ball.x - ctrl.x));
        } else {
          const nearest = findNearestOutfielder(this.players, 'home', this.ball.x, this.ball.y, ctrl);
          if (nearest) this.controlled = nearest;
        }
      }
    }

    if (this.ball.owner === ctrl) {
      if (actions.pass) {
        const target = this.passTarget || findPassTarget(ctrl, this.players, ctrl.facing);
        if (target) {
          this._executePass(ctrl, target);
        } else {
          this._executeKick(ctrl, aimAngle, 0.35, false);
        }
      } else if (actions.shot) {
        this._executeKick(ctrl, aimAngle, actions.shot.power, true);
      }
    }

    // Apply human movement to controlled player (or hand off to AI after 1.5s idle)
    const move = input.getMovement();
    const hasHumanInput =
      Math.abs(move.x) > 0.01 ||
      Math.abs(move.y) > 0.01 ||
      move.sprint ||
      actions.pass ||
      actions.shot ||
      actions.switchOrTackle ||
      input.mouse.aimActive;
    if (hasHumanInput) {
      this.humanIdleTimer = 0;
    } else {
      this.humanIdleTimer += dt;
    }

    if (this.humanIdleTimer <= 1.5) {
      this._movePlayer(ctrl, move.x, move.y, move.sprint, dt);
    }
  }

  _updateAllPlayers(dt) {
    const isIdle = this.humanIdleTimer > 1.5;
    const homePresser = findNearestOutfielder(
      this.players,
      'home',
      this.ball.x,
      this.ball.y,
      isIdle ? null : this.controlled
    );
    const awayPresser = findNearestOutfielder(this.players, 'away', this.ball.x, this.ball.y);

    for (const p of this.players) {
      if (p.tackleTimer > 0) p.tackleTimer = Math.max(0, p.tackleTimer - dt);
      if (p.tackleCooldown > 0) p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
      if (p.stunTimer > 0) {
        p.stunTimer = Math.max(0, p.stunTimer - dt);
        p.vx *= 0.85;
        p.vy *= 0.85;
        p.x = clamp(p.x + p.vx * dt, PITCH.x - 10, PITCH.right + 10);
        p.y = clamp(p.y + p.vy * dt, PITCH.y - 10, PITCH.bottom + 10);
        continue;
      }

      if (p === this.controlled && !isIdle) continue;

      const presser = p.team === 'home' ? homePresser : awayPresser;
      const decision = computeAIForPlayer(p, this.players, this.ball, presser, dt);

      if (decision.action) {
        if (decision.action.type === 'pass') {
          this._executePass(p, decision.action.target);
        } else if (decision.action.type === 'shoot') {
          this._executeKick(p, decision.action.angle, decision.action.power, true);
        } else if (decision.action.type === 'tackle') {
          this._triggerTackle(p, Math.atan2(this.ball.y - p.y, this.ball.x - p.x));
        }
      }

      this._movePlayer(p, decision.moveX, decision.moveY, decision.sprint, dt);
    }
  }

  _movePlayer(p, dirX, dirY, wantsSprint, dt) {
    if (p.tackleTimer > 0) {
      p.x = clamp(p.x + p.vx * dt, PITCH.x - 10, PITCH.right + 10);
      p.y = clamp(p.y + p.vy * dt, PITCH.y - 10, PITCH.bottom + 10);
      return;
    }

    const moving = Math.hypot(dirX, dirY) > 0.05;
    const canSprint = wantsSprint && moving && p.stamina > PLAYER_STATS.staminaMinToSprint;
    if (canSprint) {
      p.stamina = Math.max(0, p.stamina - PLAYER_STATS.staminaDrainPerSec * dt);
    } else {
      p.stamina = Math.min(100, p.stamina + PLAYER_STATS.staminaRegenPerSec * dt);
    }

    let speed = PLAYER_STATS.baseSpeed;
    if (canSprint) speed *= PLAYER_STATS.sprintMultiplier;
    if (this.ball.owner === p) speed *= PLAYER_STATS.dribbleSpeedFactor;

    const targetVx = moving ? dirX * speed : 0;
    const targetVy = moving ? dirY * speed : 0;
    const accel = Math.min(1, dt * 12);
    p.vx += (targetVx - p.vx) * accel;
    p.vy += (targetVy - p.vy) * accel;

    p.x = clamp(p.x + p.vx * dt, PITCH.x - 8, PITCH.right + 8);
    p.y = clamp(p.y + p.vy * dt, PITCH.y - 8, PITCH.bottom + 8);

    const actualSpeed = Math.hypot(p.vx, p.vy);
    if (actualSpeed > 15) {
      p.facing = Math.atan2(p.vy, p.vx);
      p.stridePhase += actualSpeed * dt * 0.09;
    }
  }

  _triggerTackle(p, angle) {
    p.facing = angle;
    p.tackleTimer = 0.22;
    p.tackleCooldown = PHYSICS.tackleCooldown;
    const burst = PLAYER_STATS.baseSpeed * PLAYER_STATS.sprintMultiplier * PHYSICS.tackleSpeedBoost;
    p.vx = Math.cos(angle) * burst;
    p.vy = Math.sin(angle) * burst;
    if (typeof this.audio.playTackle === 'function') {
      this.audio.playTackle();
    }
  }

  _executePass(passer, target) {
    const leadX = target.x + target.vx * 0.22;
    const leadY = target.y + target.vy * 0.22;
    const dx = leadX - passer.x;
    const dy = leadY - passer.y;
    const dist = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    const speed = clamp(240 + dist * 1.15, PHYSICS.passMinSpeed, PHYSICS.passMaxSpeed);

    this.ball.owner = null;
    this.ball.pickupCooldown = 0.16;
    this.ball.lastTouchTeam = passer.team;
    this.ball.lastTouchPlayer = passer;
    this.ball.vx = Math.cos(angle) * speed;
    this.ball.vy = Math.sin(angle) * speed;
    this.ball.vz = 45; // Crisp slight lift off the boot
    passer.facing = angle;

    this.stats.passes[passer.team]++;
    this.audio.playKick(0.35);

    if (passer.team === 'home' && target.role !== 'GK') {
      this.controlled = target;
    }
  }

  _executeKick(shooter, angle, power, isShot) {
    const speed = PHYSICS.shotMinSpeed + power * (PHYSICS.shotMaxSpeed - PHYSICS.shotMinSpeed);
    const loft = isShot ? 85 + power * (PHYSICS.shotMaxLoft - 85) : 40;

    this.ball.owner = null;
    this.ball.pickupCooldown = 0.2;
    this.ball.lastTouchTeam = shooter.team;
    this.ball.lastTouchPlayer = shooter;
    this.ball.vx = Math.cos(angle) * speed;
    this.ball.vy = Math.sin(angle) * speed;
    this.ball.vz = loft;
    shooter.facing = angle;

    if (isShot) {
      this.stats.shots[shooter.team]++;
    }
    this.audio.playKick(power);
  }

  _handleBallCapture() {
    // Loose ball pickup or GK save (pick closest eligible player, not array order)
    if (!this.ball.owner) {
      let bestPlayer = null;
      let bestDist = Infinity;
      let bestIsGKSave = false;
      for (const p of this.players) {
        if (p.stunTimer > 0) continue;
        const isGKSave = p.role === 'GK' && this.ball.lastTouchTeam && this.ball.lastTouchTeam !== p.team;
        if (this.ball.pickupCooldown > 0 && !isGKSave) continue;
        const maxZ = p.role === 'GK' ? 40 : 28;
        if (this.ball.z > maxZ) continue;
        const reach = p.role === 'GK'
          ? PHYSICS.playerRadius + (p.team === 'home' ? 25 : 24)
          : PHYSICS.playerRadius + 7;
        const d = Math.hypot(this.ball.x - p.x, this.ball.y - p.y);
        if (d <= reach && d < bestDist) {
          bestDist = d;
          bestPlayer = p;
          bestIsGKSave = isGKSave;
        }
      }
      if (bestPlayer) {
        this.ball.owner = bestPlayer;
        this.ball.lastTouchTeam = bestPlayer.team;
        this.ball.lastTouchPlayer = bestPlayer;
        bestPlayer.aiActionTimer = bestPlayer.role === 'GK' ? 0.55 : 0.45;
        if (bestIsGKSave && typeof this.audio.playSave === 'function') {
          this.audio.playSave();
        }
        if (bestPlayer.team === 'home' && bestPlayer.role !== 'GK') {
          this.controlled = bestPlayer;
        }
      }
      return;
    }

    if (this.ball.pickupCooldown > 0) return;

    // Dispossess via tackle or close press
    const carrier = this.ball.owner;
    for (const p of this.players) {
      if (p.team === carrier.team || p.stunTimer > 0) continue;
      const d = Math.hypot(p.x - carrier.x, p.y - carrier.y);
      const stealDist = p.tackleTimer > 0 ? PHYSICS.tackleReach : PHYSICS.playerRadius * 1.45;
      if (d <= stealDist) {
        carrier.stunTimer = 0.45;
        this.ball.owner = p;
        this.ball.pickupCooldown = 0.22;
        this.ball.lastTouchTeam = p.team;
        this.ball.lastTouchPlayer = p;
        this.audio.playKick(0.25);
        if (p.team === 'home' && p.role !== 'GK') {
          this.controlled = p;
        }
        return;
      }
    }
  }

  _handlePhysicsEvent(event) {
    if (event.type === 'post') {
      this.audio.playPostClang();
      this.crowd.triggerNearMiss();
      this._showToast('OFF THE WOODWORK!', 1.2);
      return;
    }

    if (event.type === 'goal') {
      const scoringTeam = event.scoringTeam;
      this.score[scoringTeam]++;
      this.state = 'goal';
      this.goalTimer = GOAL_CELEBRATION_SECONDS;
      this.ball.owner = null;
      this.ball.vx *= 0.25;
      this.ball.vy *= 0.25;

      const scorer = this.ball.lastTouchPlayer && this.ball.lastTouchPlayer.team === scoringTeam
        ? this.ball.lastTouchPlayer
        : this.players.find((p) => p.team === scoringTeam && p.role === 'FWD');

      const minute = Math.min(90, Math.max(1, Math.ceil((this.elapsed / MATCH_DURATION_SECONDS) * 90)));
      this.lastScorer = {
        team: scoringTeam,
        name: scorer.name,
        num: scorer.num,
        minute,
      };

      this.crowd.triggerGoal(scoringTeam, event.goalX, event.goalY);
      this.audio.playWhistle(true);
      this.audio.playCrowdRoar();
      this._announce(`GOAL! ${TEAMS[scoringTeam].name} scores! ${this.score.home} - ${this.score.away}`);
      return;
    }

    if (event.type === 'out') {
      resetBall(this.ball, event.x, event.y);
      const label = event.restart === 'corner' ? 'CORNER KICK' : event.restart === 'goalkick' ? 'GOAL KICK' : 'THROW-IN';
      this._showToast(label, 1.0);
    }
  }
}
