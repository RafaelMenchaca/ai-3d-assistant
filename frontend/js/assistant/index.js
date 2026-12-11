// API pública de la asistente: createAssistant(options).
import { loadManifest, FrameStore } from "./frames.js";
import { Avatar } from "./avatar.js";
import { createDepth } from "./depth.js";

const FIRST_ANIMATIONS = ["idle", "wave"];

/**
 * Crea la asistente dentro de `container`.
 * @param {object} options
 * @param {HTMLElement} options.container
 * @param {string} [options.manifestUrl]  URL del manifest.json del avatar
 * @param {number} [options.height]       alto del avatar en px (CSS)
 * @param {boolean} [options.debug]       muestra el panel de depuración
 * @param {boolean} [options.greet]       saluda al cargar
 */
export function createAssistant(options = {}) {
  const {
    container,
    manifestUrl = "avatar/manifest.json",
    height = 340,
    debug = false,
    greet = true,
  } = options;
  if (!container) throw new Error("createAssistant: falta options.container");

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const cleanups = [];
  let avatar = null;
  let frames = null;
  let destroyed = false;

  // Estructura del DOM (todo con prefijo aia-)
  const root = document.createElement("div");
  root.className = "aia-root";
  root.innerHTML = `
    <div class="aia-depth">
      <div class="aia-glow"></div>
      <div class="aia-shadow"></div>
      <div class="aia-tilt"><canvas class="aia-canvas" aria-hidden="true"></canvas></div>
    </div>
    <div class="aia-loading" role="status">Cargando avatar…</div>
  `;
  container.append(root);
  const el = (selector) => root.querySelector(selector);

  const homePosition = (size) => ({
    x: window.innerWidth - size.width / 2 - 16,
    y: window.innerHeight - 12,
  });

  const ready = (async () => {
    const manifest = await loadManifest(manifestUrl);
    const ratio = (manifest.frameSize?.width ?? 768) / (manifest.frameSize?.height ?? 1024);
    const size = { width: Math.round(height * ratio), height };
    root.style.setProperty("--aia-width", `${size.width}px`);
    root.style.setProperty("--aia-height", `${size.height}px`);

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    frames = new FrameStore(manifest, {
      width: Math.round(size.width * dpr),
      height: Math.round(size.height * dpr),
    });
    // Primero lo que se ve al cargar; el resto en segundo plano.
    await Promise.all(FIRST_ANIMATIONS.map((name) => frames.ensure(name)));
    if (destroyed) return null;

    avatar = new Avatar({ root, canvas: el(".aia-canvas"), manifest, frames, size, reducedMotion });
    avatar.showLabels = debug;
    avatar.isHome = true;
    avatar.setPosition(homePosition(size).x, homePosition(size).y);

    const depth = createDepth({
      avatar,
      tiltEl: el(".aia-tilt"),
      glowEl: el(".aia-glow"),
      shadowEl: el(".aia-shadow"),
      depthEl: el(".aia-depth"),
      reducedMotion,
    });
    cleanups.push(() => depth.destroy());

    const onResize = () => {
      if (avatar.isHome) {
        const home = homePosition(size);
        avatar.setPosition(home.x, home.y);
      }
    };
    window.addEventListener("resize", onResize);
    cleanups.push(() => window.removeEventListener("resize", onResize));

    el(".aia-loading").remove();
    root.classList.add("is-ready");

    if (greet) avatar.play("wave");
    else avatar.play("idle");

    const others = Object.keys(manifest.animations).filter((n) => !FIRST_ANIMATIONS.includes(n));
    Promise.all(others.map((name) => frames.ensure(name)));

    if (debug) {
      const { createDebugPanel } = await import("./debug.js");
      const panel = createDebugPanel({ avatar, manifest, frames, goHome: () => goHome() });
      cleanups.push(() => panel.destroy());
    }
    return avatar;
  })().catch((error) => {
    console.error("[assistant]", error);
    const loading = root.querySelector(".aia-loading");
    if (loading) loading.textContent = "No se pudo cargar el avatar";
    throw error;
  });

  async function goHome() {
    if (!avatar) return;
    const home = homePosition(avatar.size);
    avatar.face("right");
    await avatar.moveTo(home.x, home.y);
    avatar.isHome = true;
  }

  return {
    ready,
    get avatar() {
      return avatar;
    },
    play: (name, opts) => avatar?.play(name, opts),
    moveTo: async (x, y, opts) => {
      if (!avatar) return;
      avatar.isHome = false;
      await avatar.moveTo(x, y, opts);
    },
    goHome,
    destroy() {
      destroyed = true;
      cleanups.forEach((fn) => fn());
      avatar?.destroy();
      frames?.destroy();
      root.remove();
    },
  };
}
