// Reproductor de frames en canvas y máquina de estados del avatar.
import { drawPlaceholder, drawPlaceholderLabel } from "./placeholder.js";

const CROSSFADE_MS = 150;
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export class Avatar {
  /**
   * @param {object} opts
   * @param {HTMLElement} opts.root       elemento que se desplaza por la pantalla (position: fixed)
   * @param {HTMLCanvasElement} opts.canvas
   * @param {object} opts.manifest
   * @param {import("./frames.js").FrameStore} opts.frames
   * @param {{ width: number, height: number }} opts.size  tamaño en CSS px
   * @param {number} [opts.pixelRatio]  resolución del canvas por cada CSS px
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

    // Buffers para el fundido cruzado sin transparencias raras.
    this.bufCurrent = document.createElement("canvas");
    this.bufPrevious = document.createElement("canvas");

    this.current = null; // { name, start, frame, done, onEnd, resolve, loop }
    this.previous = null; // { name, frame }
    this.fadeStart = 0;
    this.scrubFrame = 0;
    this.facing = "right";
    this.position = { x: 0, y: 0 }; // pies del avatar en coordenadas de la ventana
    this.scale = 1;
    this.listeners = new Set();
    this.needsRender = true;
    this.rafId = 0;
    this.moveRaf = 0;
    this.moveResolve = null; // resolve de la promesa de moveTo en curso
    this.paused = false; // true mientras está oculta (sin render)
    this.stateName = "idle";
    this.rate = 1; // velocidad de reproducción (la voz la usa para el lip-sync)
    this.lastTick = performance.now();

    this.resize();
    this.loop = this.loop.bind(this);
    this.rafId = requestAnimationFrame(this.loop);
  }

  /** Ajusta los canvas al tamaño en pantalla y al devicePixelRatio. */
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

  /** Suscribirse a eventos: "state", "frame", "end", "move". */
  on(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit(type, detail) {
    for (const fn of this.listeners) fn({ type, ...detail });
  }

  /**
   * Reproduce una animación. Devuelve una promesa que se resuelve al terminar
   * (o de inmediato si es un loop).
   */
  async play(name, { loop, onEnd } = {}) {
    const anim = this.animation(name);
    if (!anim) throw new Error(`Animación desconocida: ${name}`);
    await this.frames.ensure(name);

    // Mantener la última imagen visible para el fundido.
    if (this.current) {
      this.previous = { name: this.current.name, frame: this.current.frame };
      this.fadeStart = performance.now();
    }
    const isLoop = loop ?? anim.mode === "loop";
    return new Promise((resolve) => {
      // Si la animación anterior no terminó, resolvemos su promesa para no dejarla colgada.
      this.current?.resolve?.("interrupted");
      this.current = {
        name,
        start: performance.now(),
        clock: 0, // ms reproducidos, afectados por this.rate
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

  /** Cambia de estado (alias de play con sus opciones por defecto). */
  setState(name) {
    if (this.current?.name === name && !this.current.done) return Promise.resolve("same");
    return this.play(name);
  }

  /** Para animaciones "scrub" (turn): progreso 0..1 controlado desde fuera. */
  scrub(progress) {
    const total = this.animation("turn")?.frames ?? 1;
    this.scrubFrame = Math.min(total - 1, Math.max(0, Math.round(progress * (total - 1))));
    if (this.current?.name === "turn" && this.current.frame !== this.scrubFrame) {
      this.current.frame = this.scrubFrame;
      this.needsRender = true;
    }
  }

  /** Voltea el personaje hacia la izquierda o la derecha. */
  face(direction) {
    if (direction !== "left" && direction !== "right") return;
    if (this.facing === direction) return;
    this.facing = direction;
    this.needsRender = true;
  }

  /** Coloca los pies del avatar en (x, y) de la ventana, sin animación. */
  setPosition(x, y) {
    this.position = { x, y };
    this.applyTransform();
  }

  /**
   * Mueve los pies del avatar a (x, y) con easing.
   * Con `follow` el destino se recalcula en cada frame (por ejemplo, si la página hace scroll).
   */
  moveTo(x, y, { duration = 900, follow } = {}) {
    // Un movimiento nuevo reemplaza al anterior; su promesa se resuelve para no dejarla colgada.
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

  /** Detiene el movimiento en curso donde esté y resuelve su promesa ("stopped"). */
  stopMove() {
    cancelAnimationFrame(this.moveRaf);
    this.moveRaf = 0;
    const resolve = this.moveResolve;
    this.moveResolve = null;
    resolve?.("stopped");
  }

  /** Escala de profundidad (la aplica depth.js en CSS; aquí solo se guarda para los cálculos). */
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

  /** Posición de la punta del dedo (handAnchor) en la ventana si los pies están en `feet`. */
  handPoint(feet = this.position, facing = this.facing, scale = this.scale) {
    const anchor = this.manifest.handAnchor ?? { x: this.frameW, y: this.frameH / 2 };
    const k = this.size.width / this.frameW;
    const localX = facing === "right" ? anchor.x * k : this.size.width - anchor.x * k;
    const dx = (localX - this.size.width / 2) * scale;
    const dy = (anchor.y * k - this.size.height) * scale;
    return { x: feet.x + dx, y: feet.y + dy };
  }

  /** Posición de los pies para que la punta del dedo quede en (x, y). */
  feetForHandAt(x, y, facing = this.facing) {
    // La escala depende de la altura de los pies (depth.js), así que se ajusta en dos pasadas.
    let feet = { x, y };
    for (let i = 0; i < 3; i++) {
      const scale = this.scaleForY ? this.scaleForY(feet.y) : this.scale;
      const offset = this.handPoint({ x: 0, y: 0 }, facing, scale);
      feet = { x: x - offset.x, y: y - offset.y };
    }
    return feet;
  }

  /** Punto aproximado de la cabeza en la ventana (para globos de diálogo). */
  headPoint() {
    return {
      x: this.position.x,
      y: this.position.y - this.size.height * 0.78 * this.scale,
    };
  }

  /** Velocidad de la animación actual (1 = normal). */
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

  /** Dibuja un frame en un buffer. */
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

  /** Detiene el render y cualquier movimiento (por ejemplo, mientras está oculta). */
  pause() {
    if (this.paused) return;
    this.paused = true;
    cancelAnimationFrame(this.rafId);
    this.rafId = 0;
    this.stopMove();
  }

  /** Reanuda el render sin "salto" en el reloj de la animación. */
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
