/**
 * Tactical 5v5 AI: formation anchors, supporting runs, pressing, goalkeeping, and pass targeting.
 */

import { PHYSICS, PITCH, PLAYER_STATS } from './config.js';
import { clamp } from './physics.js';

/**
 * Selects the best teammate to receive a pass based on aim direction and openness.
 */
export function findPassTarget(passer, players, aimAngle) {
  let best = null;
  let bestScore = -Infinity;
  const aimX = Math.cos(aimAngle);
  const aimY = Math.sin(aimAngle);

  for (const p of players) {
    if (p.team !== passer.team || p === passer) continue;
    const dx = p.x - passer.x;
    const dy = p.y - passer.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 28 || dist > 560) continue;

    const dirDot = (dx / dist) * aimX + (dy / dist) * aimY;
    const angleScore = dirDot * 2.2;
    const distScore = 1 - Math.abs(dist - 190) / 420;
    const roleBonus = p.role === 'GK' ? -0.5 : 0.25;
    const score = angleScore + distScore + roleBonus;

    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best;
}

/**
 * Picks the outfield player on `team` closest to the ball (or predicted ball position).
 */
export function findNearestOutfielder(players, team, x, y, exclude = null) {
  let best = null;
  let bestDist = Infinity;
  for (const p of players) {
    if (p.team !== team || p.role === 'GK' || p === exclude) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

/**
 * Computes desired movement and AI actions (pass / shoot / tackle) for a non-human player.
 */
export function computeAIForPlayer(player, players, ball, nearestPresser, dt) {
  const isHome = player.team === 'home';
  const attackDir = isHome ? 1 : -1;
  const ownGoalX = isHome ? PITCH.x + 22 : PITCH.right - 22;
  const targetGoalX = isHome ? PITCH.right : PITCH.x;

  // Goalkeeper AI
  if (player.role === 'GK') {
    if (ball.owner === player) {
      // Distribute quickly to an outfield teammate
      player.aiActionTimer -= dt;
      if (player.aiActionTimer <= 0) {
        const mate = findPassTarget(player, players, isHome ? 0 : Math.PI);
        if (mate) {
          return { moveX: 0, moveY: 0, sprint: false, action: { type: 'pass', target: mate } };
        }
      }
      return { moveX: 0, moveY: 0, sprint: false, action: null };
    }

    const goalHalf = PITCH.goalWidth * 0.45;
    const ballNearBox = Math.abs(ball.x - ownGoalX) < 160 && Math.abs(ball.y - PITCH.centerY) < 175;
    const looseAndClose = !ball.owner && Math.hypot(ball.x - player.x, ball.y - player.y) < 135;
    const shotIncoming = !ball.owner && (isHome ? ball.vx < -120 : ball.vx > 120) && Math.abs(ball.x - ownGoalX) < 440;
    let predictedY = ball.y;
    if (shotIncoming && Math.abs(ball.vx) > 20) {
      const tHit = clamp((ownGoalX - ball.x) / ball.vx, 0, 0.55);
      predictedY = ball.y + ball.vy * tHit;
    }
    const desiredY = clamp(predictedY, PITCH.centerY - goalHalf, PITCH.centerY + goalHalf);

    let tx = ownGoalX;
    let ty = desiredY;
    let sprint = shotIncoming;
    if (looseAndClose && ballNearBox) {
      tx = ball.x;
      ty = ball.y;
      sprint = true;
    }
    const dx = tx - player.x;
    const dy = ty - player.y;
    const d = Math.hypot(dx, dy);
    if (d < 3) return { moveX: 0, moveY: 0, sprint: false, action: null };
    return { moveX: dx / d, moveY: dy / d, sprint, action: null };
  }

  // If this AI player currently has the ball
  if (ball.owner === player) {
    const distToGoal = Math.hypot(targetGoalX - player.x, PITCH.centerY - player.y);
    const nearestOpp = findNearestOutfielder(players, isHome ? 'away' : 'home', player.x, player.y);
    const oppDist = nearestOpp ? Math.hypot(nearestOpp.x - player.x, nearestOpp.y - player.y) : 999;

    // Shoot when in range with space (balanced Home/Away with slight Home edge)
    const shootRange = 220;
    const closeRange = 150;
    if (distToGoal < shootRange && (oppDist > 52 || distToGoal < closeRange)) {
      const spread = isHome ? 1.22 : 1.26;
      const aimY = PITCH.centerY + (Math.random() - 0.5) * (PITCH.goalWidth * spread);
      const angle = Math.atan2(aimY - player.y, targetGoalX - player.x);
      const basePower = isHome
        ? clamp(0.43 + (1 - distToGoal / 240) * 0.26, 0.41, 0.69)
        : clamp(0.41 + (1 - distToGoal / 240) * 0.26, 0.39, 0.67);
      return {
        moveX: Math.cos(angle),
        moveY: Math.sin(angle),
        sprint: true,
        action: { type: 'shoot', angle, power: basePower },
      };
    }

    // Pass if pressured
    if (oppDist < 58) {
      const forwardAngle = isHome ? 0 : Math.PI;
      const mate = findPassTarget(player, players, forwardAngle);
      if (mate && (mate.x - player.x) * attackDir > -45) {
        return {
          moveX: attackDir,
          moveY: 0,
          sprint: false,
          action: { type: 'pass', target: mate },
        };
      }
    }

    // Dribble toward attacking third, weaving slightly away from nearest defender
    let steerY = (PITCH.centerY - player.y) * 0.004;
    if (nearestOpp && oppDist < 120) {
      steerY += player.y < nearestOpp.y ? -0.55 : 0.55;
    }
    const moveLen = Math.hypot(attackDir, steerY);
    return {
      moveX: attackDir / moveLen,
      moveY: steerY / moveLen,
      sprint: (isHome ? player.stamina > 38 && oppDist < 140 : player.stamina > 42 && oppDist < 135),
      action: null,
    };
  }

  // Off-ball movement: press if designated presser, else hold/support formation
  const teamHasBall = ball.owner && ball.owner.team === player.team;
  if (player === nearestPresser && !teamHasBall) {
    const targetX = ball.owner ? ball.owner.x : ball.x;
    const targetY = ball.owner ? ball.owner.y : ball.y;
    const dx = targetX - player.x;
    const dy = targetY - player.y;
    const d = Math.hypot(dx, dy);
    const tackleRange = PHYSICS.tackleReach + 5;
    const shouldTackle = ball.owner && ball.owner.team !== player.team && d < tackleRange && player.tackleCooldown <= 0;
    // Jockey only inside tackleRange so defenders never deadlock out of reach
    if (ball.owner && d < PHYSICS.playerRadius * 1.75) {
      return {
        moveX: 0,
        moveY: 0,
        sprint: false,
        action: shouldTackle ? { type: 'tackle' } : null,
      };
    }
    return {
      moveX: d > 2 ? dx / d : 0,
      moveY: d > 2 ? dy / d : 0,
      sprint: (isHome ? d > 50 : d > 55) && player.stamina > PLAYER_STATS.staminaMinToSprint + 10,
      action: shouldTackle ? { type: 'tackle' } : null,
    };
  }

  // Dynamic formation anchor shifted by ball position
  const ballNormX = (ball.x - PITCH.x) / PITCH.width;
  const ballNormY = (ball.y - PITCH.y) / PITCH.height;
  const defendBias = !teamHasBall ? (isHome ? -0.04 : -0.035) : 0;
  const shiftX = (ballNormX - 0.5) * (teamHasBall ? 0.24 : 0.18) + (teamHasBall ? attackDir * 0.11 : -attackDir * 0.06 + defendBias);
  const shiftY = (ballNormY - 0.5) * 0.24;

  // Off-ball DEF tracks goal-side of the ball to prevent uncontested breakaways
  let targetX = PITCH.x + clamp(player.homeX + shiftX, 0.08, 0.92) * PITCH.width;
  let targetY = PITCH.y + clamp(player.homeY + shiftY, 0.1, 0.9) * PITCH.height;
  if (!teamHasBall && player.role === 'DEF') {
    const goalLineX = isHome ? PITCH.x + 95 : PITCH.right - 95;
    targetX = goalLineX + (ball.x - goalLineX) * 0.28;
    targetY = clamp(PITCH.centerY + (ball.y - PITCH.centerY) * 0.55, PITCH.y + 80, PITCH.bottom - 80);
  }
  const dx = targetX - player.x;
  const dy = targetY - player.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 10) {
    return { moveX: 0, moveY: 0, sprint: false, action: null };
  }
  return {
    moveX: dx / dist,
    moveY: dy / dist,
    sprint: dist > 120 && player.stamina > 42,
    action: null,
  };
}
