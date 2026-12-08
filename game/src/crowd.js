/**
 * Stadium crowd simulation, goal confetti particles, and net ripple state.
 */

import { PITCH, TEAMS } from './config.js';

export class StadiumCrowd {
  constructor() {
    this.spectators = this._generateSpectators();
    this.particles = [];
    this.excitement = 0; // 0..1 decays over time after a goal or close shot
    this.netRipple = { left: 0, right: 0 };
    this.cameraShake = 0;
  }

  _generateSpectators() {
    const list = [];
    const homeColors = [TEAMS.home.primary, TEAMS.home.secondary, '#f8fafc', '#fca5a5'];
    const awayColors = [TEAMS.away.primary, TEAMS.away.secondary, '#f8fafc', '#93c5fd'];

    // Top and bottom stands
    for (let row = 0; row < 2; row++) {
      const topY = PITCH.y - 26 - row * 16;
      const botY = PITCH.bottom + 24 + row * 16;
      for (let x = PITCH.x + 12; x < PITCH.right - 10; x += 18) {
        const isHome = x < PITCH.centerX;
        const palette = isHome ? homeColors : awayColors;
        list.push({
          x: x + ((row % 2) * 8),
          y: topY,
          color: palette[Math.floor(Math.abs(Math.sin(x * 0.13 + row)) * palette.length) % palette.length],
          phase: x * 0.09 + row * 1.3,
          team: isHome ? 'home' : 'away',
        });
        list.push({
          x: x + ((row % 2) * 8),
          y: botY,
          color: palette[Math.floor(Math.abs(Math.cos(x * 0.17 + row)) * palette.length) % palette.length],
          phase: x * 0.11 + row * 2.1,
          team: isHome ? 'home' : 'away',
        });
      }
    }

    // Left (Home end) and Right (Away end) stands behind goals
    for (let col = 0; col < 2; col++) {
      const leftX = PITCH.x - 52 - col * 18;
      const rightX = PITCH.right + 52 + col * 18;
      for (let y = PITCH.y + 16; y < PITCH.bottom - 14; y += 20) {
        if (Math.abs(y - PITCH.centerY) < PITCH.goalWidth * 0.52) continue;
        list.push({
          x: leftX,
          y: y + col * 6,
          color: homeColors[Math.floor(Math.abs(Math.sin(y * 0.21)) * homeColors.length) % homeColors.length],
          phase: y * 0.12 + col,
          team: 'home',
        });
        list.push({
          x: rightX,
          y: y + col * 6,
          color: awayColors[Math.floor(Math.abs(Math.cos(y * 0.19)) * awayColors.length) % awayColors.length],
          phase: y * 0.14 + col,
          team: 'away',
        });
      }
    }
    return list;
  }

  /** Clears particles, excitement, net ripple, and camera shake for a fresh match. */
  reset() {
    this.particles.length = 0;
    this.excitement = 0;
    this.netRipple.left = 0;
    this.netRipple.right = 0;
    this.cameraShake = 0;
  }

  /** Triggers crowd eruption, confetti, net ripple, and camera shake on goal. */
  triggerGoal(scoringTeam, goalX, goalY) {
    this.excitement = 1.0;
    this.cameraShake = 10;
    if (scoringTeam === 'home') {
      this.netRipple.right = 1.0;
    } else {
      this.netRipple.left = 1.0;
    }

    const palette = scoringTeam === 'home'
      ? [TEAMS.home.primary, TEAMS.home.secondary, '#ffffff']
      : [TEAMS.away.primary, TEAMS.away.secondary, '#ffffff'];

    for (let i = 0; i < 65; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 70 + Math.random() * 240;
      this.particles.push({
        x: goalX,
        y: goalY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        size: 3 + Math.random() * 4,
        color: palette[i % palette.length],
        life: 1.4 + Math.random() * 1.1,
        maxLife: 2.5,
      });
    }
  }

  /** Triggers a smaller crowd gasp on a woodwork hit or close shot. */
  triggerNearMiss() {
    this.excitement = Math.max(this.excitement, 0.45);
    this.cameraShake = Math.max(this.cameraShake, 4);
  }

  /** Advances crowd animation, net ripple, and confetti particles. */
  update(dt) {
    this.excitement = Math.max(0, this.excitement - dt * 0.42);
    this.cameraShake = Math.max(0, this.cameraShake - dt * 24);
    this.netRipple.left = Math.max(0, this.netRipple.left - dt * 1.4);
    this.netRipple.right = Math.max(0, this.netRipple.right - dt * 1.4);

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
      }
    }
  }
}
