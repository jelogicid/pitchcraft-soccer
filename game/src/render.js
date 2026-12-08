/**
 * 2D Canvas renderer for Pitchcraft Soccer (1280x720 logical space).
 * Draws stadium stands, mowed pitch, 2.5D goals, players, rising ball, HUD, and overlays.
 */

import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  MATCH_DURATION_SECONDS,
  PHYSICS,
  PITCH,
  TEAMS,
} from './config.js';

export class MatchRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }

  /** Renders a complete frame of the match. */
  render(match, input, timeSec) {
    const ctx = this.ctx;
    ctx.save();

    // Midnight stadium concrete / dark apron
    ctx.fillStyle = '#070c14';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Subtle camera shake on goal or woodwork hit
    if (match.crowd.cameraShake > 0.2) {
      const mag = match.crowd.cameraShake;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    this._drawStands(ctx, match.crowd, timeSec);
    this._drawPitch(ctx);
    this._drawPassAndAimGuides(ctx, match, input);
    this._drawPlayers(ctx, match);
    this._drawBall(ctx, match.ball);
    this._drawGoals(ctx, match.crowd, timeSec);
    this._drawParticles(ctx, match.crowd.particles);
    this._drawFloodlights(ctx, timeSec, match);

    ctx.restore();

    this._drawScoreboard(ctx, match, timeSec);
    this._drawBottomHud(ctx, match);
    this._drawOverlays(ctx, match);
  }

  _drawStands(ctx, crowd, timeSec) {
    // Night-match track / perimeter apron around pitch
    ctx.fillStyle = '#0d1a26';
    ctx.fillRect(PITCH.x - 42, PITCH.y - 20, PITCH.width + 84, PITCH.height + 40);

    // Tiered concrete bleachers (top, bottom, left, right)
    const drawTieredStand = (x, y, w, h, horizontal) => {
      ctx.fillStyle = '#0b1320';
      ctx.fillRect(x, y, w, h);
      // Stepped tier shading
      ctx.fillStyle = '#111d30';
      if (horizontal) {
        ctx.fillRect(x, y + 6, w, h * 0.42);
        ctx.fillStyle = '#16243a';
        ctx.fillRect(x, y + h * 0.56, w, h * 0.34);
      } else {
        ctx.fillRect(x + 8, y, w * 0.42, h);
        ctx.fillStyle = '#16243a';
        ctx.fillRect(x + w * 0.56, y, w * 0.34, h);
      }
      // Concrete stair aisles
      ctx.fillStyle = 'rgba(148, 163, 184, 0.14)';
      if (horizontal) {
        for (let sx = x + 90; sx < x + w - 40; sx += 155) {
          ctx.fillRect(sx, y + 2, 10, h - 4);
        }
      } else {
        for (let sy = y + 65; sy < y + h - 40; sy += 135) {
          if (Math.abs(sy - PITCH.centerY) < PITCH.goalWidth * 0.56) continue;
          ctx.fillRect(x + 2, sy, w - 4, 10);
        }
      }
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, y, w, h);
    };

    drawTieredStand(PITCH.x - 70, PITCH.y - 60, PITCH.width + 140, 50, true);
    drawTieredStand(PITCH.x - 70, PITCH.bottom + 10, PITCH.width + 140, 50, true);
    drawTieredStand(PITCH.x - 90, PITCH.y, 82, PITCH.height, false);
    drawTieredStand(PITCH.right + 8, PITCH.y, 82, PITCH.height, false);

    // Team-branded stand banners (Sundial left, Ironvale right)
    const drawBanner = (bx, by, bw, bh, bg, border, text, textColor) => {
      ctx.fillStyle = bg;
      this._roundRect(ctx, bx, by, bw, bh, 4);
      ctx.fill();
      ctx.strokeStyle = border;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = textColor;
      ctx.font = 'bold 9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, bx + bw / 2, by + bh / 2 + 0.5);
    };

    // Top & bottom stand banners (placed in clear HUD margins)
    drawBanner(185, 16, 120, 15, '#991b1b', '#f6c445', 'SUNDIAL FC', '#f6c445');
    drawBanner(975, 16, 120, 15, '#1d4ed8', '#ffffff', 'IRONVALE UTD', '#ffffff');

    drawBanner(150, 690, 120, 15, '#991b1b', '#f6c445', 'SUNDIAL FC', '#f6c445');
    drawBanner(998, 690, 86, 15, '#1d4ed8', '#ffffff', 'IRONVALE UTD', '#ffffff');

    // Team-branded LED advertising boards along touchlines
    ctx.fillStyle = '#090d16';
    ctx.fillRect(PITCH.x - 10, PITCH.y - 12, PITCH.width + 20, 8);
    ctx.fillRect(PITCH.x - 10, PITCH.bottom + 4, PITCH.width + 20, 8);
    for (let x = PITCH.x; x < PITCH.right; x += 130) {
      const isHomeHalf = x < PITCH.centerX;
      ctx.fillStyle = isHomeHalf ? '#f6c445' : '#38bdf8';
      ctx.fillRect(x + 8, PITCH.y - 10, 48, 4);
      ctx.fillStyle = isHomeHalf ? '#d9383a' : '#2563eb';
      ctx.fillRect(x + 62, PITCH.y - 10, 56, 4);
      ctx.fillStyle = isHomeHalf ? '#d9383a' : '#2563eb';
      ctx.fillRect(x + 8, PITCH.bottom + 6, 56, 4);
      ctx.fillStyle = isHomeHalf ? '#f6c445' : '#e0f2fe';
      ctx.fillRect(x + 70, PITCH.bottom + 6, 48, 4);
    }

    // Spectators as shoulder + head figures — bigger than before, with
    // raised arms, scarves, flags and tifo card blocks, so the crowd reads
    // as people, not dots, in a 1280x720 screenshot.
    const skinTones = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'];
    const cheering = crowd.excitement > 0.25;
    for (const s of crowd.spectators) {
      const bounceSpeed = 4 + crowd.excitement * 12;
      const bounceAmp = 1.0 + crowd.excitement * 5.5;
      const dy = Math.abs(Math.sin(timeSec * bounceSpeed + s.phase) * bounceAmp);
      const sy = s.y - dy;
      const hash = Math.abs(Math.sin(s.phase * 7.3));
      const hash2 = Math.abs(Math.sin(s.phase * 3.1));
      const hash3 = Math.abs(Math.sin(s.phase * 11.7));

      // Tifo card mosaic: edge blocks of the top & bottom stands hold up
      // team-coloured cards above their heads. (The scoreboard sits
      // mid-top-stand and the HUD pill mid-bottom-stand, so the blocks
      // stay at the edges where they stay visible.)
      const inTopTifo = sy < PITCH.y && ((s.x > 70 && s.x < 330) || (s.x > 950 && s.x < 1210));
      const inBotTifo = sy > PITCH.bottom && ((s.x > 110 && s.x < 270) || (s.x > 1000 && s.x < 1080));
      if (inTopTifo || inBotTifo) {
        const homeBlock = s.x < PITCH.centerX;
        ctx.fillStyle = homeBlock
          ? (Math.floor(s.x / 18) % 2 === 0 ? '#f6c445' : '#991b1b')
          : (Math.floor(s.x / 18) % 2 === 0 ? '#ffffff' : '#1d4ed8');
        ctx.fillRect(s.x - 5.5, sy - 14.5, 11, 8);
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.5)';
        ctx.lineWidth = 1;
        ctx.strokeRect(s.x - 5.5, sy - 14.5, 11, 8);
      }

      // Raised arms for a fraction of the crowd (more when cheering)
      if (hash > 0.62 || (cheering && hash > 0.35)) {
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(s.x - 4.5, sy - 1);
        ctx.lineTo(s.x - 8, sy - 9);
        ctx.moveTo(s.x + 4.5, sy - 1);
        ctx.lineTo(s.x + 8, sy - 9);
        ctx.stroke();
      }

      // Shoulders / torso pill (bigger than before)
      ctx.fillStyle = s.color;
      this._roundRect(ctx, s.x - 6.5, sy - 2, 13, 7.5, 3.5);
      ctx.fill();

      // Head
      const skin = skinTones[Math.floor(Math.abs(s.phase * 13)) % skinTones.length];
      ctx.fillStyle = skin;
      ctx.beginPath();
      ctx.arc(s.x, sy - 4.4, 3.4, 0, Math.PI * 2);
      ctx.fill();

      // Cheering scarf during excitement, plus scarves for some fans
      if ((cheering && Math.sin(s.phase * 5) > -0.2) || hash2 > 0.78) {
        ctx.fillStyle = s.team === 'home' ? '#f6c445' : '#ffffff';
        ctx.fillRect(s.x - 7, sy - 9.5, 14, 2.4);
      }

      // Small team flag on a pole for a few fans
      if (hash3 > 0.965) {
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(s.x + 6, sy - 2);
        ctx.lineTo(s.x + 6, sy - 14);
        ctx.stroke();
        ctx.fillStyle = s.team === 'home' ? '#d9383a' : '#2563eb';
        ctx.beginPath();
        ctx.moveTo(s.x + 6, sy - 14);
        ctx.lineTo(s.x + 14, sy - 11.5);
        ctx.lineTo(s.x + 6, sy - 9);
        ctx.closePath();
        ctx.fill();
      }
    }
  }


  _drawPitch(ctx) {
    const stripeCount = 12;
    const stripeW = PITCH.width / stripeCount;
    for (let i = 0; i < stripeCount; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#0a3a20' : '#0e4c25';
      ctx.fillRect(PITCH.x + i * stripeW, PITCH.y, stripeW + 0.5, PITCH.height);
    }

    // Floodlight pools: warm light falling on the pitch under the lights.
    // Pools must READ in a 1280x720 screenshot, so they are strong and warm:
    // one bright ellipse under each corner tower plus a broad center wash.
    // (Scaled radial gradients -> elliptical pools; night feel kept by the
    // dark stripes and the vignette drawn later.)
    // Four DISTINCT quarter pools with a sharper falloff and dark gaps
    // between them, so each pool READS as a pool instead of merging into
    // one uniform wash (v1's pools overlapped and just made the whole
    // pitch brighter green). Midfield stays darker on purpose: the lit
    // quarters frame the dark center circle.
    const drawPool = (cx, cy, rx, ry, peak) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(rx / ry, 1);
      const pool = ctx.createRadialGradient(0, 0, 10, 0, 0, ry);
      pool.addColorStop(0, `rgba(255, 244, 200, ${peak})`);
      pool.addColorStop(0.5, `rgba(255, 242, 195, ${(peak * 0.78).toFixed(3)})`);
      pool.addColorStop(0.8, `rgba(255, 240, 190, ${(peak * 0.14).toFixed(3)})`);
      pool.addColorStop(1, 'rgba(255, 240, 190, 0)');
      ctx.fillStyle = pool;
      ctx.fillRect(-ry, -ry, ry * 2, ry * 2);
      ctx.restore();
    };
    // One pool per pitch quarter (centers at the quarter points)
    drawPool(PITCH.x + 265, PITCH.y + 139, 250, 130, 0.42);
    drawPool(PITCH.right - 265, PITCH.y + 139, 250, 130, 0.42);
    drawPool(PITCH.x + 265, PITCH.bottom - 139, 250, 130, 0.42);
    drawPool(PITCH.right - 265, PITCH.bottom - 139, 250, 130, 0.42);

    // Subtle team-half atmospheric tint near goal areas
    const homeGlow = ctx.createLinearGradient(PITCH.x, 0, PITCH.x + 180, 0);
    homeGlow.addColorStop(0, 'rgba(217, 56, 58, 0.10)');
    homeGlow.addColorStop(1, 'rgba(217, 56, 58, 0)');
    ctx.fillStyle = homeGlow;
    ctx.fillRect(PITCH.x, PITCH.y, 180, PITCH.height);

    const awayGlow = ctx.createLinearGradient(PITCH.right, 0, PITCH.right - 180, 0);
    awayGlow.addColorStop(0, 'rgba(37, 99, 235, 0.12)');
    awayGlow.addColorStop(1, 'rgba(37, 99, 235, 0)');
    ctx.fillStyle = awayGlow;
    ctx.fillRect(PITCH.right - 180, PITCH.y, 180, PITCH.height);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = 2.5;

    // Outer boundary
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);

    // Halfway line & center circle
    ctx.beginPath();
    ctx.moveTo(PITCH.centerX, PITCH.y);
    ctx.lineTo(PITCH.centerX, PITCH.bottom);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(PITCH.centerX, PITCH.centerY, PITCH.centerCircleRadius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(PITCH.centerX, PITCH.centerY, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Penalty boxes & 6-yard boxes
    const pbTop = PITCH.centerY - PITCH.penaltyBoxHeight / 2;
    const syTop = PITCH.centerY - PITCH.sixYardHeight / 2;

    // Left penalty & 6-yard box
    ctx.strokeRect(PITCH.x, pbTop, PITCH.penaltyBoxWidth, PITCH.penaltyBoxHeight);
    ctx.strokeRect(PITCH.x, syTop, PITCH.sixYardWidth, PITCH.sixYardHeight);
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.penaltySpotOffset, PITCH.centerY, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.penaltySpotOffset, PITCH.centerY, 56, -0.78, 0.78);
    ctx.stroke();

    // Right penalty & 6-yard box
    ctx.strokeRect(PITCH.right - PITCH.penaltyBoxWidth, pbTop, PITCH.penaltyBoxWidth, PITCH.penaltyBoxHeight);
    ctx.strokeRect(PITCH.right - PITCH.sixYardWidth, syTop, PITCH.sixYardWidth, PITCH.sixYardHeight);
    ctx.beginPath();
    ctx.arc(PITCH.right - PITCH.penaltySpotOffset, PITCH.centerY, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(PITCH.right - PITCH.penaltySpotOffset, PITCH.centerY, 56, Math.PI - 0.78, Math.PI + 0.78);
    ctx.stroke();

    // Corner arcs
    const corners = [
      [PITCH.x, PITCH.y, 0, Math.PI / 2],
      [PITCH.right, PITCH.y, Math.PI / 2, Math.PI],
      [PITCH.right, PITCH.bottom, Math.PI, Math.PI * 1.5],
      [PITCH.x, PITCH.bottom, Math.PI * 1.5, Math.PI * 2],
    ];
    for (const [cx, cy, a0, a1] of corners) {
      ctx.beginPath();
      ctx.arc(cx, cy, PITCH.cornerRadius, a0, a1);
      ctx.stroke();
    }
  }

  _drawGoals(ctx, crowd, timeSec) {
    const goalTop = PITCH.centerY - PITCH.goalWidth / 2;
    const goalBottom = PITCH.centerY + PITCH.goalWidth / 2;
    const depth = PITCH.goalDepth;

    this._drawSingleGoal(ctx, PITCH.x, goalTop, goalBottom, -depth, crowd.netRipple.left, timeSec);
    this._drawSingleGoal(ctx, PITCH.right, goalTop, goalBottom, depth, crowd.netRipple.right, timeSec);
  }

  _drawSingleGoal(ctx, lineX, top, bottom, depthOffset, ripple, timeSec) {
    const backX = lineX + depthOffset + Math.sin(timeSec * 24) * ripple * 5;

    // Net fill
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.beginPath();
    ctx.moveTo(lineX, top);
    ctx.lineTo(backX, top + 6);
    ctx.lineTo(backX, bottom - 6);
    ctx.lineTo(lineX, bottom);
    ctx.closePath();
    ctx.fill();

    // Net mesh lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.lineWidth = 1;
    for (let y = top + 10; y < bottom; y += 14) {
      ctx.beginPath();
      ctx.moveTo(lineX, y);
      ctx.lineTo(backX, y);
      ctx.stroke();
    }
    for (let t = 0.25; t < 1; t += 0.25) {
      const mx = lineX + (backX - lineX) * t;
      ctx.beginPath();
      ctx.moveTo(mx, top + t * 6);
      ctx.lineTo(mx, bottom - t * 6);
      ctx.stroke();
    }

    // Goal frame & posts
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(lineX, top);
    ctx.lineTo(backX, top + 6);
    ctx.lineTo(backX, bottom - 6);
    ctx.lineTo(lineX, bottom);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    for (const py of [top, bottom]) {
      ctx.beginPath();
      ctx.arc(lineX, py, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  _drawPassAndAimGuides(ctx, match, input) {
    const ctrl = match.controlled;
    if (!ctrl || match.state !== 'playing') return;

    // Pass target highlight ring
    if (match.passTarget && match.ball.owner === ctrl) {
      const t = match.passTarget;
      ctx.save();
      ctx.strokeStyle = 'rgba(246, 196, 69, 0.78)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(t.x, t.y, PHYSICS.playerRadius * 1.3 + 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Aiming / shot power indicator when player has ball
    if (match.ball.owner === ctrl) {
      const aimAngle = input.mouse.inside
        ? Math.atan2(input.mouse.y - ctrl.y, input.mouse.x - ctrl.x)
        : ctrl.facing;
      const len = 36 + (input.shotCharging ? input.shotCharge * 54 : 0);
      const ex = ctrl.x + Math.cos(aimAngle) * len;
      const ey = ctrl.y + Math.sin(aimAngle) * len;

      ctx.save();
      ctx.strokeStyle = input.shotCharging ? '#facc15' : 'rgba(255,255,255,0.45)';
      ctx.lineWidth = input.shotCharging ? 4 : 2;
      ctx.beginPath();
      ctx.moveTo(ctrl.x + Math.cos(aimAngle) * 22, ctrl.y + Math.sin(aimAngle) * 22);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      if (input.shotCharging) {
        // Power bar under controlled player
        ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
        ctx.fillRect(ctrl.x - 20, ctrl.y + 22, 40, 6);
        ctx.fillStyle = input.shotCharge > 0.75 ? '#ef4444' : '#facc15';
        ctx.fillRect(ctrl.x - 19, ctrl.y + 23, 38 * input.shotCharge, 4);
      }
      ctx.restore();
    }
  }

  _drawPlayers(ctx, match) {
    // Sort by Y so lower players overlap naturally
    const sorted = [...match.players].sort((a, b) => a.y - b.y);
    const r = PHYSICS.playerRadius; // 14, logic — untouched
    // Render-only scale: figures are drawn larger than the logic hitbox so
    // the kit, number and silhouette survive a 1280x720 screenshot.
    // Upright 2.5D figure: head above torso above legs, anchored at the
    // ground contact (p.y). Total height ~50px, width ~42px — it must read
    // as a footballer at a glance, not a numbered disc.
    const rr = r * 1.45;

    for (const p of sorted) {
      const team = TEAMS[p.team];
      const isCtrl = p === match.controlled;
      const isGK = p.role === 'GK';
      const jersey = isGK ? team.gkPrimary : team.primary;
      const trim = isGK ? team.gkSecondary : (p.team === 'away' ? '#ffffff' : team.secondary);
      const shorts = isGK ? '#0f172a' : team.shorts;
      const cosF = Math.cos(p.facing);
      const sinF = Math.sin(p.facing);
      const perpX = -sinF;
      const perpY = cosF;
      const stride = Math.sin(p.stridePhase) * 5;

      // Selection & stamina ring around the whole figure
      if (isCtrl) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y - 5, 31, 0, Math.PI * 2);
        ctx.stroke();

        const stamAngle = (p.stamina / 100) * Math.PI * 2;
        ctx.strokeStyle = p.stamina > 30 ? '#facc15' : '#ef4444';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y - 5, 31, -Math.PI / 2, -Math.PI / 2 + stamAngle);
        ctx.stroke();
      }

      // Ground shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 17, 18, 7, 0, 0, Math.PI * 2);
      ctx.fill();

      // Legs: two striding legs (socks + boots), hips at y+3, boots at y+16
      const hipLX = p.x - 6.5;
      const hipRX = p.x + 6.5;
      const bootLX = p.x - 7 + cosF * stride;
      const bootRX = p.x + 7 - cosF * stride;
      ctx.strokeStyle = trim;
      ctx.lineWidth = 6.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(hipLX, p.y + 3);
      ctx.lineTo(bootLX, p.y + 15);
      ctx.moveTo(hipRX, p.y + 3);
      ctx.lineTo(bootRX, p.y + 15);
      ctx.stroke();

      // Boots
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(bootLX, p.y + 16, 4.6, 0, Math.PI * 2);
      ctx.arc(bootRX, p.y + 16, 4.6, 0, Math.PI * 2);
      ctx.fill();

      // Shorts band at the hips
      ctx.fillStyle = shorts;
      this._roundRect(ctx, p.x - rr * 0.82, p.y - 1, rr * 1.64, 9, 4);
      ctx.fill();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Arms: sleeves swinging with the stride, hands at hip height
      for (const side of [-1, 1]) {
        const shX = p.x + perpX * side * (rr * 0.82);
        const shY = p.y - 14;
        const swing = Math.sin(p.stridePhase + (side > 0 ? Math.PI : 0)) * 3;
        const handX = p.x + perpX * side * (rr * 1.02) + cosF * swing;
        const handY = p.y + 1 + sinF * swing * 0.4;
        ctx.strokeStyle = isGK ? '#f8fafc' : jersey;
        ctx.lineWidth = 5.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(shX, shY);
        ctx.lineTo(handX, handY);
        ctx.stroke();
        // Hands (gloves for the keeper)
        ctx.fillStyle = isGK ? '#f8fafc' : '#e0ac69';
        ctx.beginPath();
        ctx.arc(handX, handY, 3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Torso: upright capsule, jersey + kit pattern, dark outline
      const torsoX = p.x - rr * 0.92;
      const torsoY = p.y - 20;
      const torsoW = rr * 1.84;
      const torsoH = 23;
      ctx.fillStyle = jersey;
      this._roundRect(ctx, torsoX, torsoY, torsoW, torsoH, 9);
      ctx.fill();
      // Kit pattern clipped inside the torso
      ctx.save();
      this._roundRect(ctx, torsoX, torsoY, torsoW, torsoH, 9);
      ctx.clip();
      if (!isGK) {
        if (p.team === 'home') {
          // Sundial FC: bold gold diagonal sash
          ctx.fillStyle = team.secondary;
          ctx.beginPath();
          ctx.moveTo(torsoX - 6, torsoY + torsoH * 0.72);
          ctx.lineTo(torsoX + torsoW * 0.72, torsoY - 6);
          ctx.lineTo(torsoX + torsoW + 6, torsoY + torsoH * 0.28);
          ctx.lineTo(torsoX + torsoW * 0.28, torsoY + torsoH + 6);
          ctx.closePath();
          ctx.fill();
        } else {
          // Ironvale Utd: crisp twin white vertical stripes
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(p.x - 9, torsoY, 4.5, torsoH);
          ctx.fillRect(p.x + 4.5, torsoY, 4.5, torsoH);
        }
      } else {
        // Goalkeeper chest chevron
        ctx.fillStyle = trim;
        ctx.fillRect(torsoX, p.y - 4, torsoW, 4.5);
      }
      ctx.restore();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.lineWidth = 2.5;
      this._roundRect(ctx, torsoX, torsoY, torsoW, torsoH, 9);
      ctx.stroke();

      // Head above the torso, offset slightly toward facing direction
      // (keeps a readable facing cue now that the head is no longer on
      // the torso rim).
      const hx = p.x + cosF * 4;
      const hy = p.y - 26;
      ctx.fillStyle = '#e0ac69';
      ctx.beginPath();
      ctx.arc(hx, hy, 6.8, 0, Math.PI * 2);
      ctx.fill();
      // Hair cap
      ctx.fillStyle = p.team === 'home' ? '#1e293b' : '#0f172a';
      ctx.beginPath();
      ctx.arc(hx - cosF * 1.5, hy - 2.2, 5.4, Math.PI * 0.95, Math.PI * 2.05);
      ctx.fill();

      // High-contrast outlined squad number on the torso
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.strokeText(String(p.num), p.x, p.y - 8.5);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(String(p.num), p.x, p.y - 8.5);
    }
  }

  _drawBall(ctx, ball) {
    // Speed trail
    for (let i = 0; i < ball.trail.length; i++) {
      const t = ball.trail[i];
      const r = PHYSICS.ballRadius * (0.45 + (i / ball.trail.length) * 0.45);
      ctx.fillStyle = `rgba(255, 255, 255, ${t.alpha * 0.35})`;
      ctx.beginPath();
      ctx.arc(t.x, t.y - t.z * 0.55, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Turf shadow
    const zHeight = Math.max(0, ball.z);
    const shadowScale = Math.max(0.5, 1 - zHeight / 220);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.beginPath();
    ctx.ellipse(ball.x + zHeight * 0.12, ball.y + 5, PHYSICS.ballRadius * shadowScale, PHYSICS.ballRadius * 0.58 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Elevated ball position & scale for rising shots
    const drawY = ball.y - zHeight * 0.55;
    const drawR = PHYSICS.ballRadius * (1 + Math.min(0.45, zHeight / 240));

    ctx.save();
    ctx.translate(ball.x, drawY);
    ctx.rotate(ball.rotation);

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, drawR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Classic pentagon patches so spin is readable at speed
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(0, 0, drawR * 0.34, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * drawR * 0.68, Math.sin(a) * drawR * 0.68, drawR * 0.22, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  _drawParticles(ctx, particles) {
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / 0.8));
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }

  _drawTeamCrest(ctx, teamId, cx, cy, size) {
    ctx.save();
    ctx.translate(cx, cy);
    const s = size;

    if (teamId === 'home') {
      // SUNDIAL FC: Crimson & Gold circular/shield crest with sundial rays
      ctx.fillStyle = '#991b1b';
      ctx.beginPath();
      ctx.arc(0, 0, s, 0, Math.PI * 2);
      ctx.fill();

      // Gold outer ring
      ctx.strokeStyle = '#f6c445';
      ctx.lineWidth = Math.max(1.8, s * 0.14);
      ctx.stroke();

      // Inner dark horizon & sundial rays in upper half
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.84, 0, Math.PI * 2);
      ctx.clip();

      ctx.fillStyle = '#d9383a';
      ctx.fillRect(-s, -s, s * 2, s * 1.1);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-s, s * 0.1, s * 2, s);

      // Sun rays
      ctx.strokeStyle = '#f6c445';
      ctx.lineWidth = Math.max(1.2, s * 0.09);
      for (let i = -2; i <= 2; i++) {
        const a = -Math.PI / 2 + i * 0.42;
        ctx.beginPath();
        ctx.moveTo(0, s * 0.08);
        ctx.lineTo(Math.cos(a) * s * 0.78, s * 0.08 + Math.sin(a) * s * 0.78);
        ctx.stroke();
      }

      // Gnomon / sundial core
      ctx.fillStyle = '#f6c445';
      ctx.beginPath();
      ctx.arc(0, s * 0.08, s * 0.24, Math.PI, 0);
      ctx.fill();
      ctx.restore();

      // Monogram
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold ${Math.max(8, Math.round(s * 0.52))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('SFC', 0, s * 0.46);
    } else {
      // IRONVALE UTD: Royal Blue & White pointed shield with chevron
      const w = s * 0.92;
      const h = s * 1.04;
      const traceShield = () => {
        ctx.beginPath();
        ctx.moveTo(-w, -h * 0.85);
        ctx.lineTo(w, -h * 0.85);
        ctx.lineTo(w, h * 0.15);
        ctx.quadraticCurveTo(w, h * 0.72, 0, h);
        ctx.quadraticCurveTo(-w, h * 0.72, -w, h * 0.15);
        ctx.closePath();
      };

      traceShield();
      ctx.fillStyle = '#1d4ed8';
      ctx.fill();

      // Clipped white diagonal chevron & navy base
      ctx.save();
      traceShield();
      ctx.clip();
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-w, h * 0.12, w * 2, h);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(-w, -h * 0.12);
      ctx.lineTo(0, h * 0.26);
      ctx.lineTo(w, -h * 0.12);
      ctx.lineTo(w, h * 0.12);
      ctx.lineTo(0, h * 0.5);
      ctx.lineTo(-w, h * 0.12);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Crisp white outer border
      traceShield();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.8, s * 0.13);
      ctx.stroke();

      // Monogram
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold ${Math.max(8, Math.round(s * 0.52))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('IRN', 0, -h * 0.42);
    }
    ctx.restore();
  }

  _drawScoreboard(ctx, match, timeSec) {
    const barW = 580;
    const barH = 44;
    const barX = (CANVAS_WIDTH - barW) / 2;
    const barY = 12;
    const goalPulse = match.state === 'goal' ? 0.5 + 0.5 * Math.sin(timeSec * 16) : 0;

    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    this._roundRect(ctx, barX, barY, barW, barH, 10);
    ctx.fill();
    ctx.strokeStyle = goalPulse > 0.3
      ? `rgba(250, 204, 21, ${0.45 + goalPulse * 0.55})`
      : 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = goalPulse > 0.3 ? 2.4 : 1.5;
    ctx.stroke();

    // Home crest + name
    this._drawTeamCrest(ctx, 'home', barX + 24, barY + 22, 13);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(TEAMS.home.name, barX + 44, barY + 22);

    // Score box
    ctx.fillStyle = '#1e293b';
    this._roundRect(ctx, barX + 200, barY + 6, 84, 32, 6);
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${match.score.home} - ${match.score.away}`, barX + 242, barY + 23);

    // Away name + crest
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(TEAMS.away.name, barX + 436, barY + 22);
    this._drawTeamCrest(ctx, 'away', barX + 458, barY + 22, 13);

    // Match clock
    const simSeconds = Math.min(90 * 60, Math.floor((match.elapsed / MATCH_DURATION_SECONDS) * 90 * 60));
    const mins = String(Math.floor(simSeconds / 60)).padStart(2, '0');
    const secs = String(simSeconds % 60).padStart(2, '0');
    const phase = match.state === 'fulltime' ? 'FT' : simSeconds < 2700 ? '1ST' : '2ND';

    ctx.fillStyle = '#0f172a';
    this._roundRect(ctx, barX + 482, barY + 6, 88, 32, 6);
    ctx.fill();
    ctx.fillStyle = '#34d399';
    ctx.font = 'bold 15px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${mins}:${secs}`, barX + 526, barY + 18);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 9px system-ui, sans-serif';
    ctx.fillText(phase, barX + 526, barY + 32);

    ctx.restore();
  }

  _drawBottomHud(ctx, match) {
    // Controls hint pill at bottom center
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
    this._roundRect(ctx, 290, CANVAS_HEIGHT - 36, 700, 26, 8);
    ctx.fill();
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      'WASD/Arrows: Move   •   Shift: Sprint   •   Left Click / Space (Hold): Rising Shot   •   Right Click / E: Pass   •   Q: Tackle / Switch',
      CANVAS_WIDTH / 2,
      CANVAS_HEIGHT - 23,
    );

    // Stamina bar bottom-right
    if (match.controlled) {
      const stam = Math.round(match.controlled.stamina);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      this._roundRect(ctx, CANVAS_WIDTH - 190, CANVAS_HEIGHT - 40, 170, 30, 8);
      ctx.fill();
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 10px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`#${match.controlled.num} ${match.controlled.name.toUpperCase()}`, CANVAS_WIDTH - 180, CANVAS_HEIGHT - 29);

      ctx.fillStyle = '#1e293b';
      ctx.fillRect(CANVAS_WIDTH - 180, CANVAS_HEIGHT - 20, 150, 6);
      ctx.fillStyle = stam > 30 ? '#22c55e' : '#ef4444';
      ctx.fillRect(CANVAS_WIDTH - 180, CANVAS_HEIGHT - 20, (150 * stam) / 100, 6);
    }

    // Toast notification (corner, goal kick, woodwork)
    if (match.toast.timer > 0) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      this._roundRect(ctx, CANVAS_WIDTH / 2 - 110, 66, 220, 28, 8);
      ctx.fill();
      ctx.fillStyle = '#facc15';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(match.toast.text, CANVAS_WIDTH / 2, 80);
    }

    ctx.restore();
  }

  _drawOverlays(ctx, match) {
    if (match.state === 'kickoff') {
      // Full title screen: game identity over the dimmed pitch (state machine untouched)
      ctx.save();
      ctx.fillStyle = 'rgba(7, 12, 20, 0.62)';
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
      this._roundRect(ctx, CANVAS_WIDTH / 2 - 380, 146, 760, 408, 18);
      ctx.fill();
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Team-colored side accent bars inside title card
      ctx.fillStyle = TEAMS.home.primary;
      this._roundRect(ctx, CANVAS_WIDTH / 2 - 370, 166, 6, 368, 3);
      ctx.fill();
      ctx.fillStyle = TEAMS.away.primary;
      this._roundRect(ctx, CANVAS_WIDTH / 2 + 364, 166, 6, 368, 3);
      ctx.fill();

      // Large team crests flanking the title & fixture
      this._drawTeamCrest(ctx, 'home', CANVAS_WIDTH / 2 - 310, 248, 32);
      this._drawTeamCrest(ctx, 'away', CANVAS_WIDTH / 2 + 310, 248, 32);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#facc15';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.fillText('SUNDIAL ARENA  \u2022  UNDER THE LIGHTS', CANVAS_WIDTH / 2, 192);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 46px system-ui, sans-serif';
      ctx.fillText('PITCHCRAFT SOCCER', CANVAS_WIDTH / 2, 242);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillText('SUNDIAL FC  vs  IRONVALE UTD', CANVAS_WIDTH / 2, 286);
      ctx.fillStyle = '#f6c445';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.fillText('5 v 5  \u2022  90:00  \u2022  First to the final whistle', CANVAS_WIDTH / 2, 318);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '15px system-ui, sans-serif';
      ctx.fillText('WASD / Arrows \u2014 Move    \u2022    Shift \u2014 Sprint', CANVAS_WIDTH / 2, 366);
      ctx.fillText('Hold Space / Left Click \u2014 Rising Shot    \u2022    Right Click / E \u2014 Pass', CANVAS_WIDTH / 2, 392);
      ctx.fillText('Q / K \u2014 Tackle / Switch    \u2022    P \u2014 Pause    \u2022    M \u2014 Mute', CANVAS_WIDTH / 2, 418);
      ctx.fillStyle = '#facc15';
      ctx.font = 'bold 17px system-ui, sans-serif';
      ctx.fillText('Press SPACE or Click Anywhere to Start Match', CANVAS_WIDTH / 2, 472);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '13px system-ui, sans-serif';
      ctx.fillText('An original night match \u2014 no licences, no copies', CANVAS_WIDTH / 2, 512);
      ctx.restore();
      return;
    }

    if (match.state === 'goal' && match.lastScorer) {
      const team = TEAMS[match.lastScorer.team];
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.93)';
      this._roundRect(ctx, CANVAS_WIDTH / 2 - 255, 128, 510, 94, 16);
      ctx.fill();
      ctx.strokeStyle = team.primary;
      ctx.lineWidth = 3;
      ctx.stroke();

      this._drawTeamCrest(ctx, match.lastScorer.team, CANVAS_WIDTH / 2 - 208, 175, 24);

      ctx.fillStyle = '#facc15';
      ctx.font = 'bold 34px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`GOAL! ${team.name}`, CANVAS_WIDTH / 2 + 18, 160);

      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.fillText(
        `#${match.lastScorer.num} ${match.lastScorer.name}  •  ${match.lastScorer.minute}'`,
        CANVAS_WIDTH / 2 + 18,
        196,
      );
      ctx.restore();
      return;
    }

    if (match.state === 'paused') {
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 36px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('MATCH PAUSED', CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 - 12);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '16px system-ui, sans-serif';
      ctx.fillText('Press P or Click to Resume', CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 24);
      ctx.restore();
      return;
    }

    if (match.state === 'fulltime') {
      const totalPoss = match.stats.possessionTime.home + match.stats.possessionTime.away;
      const homePoss = totalPoss > 0 ? Math.round((match.stats.possessionTime.home / totalPoss) * 100) : 50;
      const awayPoss = 100 - homePoss;
      const resultText = match.score.home > match.score.away
        ? `${TEAMS.home.name} WINS!`
        : match.score.away > match.score.home
          ? `${TEAMS.away.name} WINS!`
          : 'MATCH DRAWN!';

      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.93)';
      this._roundRect(ctx, CANVAS_WIDTH / 2 - 250, CANVAS_HEIGHT / 2 - 148, 500, 296, 18);
      ctx.fill();
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      this._drawTeamCrest(ctx, 'home', CANVAS_WIDTH / 2 - 155, CANVAS_HEIGHT / 2 - 32, 26);
      this._drawTeamCrest(ctx, 'away', CANVAS_WIDTH / 2 + 155, CANVAS_HEIGHT / 2 - 32, 26);

      ctx.fillStyle = '#34d399';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('FULL TIME  •  90:00', CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 - 115);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 28px system-ui, sans-serif';
      ctx.fillText(resultText, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 - 80);

      ctx.fillStyle = '#facc15';
      ctx.font = 'bold 42px system-ui, sans-serif';
      ctx.fillText(`${match.score.home}  -  ${match.score.away}`, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 - 28);

      // Stats rows
      const rows = [
        ['Possession', `${homePoss}%`, `${awayPoss}%`],
        ['Shots', String(match.stats.shots.home), String(match.stats.shots.away)],
        ['Passes', String(match.stats.passes.home), String(match.stats.passes.away)],
      ];
      ctx.font = '15px system-ui, sans-serif';
      rows.forEach(([label, hVal, aVal], idx) => {
        const ry = CANVAS_HEIGHT / 2 + 20 + idx * 28;
        ctx.fillStyle = '#94a3b8';
        ctx.textAlign = 'center';
        ctx.fillText(label, CANVAS_WIDTH / 2, ry);
        ctx.fillStyle = '#f8fafc';
        ctx.textAlign = 'left';
        ctx.fillText(hVal, CANVAS_WIDTH / 2 - 140, ry);
        ctx.textAlign = 'right';
        ctx.fillText(aVal, CANVAS_WIDTH / 2 + 140, ry);
      });

      // Play Again button
      ctx.fillStyle = '#facc15';
      this._roundRect(ctx, CANVAS_WIDTH / 2 - 110, CANVAS_HEIGHT / 2 + 98, 220, 36, 10);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PLAY AGAIN (SPACE)', CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 121);
      ctx.restore();
    }
  }

  _drawFloodlights(ctx, timeSec, match) {
    ctx.save();
    // Soft night-stadium edge vignette
    const vig = ctx.createRadialGradient(
      PITCH.centerX, PITCH.centerY, PITCH.height * 0.42,
      PITCH.centerX, PITCH.centerY, CANVAS_WIDTH * 0.68
    );
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, 'rgba(3, 7, 18, 0.55)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Brief goal celebration stadium strobe glow (safe, purely visual)
    if (match.state === 'goal' && match.crowd.excitement > 0.65) {
      const flashAlpha = (match.crowd.excitement - 0.65) * 0.32;
      const teamColor = match.lastScorer?.team === 'away' ? '37, 99, 235' : '246, 196, 69';
      ctx.fillStyle = `rgba(${teamColor}, ${flashAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    }

    // 4 corner floodlight towers & warm-white pitch illumination cones
    const towers = [
      { x: 24, y: 24, tx: PITCH.x + 210, ty: PITCH.y + 160 },
      { x: CANVAS_WIDTH - 24, y: 24, tx: PITCH.right - 210, ty: PITCH.y + 160 },
      { x: 24, y: CANVAS_HEIGHT - 24, tx: PITCH.x + 210, ty: PITCH.bottom - 160 },
      { x: CANVAS_WIDTH - 24, y: CANVAS_HEIGHT - 24, tx: PITCH.right - 210, ty: PITCH.bottom - 160 },
    ];
    const pulse = 0.94 + Math.sin(timeSec * 1.4) * 0.04;
    for (const t of towers) {
      const beam = ctx.createRadialGradient(t.x, t.y, 6, t.tx, t.ty, 360);
      beam.addColorStop(0, `rgba(255, 250, 230, ${0.34 * pulse})`);
      beam.addColorStop(0.35, `rgba(255, 248, 220, ${0.16 * pulse})`);
      beam.addColorStop(1, 'rgba(255, 248, 220, 0)');
      ctx.fillStyle = beam;
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

      // Lamp halo so the towers read at a glance
      const halo = ctx.createRadialGradient(t.x, t.y, 2, t.x, t.y, 32);
      halo.addColorStop(0, 'rgba(254, 249, 195, 0.88)');
      halo.addColorStop(1, 'rgba(254, 249, 195, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(t.x, t.y, 32, 0, Math.PI * 2);
      ctx.fill();

      // Tower lamp cluster housing + 4-bulb array
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(t.x, t.y, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#fef9c3';
      for (const [bx, by] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) {
        ctx.beginPath();
        ctx.arc(t.x + bx, t.y + by, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  _roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  }
}
