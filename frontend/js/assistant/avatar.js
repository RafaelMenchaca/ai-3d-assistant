// Canvas frame player and avatar state machine.
import { drawPlaceholder, drawPlaceholderLabel } from "./placeholder.js";

const CROSSFADE_MS = 150;
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export class Avatar {
  /**
   * @param {object} opts
   * @param {HTMLElement} opts.root       element that moves around the screen (position: fixed)
   * @param {HTMLCanvasElement} opts.canvas
   * @param {object} opts.manifest
   * @param {import("./frames.js").FrameStore} opts.frames
   * @param {{ width: number, height: number }} opts.size  size in CSS px
   * @param {number} [opts.pixelRatio]  canvas resolution per CSS px
   * @param {boolean} [opts.reducedMotion]
   */
  constructor({ root, canvas, manifest, frames, size, pixelRatio, reducedMotion = false }) {
    this.root = root;
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.manifest = manifest;
    this.frames = frames;
    this.size = size;
    this.reducedMotion = reducedMotion;

    this.frameW = manifest.frameSize?.width ?? 768;
    this.frameH = manifest.frameSize?.height ?? 1024;
    this.dpr = pixelRatio ?? Math.min(window.devicePixelRatio || 1, 2);

    // Buffers for the crossfade, without odd transparency.
    this.bufCurrent = document.createElement("canvas");
    this.bufPrevious = document.createElement("canvas");

    this.current = null; // { name, start, frame, done, onEnd, resolve, loop }
    this.previous = null; // { name, frame }
    this.fadeStart = 0;
    this.scrubFrame = 0;
    this.facing = "right";
    this.position = { x: 0, y: 0 }; // avatar's feet in window coordinates
    this.scale = 1;
    this.listeners = new Set();
    this.needsRender = true;
    this.rafId = 0;
    this.moveRaf = 0;
    this.moveResolve = null; // resolve of the moveTo promise in progress
    this.paused = false; // true while she is hidden (no rendering)
    this.stateName = "idle";
    this.rate = 1; // playback speed (voice uses it for lip-sync)
    this.lastTick = performance.now();

    this.resize();
    this.loop = this.loop.bind(this);
    this.rafId = requestAnimationFrame(this.loop);
  }

  /** Fits the canvases to the on-screen size and the devicePixelRatio. */
  resize() {
    const w = Math.round(this.size.width * this.dpr);
    const h = Math.round(this.size.height * this.dpr);
    for (const c of [this.canvas, this.bufCurrent, this.bufPrevious]) {
      c.width = w;
      c.height = h;
    }
    this.canvas.style.width = `${this.size.width}px`;
    this.canvas.style.height = `${this.size.height}px`;
    this.needsRender = true;
  }

  animation(name) {
    return this.manifest.animations[name];
  }

  fpsFor(name) {
    return this.animation(name)?.fps ?? this.manifest.fps ?? 24;
  }

  /** Subscribe to events: "state", "frame", "end", "move". */
  on(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit(type, detail) {
    for (const fn of this.listeners) fn({ type, ...detail });
  }

  /**
   * Plays an animation. Returns a promise that resolves when it ends
   * (or immediately if it is a loop).
   */
  async play(name, { loop, onEnd } = {}) {
    const anim = this.animation(name);
    if (!anim) throw new Error(`Unknown animation: ${name}`);
    await this.frames.ensure(name);

    // Keep the last image visible for the crossfade.
    if (this.current) {
      this.previous = { name: this.current.name, frame: this.current.frame };
      this.fadeStart = performance.now();
    }
    const isLoop = loop ?? anim.mode === "loop";
    return new Promise((resolve) => {
      // If the previous animation didn't finish, we resolve its promise so it isn't left hanging.
      this.current?.resolve?.("interrupted");
      this.current = {
        name,
        start: performance.now(),
        clock: 0, // ms played, affected by this.rate
        frame: anim.mode === "scrub" ? this.scrubFrame : 0,
        done: false,
        loop: isLoop,
        onEnd,
        resolve,
      };
      this.stateName = name;
      this.needsRender = true;
      this.emit("state", { name });
      if (isLoop || anim.mode === "scrub") resolve("started");
    });
  }

  /** Changes state (alias of play with its default options). */
  setState(name) {
    if (this.current?.name === name && !this.current.done) return Promise.resolve("same");
    return this.play(name);
  }

  /** For "scrub" animations (turn): 0..1 progress controlled from outside. */
  scrub(progress) {
    const total = this.animation("turn")?.frames ?? 1;
    this.scrubFrame = Math.min(total - 1, Math.max(0, Math.round(progress * (total - 1))));
    if (this.current?.name === "turn" && this.current.frame !== this.scrubFrame) {
      this.current.frame = this.scrubFrame;
      this.needsRender = true;
    }
  }

  /** Flips the character to the left or right. */
  face(direction) {
    if (direction !== "left" && direction !== "right") return;
    if (this.facing === direction) return;
    this.facing = direction;
    this.needsRender = true;
  }

  /** Places the avatar's feet at (x, y) in the window, without animation. */
  setPosition(x, y) {
    this.position = { x, y };
    this.applyTransform();
  }

  /**
   * Moves the avatar's feet to (x, y) with easing.
   * With `follow` the destination is recalculated every frame (for example, if the page scrolls).
   */
  moveTo(x, y, { duration = 900, follow } = {}) {
    // A new move replaces the previous one; its promise is resolved so it isn't left hanging.
    this.stopMove();
    const from = { ...this.position };
    const target = follow || (() => ({ x, y }));
    const time = this.reducedMotion ? 0 : duration;
    if (time <= 0) {
      const to = target();
      this.setPosition(to.x, to.y);
      return Promise.resolve();
    }
    const start = performance.now();
    return new Promise((resolve) => {
      this.moveResolve = resolve;
      const step = (now) => {
        const t = Math.min(1, (now - start) / time);
        const k = easeInOutCubic(t);
        const to = target();
        this.setPosition(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k);
        if (t < 1) {
          this.moveRaf = requestAnimationFrame(step);
        } else {
          this.moveRaf = 0;
          this.moveResolve = null;
          resolve();
        }
      };
      this.moveRaf = requestAnimationFrame(step);
    });
  }

  /** Stops the move in progress wherever it is and resolves its promise ("stopped"). */
  stopMove() {
    cancelAnimationFrame(this.moveRaf);
    this.moveRaf = 0;
    const resolve = this.moveResolve;
    this.moveResolve = null;
    resolve?.("stopped");
  }

  /** Depth scale (applied by depth.js in CSS; here it is only stored for the calculations). */
  setScale(scale) {
    this.scale = scale;
  }

  applyTransform() {
    const { x, y } = this.position;
    const left = x - this.size.width / 2;
    const top = y - this.size.height;
    this.root.style.transform = `translate3d(${left}px, ${top}px, 0)`;
    this.emit("move", { position: this.position });
  }

  /** Position of the fingertip (handAnchor) in the window if the feet are at `feet`. */
  handPoint(feet = this.position, facing = this.facing, scale = this.scale) {
    const anchor = this.manifest.handAnchor ?? { x: this.frameW, y: this.frameH / 2 };
    const k = this.size.width / this.frameW;
    const localX = facing === "right" ? anchor.x * k : this.size.width - anchor.x * k;
    const dx = (localX - this.size.width / 2) * scale;
    const dy = (anchor.y * k - this.size.height) * scale;
    return { x: feet.x + dx, y: feet.y + dy };
  }

  /** Position of the feet so the fingertip lands on (x, y). */
  feetForHandAt(x, y, facing = this.facing) {
    // The scale depends on the height of the feet (depth.js), so it is adjusted in two passes.
    let feet = { x, y };
    for (let i = 0; i < 3; i++) {
      const scale = this.scaleForY ? this.scaleForY(feet.y) : this.scale;
      const offset = this.handPoint({ x: 0, y: 0 }, facing, scale);
      feet = { x: x - offset.x, y: y - offset.y };
    }
    return feet;
  }

  /** Approximate point of the head in the window (for speech bubbles). */
  headPoint() {
    return {
      x: this.position.x,
      y: this.position.y - this.size.height * 0.78 * this.scale,
    };
  }

  /** Speed of the current animation (1 = normal). */
  setRate(rate) {
    this.rate = Math.max(0.1, Math.min(3, rate));
  }

  loop(now) {
    this.rafId = requestAnimationFrame(this.loop);
    const dt = Math.min(100, now - this.lastTick);
    this.lastTick = now;
    const cur = this.current;
    if (!cur) return;
    cur.clock += dt * this.rate;
    const anim = this.animation(cur.name);
    const total = anim.frames;

    if (anim.mode !== "scrub" && !cur.done) {
      let frame = Math.floor((cur.clock / 1000) * this.fpsFor(cur.name));
      if (cur.loop) {
        frame %= total;
      } else if (frame >= total) {
        frame = total - 1;
        cur.done = true;
      }
      if (frame !== cur.frame) {
        cur.frame = frame;
        this.needsRender = true;
        this.emit("frame", { name: cur.name, frame });
      }
      if (cur.done) this.finish(cur, anim);
    }

    const fading = this.previous && now - this.fadeStart < CROSSFADE_MS;
    if (this.needsRender || fading) {
      this.render(fading ? (now - this.fadeStart) / CROSSFADE_MS : 1);
      this.needsRender = false;
      if (!fading) this.previous = null;
    }
  }

  finish(cur, anim) {
    this.emit("end", { name: cur.name });
    cur.onEnd?.();
    cur.resolve?.("ended");
    if (anim.next && !anim.hold) this.play(anim.next);
  }

  /** Draws a frame into a buffer. */
  paint(target, name, frame) {
    const ctx = target.getContext("2d");
    const { width, height } = target;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    if (this.facing === "left") {
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
    }
    const bitmap = this.frames.get(name, frame);
    if (bitmap) {
      ctx.drawImage(bitmap, 0, 0, width, height);
    } else {
      ctx.save();
      ctx.scale(width / this.frameW, height / this.frameH);
      drawPlaceholder(ctx, name, frame, this.animation(name).frames, this.manifest.handAnchor ?? { x: 700, y: 420 });
      ctx.restore();
    }
    if (!bitmap && this.showLabels) {
      ctx.setTransform(width / this.frameW, 0, 0, height / this.frameH, 0, 0);
      drawPlaceholderLabel(ctx, name, frame, this.animation(name).frames);
    }
  }

  render(mix) {
    const { ctx, canvas } = this;
    this.paint(this.bufCurrent, this.current.name, this.current.frame);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (this.previous && mix < 1) {
      this.paint(this.bufPrevious, this.previous.name, this.previous.frame);
      ctx.globalAlpha = 1 - mix;
      ctx.drawImage(this.bufPrevious, 0, 0);
      ctx.globalAlpha = mix;
      ctx.drawImage(this.bufCurrent, 0, 0);
      ctx.globalAlpha = 1;
    } else {
      ctx.drawImage(this.bufCurrent, 0, 0);
    }
  }

  /** Stops rendering and any movement (for example, while she is hidden). */
  pause() {
    if (this.paused) return;
    this.paused = true;
    cancelAnimationFrame(this.rafId);
    this.rafId = 0;
    this.stopMove();
  }

  /** Resumes rendering without a "jump" in the animation clock. */
  resume() {
    if (!this.paused) return;
    this.paused = false;
    this.lastTick = performance.now();
    this.needsRender = true;
    this.rafId = requestAnimationFrame(this.loop);
  }

  destroy() {
    cancelAnimationFrame(this.rafId);
    this.stopMove();
    this.listeners.clear();
  }
}
