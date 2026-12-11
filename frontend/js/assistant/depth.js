// Efectos de profundidad para que el avatar 2D se sienta 3D:
// inclinación con el mouse, sombra en el piso, escala por distancia y parallax del fondo.

const MAX_TILT_DEG = 6;
const PARALLAX_PX = 14;

export function createDepth({ avatar, tiltEl, glowEl, shadowEl, depthEl, reducedMotion }) {
  let target = { rx: 0, ry: 0 };
  let current = { rx: 0, ry: 0 };
  let raf = 0;

  /** Más arriba en la pantalla = más lejos = un poco más pequeño. */
  function scaleForY(y) {
    const t = Math.min(1, Math.max(0, y / window.innerHeight));
    return 0.88 + 0.12 * t;
  }

  function applyScale() {
    const scale = reducedMotion ? 1 : scaleForY(avatar.position.y);
    avatar.setScale(scale);
    depthEl.style.transform = `scale(${scale})`;
    shadowEl.style.opacity = String(0.25 + 0.2 * scale);
  }

  function onPointerMove(event) {
    const rect = tiltEl.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    // Normalizado a -1..1 respecto al tamaño de la ventana.
    const nx = Math.max(-1, Math.min(1, (event.clientX - cx) / (window.innerWidth / 2)));
    const ny = Math.max(-1, Math.min(1, (event.clientY - cy) / (window.innerHeight / 2)));
    target = { rx: -ny * MAX_TILT_DEG, ry: nx * MAX_TILT_DEG };
    if (!raf) raf = requestAnimationFrame(tick);
  }

  function onPointerLeave() {
    target = { rx: 0, ry: 0 };
    if (!raf) raf = requestAnimationFrame(tick);
  }

  // Interpolación suave; se detiene sola cuando llega al objetivo.
  function tick() {
    current.rx += (target.rx - current.rx) * 0.12;
    current.ry += (target.ry - current.ry) * 0.12;
    tiltEl.style.transform = `rotateX(${current.rx.toFixed(2)}deg) rotateY(${current.ry.toFixed(2)}deg)`;
    const px = (-current.ry / MAX_TILT_DEG) * PARALLAX_PX;
    const py = (current.rx / MAX_TILT_DEG) * PARALLAX_PX;
    glowEl.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px)`;
    shadowEl.style.translate = `${(-px * 0.5).toFixed(1)}px 0`;
    const settled = Math.abs(target.rx - current.rx) < 0.01 && Math.abs(target.ry - current.ry) < 0.01;
    raf = settled ? 0 : requestAnimationFrame(tick);
  }

  avatar.scaleForY = (y) => (reducedMotion ? 1 : scaleForY(y));

  const offMove = avatar.on((event) => {
    if (event.type === "move") applyScale();
  });

  if (!reducedMotion) {
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onPointerLeave);
  }
  applyScale();

  return {
    refresh: applyScale,
    destroy() {
      cancelAnimationFrame(raf);
      offMove();
      window.removeEventListener("pointermove", onPointerMove);
      document.documentElement.removeEventListener("pointerleave", onPointerLeave);
    },
  };
}
