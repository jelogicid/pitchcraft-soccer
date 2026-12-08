/**
 * 2.5D ball physics, goal/post collision detection, dribbling, and player separation.
 */

import { PHYSICS, PITCH } from './config.js';

export function createBall() {
  return {
    x: PITCH.centerX,
    y: PITCH.centerY,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    spin: 0,
    rotation: 0,
    owner: null,
    lastTouchTeam: null,
    lastTouchPlayer: null,
    pickupCooldown: 0,
    trail: [],
  };
}

/** Resets ball to a given pitch coordinate with zero velocity. */
export function resetBall(ball, x = PITCH.centerX, y = PITCH.centerY, clearTouch = false) {
  ball.x = x;
  ball.y = y;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.spin = 0;
  ball.owner = null;
  ball.pickupCooldown = 0;
  ball.trail.length = 0;
  if (clearTouch) {
    ball.lastTouchTeam = null;
    ball.lastTouchPlayer = null;
  }
}

/**
 * Steps ball motion, turf bounce, goal-line / woodwork collisions, and out-of-bounds checks.
 * Returns an event object if a goal, post hit, or restart occurs.
 */
export function stepBallPhysics(ball, dt) {
  if (ball.pickupCooldown > 0) {
    ball.pickupCooldown = Math.max(0, ball.pickupCooldown - dt);
  }

  if (ball.owner) {
    const p = ball.owner;
    const dist = PHYSICS.dribbleDistance;
    const targetX = p.x + Math.cos(p.facing) * dist;
    const targetY = p.y + Math.sin(p.facing) * dist;
    ball.x += (targetX - ball.x) * Math.min(1, dt * 22);
    ball.y += (targetY - ball.y) * Math.min(1, dt * 22);
    ball.z = 0;
    ball.vx = p.vx;
    ball.vy = p.vy;
    ball.vz = 0;
    ball.rotation += Math.hypot(p.vx, p.vy) * dt * 0.08;
    ball.trail.length = 0;
    return null;
  }

  // Record speed trail for hard passes & rising shots
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 260) {
    ball.trail.push({ x: ball.x, y: ball.y, z: ball.z, alpha: 0.55 });
    if (ball.trail.length > 10) ball.trail.shift();
  } else if (ball.trail.length > 0) {
    ball.trail.shift();
  }
  for (const t of ball.trail) {
    t.alpha *= 0.86;
  }

  // Integrate position
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  ball.rotation += speed * dt * 0.06;

  // Vertical gravity & turf bounce
  if (ball.z > 0 || ball.vz !== 0) {
    ball.vz -= PHYSICS.gravity * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      if (ball.vz < -45) {
        ball.vz = -ball.vz * PHYSICS.bounceRestitution;
      } else {
        ball.vz = 0;
      }
    }
  } else {
    ball.z = 0;
  }

  // Drag (air vs turf)
  const drag = ball.z > 2 ? PHYSICS.airDrag : PHYSICS.turfDrag;
  const frameDrag = Math.pow(drag, dt * 60);
  ball.vx *= frameDrag;
  ball.vy *= frameDrag;

  // Goal & woodwork geometry
  const goalTop = PITCH.centerY - PITCH.goalWidth / 2;
  const goalBottom = PITCH.centerY + PITCH.goalWidth / 2;
  const inGoalMouthY = ball.y > goalTop + PHYSICS.ballRadius * 0.4 && ball.y < goalBottom - PHYSICS.ballRadius * 0.4;

  // Check goal post collisions (4 posts)
  const posts = [
    { x: PITCH.x, y: goalTop },
    { x: PITCH.x, y: goalBottom },
    { x: PITCH.right, y: goalTop },
    { x: PITCH.right, y: goalBottom },
  ];
  for (const post of posts) {
    const dx = ball.x - post.x;
    const dy = ball.y - post.y;
    const dist = Math.hypot(dx, dy);
    const minDist = PHYSICS.ballRadius + 5;
    if (dist < minDist && dist > 0.001 && ball.z <= PITCH.goalHeight + 4) {
      const nx = dx / dist;
      const ny = dy / dist;
      ball.x = post.x + nx * minDist;
      ball.y = post.y + ny * minDist;
      const dot = ball.vx * nx + ball.vy * ny;
      if (dot < 0) {
        ball.vx = (ball.vx - 2 * dot * nx) * 0.78;
        ball.vy = (ball.vy - 2 * dot * ny) * 0.78;
        return { type: 'post' };
      }
    }
  }

  // Check goal scored (ball fully crosses goal line inside mouth and under crossbar)
  if (inGoalMouthY && ball.z <= PITCH.goalHeight) {
    if (ball.x < PITCH.x - PHYSICS.ballRadius * 0.5) {
      return { type: 'goal', scoringTeam: 'away', goalX: PITCH.x - 14, goalY: ball.y };
    }
    if (ball.x > PITCH.right + PHYSICS.ballRadius * 0.5) {
      return { type: 'goal', scoringTeam: 'home', goalX: PITCH.right + 14, goalY: ball.y };
    }
  }

  // Sidelines (top/bottom) -> quick throw-in placement
  if (ball.y < PITCH.y - PHYSICS.ballRadius) {
    return { type: 'out', restart: 'throw', x: clamp(ball.x, PITCH.x + 20, PITCH.right - 20), y: PITCH.y + 8 };
  }
  if (ball.y > PITCH.bottom + PHYSICS.ballRadius) {
    return { type: 'out', restart: 'throw', x: clamp(ball.x, PITCH.x + 20, PITCH.right - 20), y: PITCH.bottom - 8 };
  }

  // Endlines (left/right outside goal) -> goal kick or corner
  if (ball.x < PITCH.x - PHYSICS.ballRadius) {
    const cornerY = ball.y < PITCH.centerY ? PITCH.y + 14 : PITCH.bottom - 14;
    if (ball.lastTouchTeam === 'home') {
      return { type: 'out', restart: 'corner', team: 'home', x: PITCH.x + 14, y: cornerY };
    }
    return { type: 'out', restart: 'goalkick', team: 'home', x: PITCH.x + 56, y: PITCH.centerY };
  }
  if (ball.x > PITCH.right + PHYSICS.ballRadius) {
    const cornerY = ball.y < PITCH.centerY ? PITCH.y + 14 : PITCH.bottom - 14;
    if (ball.lastTouchTeam === 'away') {
      return { type: 'out', restart: 'corner', team: 'away', x: PITCH.right - 14, y: cornerY };
    }
    return { type: 'out', restart: 'goalkick', team: 'away', x: PITCH.right - 56, y: PITCH.centerY };
  }

  return null;
}

/** Separates overlapping players softly so teams never stack on one pixel. */
export function resolvePlayerCollisions(players, controlled = null) {
  const minDist = PHYSICS.playerRadius * 2.05;
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d < minDist && d > 0.001) {
        const overlap = minDist - d;
        let nx = dx / d;
        let ny = dy / d;

        // Avoid head-on deadlocks by adding a small tangential slide when aligned on Y
        if (Math.abs(ny) < 0.12) {
          const slideDir = ((a.num + b.num) % 2 === 0) ? 1 : -1;
          ny += slideDir * 0.28;
          const nLen = Math.hypot(nx, ny);
          nx /= nLen;
          ny /= nLen;
        }

        // Prevent AI players from bulldozing the human-controlled or stationary player
        const aSpeed = Math.hypot(a.vx, a.vy);
        const bSpeed = Math.hypot(b.vx, b.vy);
        let aShare = 0.5;
        if (a === controlled && b !== controlled) {
          aShare = 0.15;
        } else if (b === controlled && a !== controlled) {
          aShare = 0.85;
        } else if (aSpeed < 12 && bSpeed > 25) {
          aShare = 0.2;
        } else if (bSpeed < 12 && aSpeed > 25) {
          aShare = 0.8;
        }

        const bShare = 1 - aShare;
        a.x -= nx * overlap * aShare;
        a.y -= ny * overlap * aShare;
        b.x += nx * overlap * bShare;
        b.y += ny * overlap * bShare;
      }
    }
  }
}

export function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}
