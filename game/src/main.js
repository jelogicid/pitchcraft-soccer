/**
 * Entry point for Pitchcraft Soccer: sets up fixed-timestep loop and module wiring.
 */

import { SoundEngine } from './audio.js';
import { CANVAS_HEIGHT, CANVAS_WIDTH } from './config.js';
import { StadiumCrowd } from './crowd.js';
import { InputController } from './input.js';
import { MatchEngine } from './match.js';
import { MatchRenderer } from './render.js';

const canvas = document.getElementById('pitch-canvas');
const statusEl = document.getElementById('status');

canvas.width = CANVAS_WIDTH;
canvas.height = CANVAS_HEIGHT;

const audio = new SoundEngine();
const crowd = new StadiumCrowd();
const input = new InputController(canvas, audio);
const match = new MatchEngine(audio, crowd, statusEl);
const renderer = new MatchRenderer(canvas);

// Read-only state snapshot for automated play-test verification
window.getMatchSnapshot = () => ({
  state: match.state,
  elapsed: match.elapsed,
  score: { ...match.score },
  ball: { x: match.ball.x, y: match.ball.y, z: match.ball.z, owner: match.ball.owner?.name ?? null },
  controlled: match.controlled ? { x: match.controlled.x, y: match.controlled.y, num: match.controlled.num, stamina: match.controlled.stamina } : null,
  stats: match.stats,
});

let lastTime = performance.now();
let accumulator = 0;
const FIXED_DT = 1 / 60;

function frame(now) {
  const delta = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  accumulator += delta;

  while (accumulator >= FIXED_DT) {
    input.update(FIXED_DT);
    match.update(FIXED_DT, input);
    accumulator -= FIXED_DT;
  }

  renderer.render(match, input, now / 1000);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
