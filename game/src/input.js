/**
 * Keyboard and mouse input controller mapped to logical 1280x720 canvas coordinates.
 */

import { CANVAS_HEIGHT, CANVAS_WIDTH } from './config.js';

export class InputController {
  constructor(canvas, audio = null) {
    this.canvas = canvas;
    this.audio = audio;
    this.keys = new Set();
    this.mouse = { x: CANVAS_WIDTH * 0.65, y: CANVAS_HEIGHT * 0.5, inside: false, aimActive: false };

    this.shotCharging = false;
    this.shotCharge = 0; // 0..1
    this.pendingShot = null; // { power }
    this.pendingPass = false;
    this.pendingSwitchOrTackle = false;
    this.pendingStartOrRestart = false;
    this.pendingPause = false;
    this.pendingBlurPause = false;
    this.pendingMute = false;
    this.pendingClick = null; // { x, y }

    this._bindEvents();
  }

  /** Clears any in-progress or queued shot state (e.g., on state transitions). */
  resetShot() {
    this.shotCharging = false;
    this.shotCharge = 0;
    this.pendingShot = null;
  }

  /** Disables mouse aim until the mouse actually moves again. */
  resetMouseAim() {
    this.mouse.aimActive = false;
  }

  _toCanvasCoords(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = CANVAS_WIDTH / Math.max(1, rect.width);
    const scaleY = CANVAS_HEIGHT / Math.max(1, rect.height);
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  }

  _bindEvents() {
    window.addEventListener('keydown', (e) => {
      if (this.audio) this.audio.unlock();
      const code = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        e.preventDefault();
      }
      if (!this.keys.has(code)) {
        if (code === 'Space') {
          this.shotCharging = true;
          this.shotCharge = 0;
          this.pendingStartOrRestart = true;
        } else if (code === 'Enter') {
          this.pendingStartOrRestart = true;
        } else if (code === 'KeyE' || code === 'KeyJ') {
          this.pendingPass = true;
        } else if (code === 'KeyQ' || code === 'KeyK') {
          this.pendingSwitchOrTackle = true;
        } else if (code === 'KeyP' || code === 'Escape') {
          this.pendingPause = true;
        } else if (code === 'KeyM') {
          this.pendingMute = true;
        } else if (code === 'KeyR') {
          this.pendingStartOrRestart = true;
        }
      }
      this.keys.add(code);
    });

    window.addEventListener('keyup', (e) => {
      const code = e.code;
      this.keys.delete(code);
      if (code === 'Space' && this.shotCharging) {
        this.pendingShot = { power: Math.max(0.22, this.shotCharge) };
        this.shotCharging = false;
        this.shotCharge = 0;
      }
    });

    this.canvas.addEventListener('mousemove', (e) => {
      const pt = this._toCanvasCoords(e.clientX, e.clientY);
      if (Math.hypot(pt.x - this.mouse.x, pt.y - this.mouse.y) > 1.5) {
        this.mouse.aimActive = true;
      }
      this.mouse.x = pt.x;
      this.mouse.y = pt.y;
      this.mouse.inside = true;
    });

    this.canvas.addEventListener('mouseleave', () => {
      this.mouse.inside = false;
      this.mouse.aimActive = false;
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (this.audio) this.audio.unlock();
      const pt = this._toCanvasCoords(e.clientX, e.clientY);
      this.mouse.x = pt.x;
      this.mouse.y = pt.y;
      this.mouse.inside = true;
      if (e.button === 0) {
        this.pendingClick = pt;
        this.shotCharging = true;
        this.shotCharge = 0;
      } else if (e.button === 2) {
        this.pendingPass = true;
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0 && this.shotCharging) {
        this.pendingShot = { power: Math.max(0.22, this.shotCharge) };
        this.shotCharging = false;
        this.shotCharge = 0;
      }
    });

    this.canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.resetShot();
      this.pendingBlurPause = true;
    });
  }

  /** Advances shot charge meter while held. */
  update(dt) {
    if (this.shotCharging) {
      this.shotCharge = Math.min(1, this.shotCharge + dt * 1.45);
    }
  }

  /** Returns normalized movement vector { x, y } and sprint flag. */
  getMovement() {
    let x = 0;
    let y = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y += 1;
    const len = Math.hypot(x, y);
    if (len > 0) {
      x /= len;
      y /= len;
    }
    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    return { x, y, sprint };
  }

  /** Consumes one-shot action triggers for the current frame. */
  consumeActions() {
    const actions = {
      shot: this.pendingShot,
      pass: this.pendingPass,
      switchOrTackle: this.pendingSwitchOrTackle,
      startOrRestart: this.pendingStartOrRestart,
      pause: this.pendingPause,
      blurPause: this.pendingBlurPause,
      mute: this.pendingMute,
      click: this.pendingClick,
    };
    this.pendingShot = null;
    this.pendingPass = false;
    this.pendingSwitchOrTackle = false;
    this.pendingStartOrRestart = false;
    this.pendingPause = false;
    this.pendingBlurPause = false;
    this.pendingMute = false;
    this.pendingClick = null;
    return actions;
  }
}
