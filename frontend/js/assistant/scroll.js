// Efecto "página de producto de Apple": el giro del avatar (animación turn) sigue al scroll.
// Mientras la sección está en pantalla, la asistente va al escenario, crece y gira;
// al salir regresa a su esquina.

const SMOOTHING = 0.14; // 0..1: más alto = sigue al scroll más rápido

/**
 * @param {object} opts
 * @param {import("./avatar.js").Avatar} opts.avatar
 * @param {HTMLElement} opts.section     sección alta (por ejemplo 300vh) con un contenedor sticky
 * @param {HTMLElement} [opts.stage]     zona donde se coloca el avatar (por defecto, el centro de la sección)
 * @param {object} opts.depth            efectos de profundidad (para el zoom)
 * @param {() => Promise<void>} opts.goHome
 * @param {(progress: number) => void} [opts.onProgress]
 * @param {(active: boolean) => void} [opts.onActiveChange]
 */
export function createScrollStory({ avatar, section, stage, depth, goHome, onProgress, onActiveChange }) {
  let active = false;
  let target = 0;
  let current = 0;
  let raf = 0;
  let transition = Promise.resolve();

  /** Progreso 0..1 del scroll dentro de la sección. */
  function readProgress() {
    const rect = section.getBoundingClientRect();
    const scrollable = rect.height - window.innerHeight;
    if (scrollable <= 0) return 0;
    return Math.min(1, Math.max(0, -rect.top / scrollable));
  }

  /** La sección "manda" cuando su parte sticky ocupa la pantalla. */
  function isInside() {
    const rect = section.getBoundingClientRect();
    const middle = window.innerHeight / 2;
    return rect.top <= middle && rect.bottom >= middle;
  }

  function stageSpot() {
    const box = (stage || section).getBoundingClientRect();
    const top = Math.max(box.top, 0);
    const bottom = Math.min(box.bottom, window.innerHeight);
    const height = Math.max(0, bottom - top);
    const zoom = Math.min(1.6, Math.max(1, (height * 0.85) / avatar.size.height));
    return {
      x: box.left + box.width / 2,
      y: top + height / 2 + (avatar.size.height * zoom) / 2,
      zoom,
    };
  }

  function enter() {
    active = true;
    onActiveChange?.(true);
    avatar.isHome = false;
    current = target = readProgress();
    avatar.scrub(current);
    const spot = stageSpot();
    transition = transition.then(async () => {
      if (!active) return;
      avatar.face("right");
      await avatar.play("turn");
      await Promise.all([avatar.moveTo(spot.x, spot.y, { duration: 700 }), depth.setZoom(spot.zoom)]);
    });
  }

  function leave() {
    active = false;
    onActiveChange?.(false);
    transition = transition.then(async () => {
      if (active) return;
      await Promise.all([depth.setZoom(1), goHome()]);
      if (!active) avatar.play("idle");
    });
  }

  // Interpolación (lerp) para que el giro no tiemble; se detiene sola al llegar.
  function tick() {
    current += (target - current) * SMOOTHING;
    if (Math.abs(target - current) < 0.0005) current = target;
    avatar.scrub(current);
    onProgress?.(current);
    raf = current === target ? 0 : requestAnimationFrame(tick);
  }

  function onScroll() {
    const inside = isInside();
    if (inside && !active) enter();
    else if (!inside && active) leave();
    if (!active) return;
    target = readProgress();
    if (!raf) raf = requestAnimationFrame(tick);
  }

  function onResize() {
    if (!active) return;
    const spot = stageSpot();
    avatar.setPosition(spot.x, spot.y);
    depth.setZoom(spot.zoom, 0);
  }

  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onResize);
  // Por si la página carga ya dentro de la sección.
  requestAnimationFrame(onScroll);

  return {
    get active() {
      return active;
    },
    destroy() {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
    },
  };
}
