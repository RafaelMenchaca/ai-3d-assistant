// API pública de la asistente: createAssistant(options).
import { loadManifest, FrameStore } from "./frames.js";
import { Avatar } from "./avatar.js";
import { createDepth } from "./depth.js";
import { createScrollStory } from "./scroll.js";
import { createBubbles } from "./bubbles.js";
import { createChat } from "./chat.js";
import { createChatBar } from "./ui.js";
import { scanElements, createActionQueue } from "./actions.js";
import { createPointer } from "./pointer.js";
import { createVoice } from "./voice.js";
import { createDrag } from "./drag.js";

const FIRST_ANIMATIONS = ["idle", "wave"];

/**
 * Crea la asistente dentro de `container`.
 * @param {object} options
 * @param {HTMLElement} options.container
 * @param {string} [options.apiBase]      URL base de la API (por ejemplo http://localhost:3000/api)
 * @param {boolean} [options.chat]        muestra la barra de chat (por defecto true)
 * @param {string} [options.manifestUrl]  URL del manifest.json del avatar
 * @param {number} [options.height]       alto del avatar en px (CSS)
 * @param {boolean} [options.debug]       muestra el panel de depuración
 * @param {boolean} [options.greet]       saluda al cargar
 * @param {boolean} [options.draggable]   se puede arrastrar con mouse, dedo o flechas (por defecto true).
 *   Donde se suelta pasa a ser su "casa" (se guarda en localStorage "aia-home"); doble click la regresa a la esquina.
 * @param {HTMLElement} [options.scrollSection]  sección alta donde el avatar gira con el scroll
 * @param {(progress: number) => void} [options.onScrollProgress]
 * @param {(active: boolean) => void} [options.onScrollActive]
 */
export function createAssistant(options = {}) {
  const {
    container,
    manifestUrl = "avatar/manifest.json",
    apiBase = "/api",
    chat: withChat = true,
    audioDefault = false,
    height = Math.min(340, Math.round(window.innerHeight * 0.4)),
    debug = false,
    greet = true,
    draggable = true,
    greeting = "¡Hola! Escríbeme abajo y platicamos.",
    scrollSection = null,
    onScrollProgress,
    onScrollActive,
  } = options;
  if (!container) throw new Error("createAssistant: falta options.container");

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const cleanups = [];
  let avatar = null;
  let frames = null;
  let destroyed = false;
  let bubbles = null;
  let story = null;
  let busy = false;
  let runningActions = false; // mientras camina a botones, pointer.js controla su posición
  let queue = null;
  const chat = createChat({ apiBase });
  const voice = createVoice({ apiBase, avatar: { setRate: (rate) => avatar?.setRate(rate) } });
  if (localStorage.getItem("aia-audio") === null && audioDefault) voice.setEnabled(true);
  const chatBar = withChat
    ? createChatBar({
        onSubmit: (text) => ask(text),
        onMic: () => toggleMic(),
        onToggleAudio: (on) => voice.setEnabled(on),
        audioOn: voice.enabled,
      })
    : null;
  if (chatBar) cleanups.push(() => chatBar.destroy());
  const subtitle = document.createElement("div");
  subtitle.className = "aia-subtitle";
  subtitle.setAttribute("aria-live", "polite");
  document.body.append(subtitle);
  cleanups.push(() => {
    voice.stop();
    voice.cancelRecording();
    subtitle.remove();
  });
  loadComicFonts();

  // Estructura del DOM (todo con prefijo aia-)
  const root = document.createElement("div");
  root.className = "aia-root";
  root.innerHTML = `
    <div class="aia-depth">
      <div class="aia-glow"></div>
      <div class="aia-shadow"></div>
      <div class="aia-tilt"><canvas class="aia-canvas" aria-hidden="true"></canvas></div>
      ${draggable ? '<div class="aia-grab"></div>' : ""}
    </div>
    <div class="aia-loading" role="status">Cargando avatar…</div>
  `;
  container.append(root);
  const el = (selector) => root.querySelector(selector);

  // Esquina inferior derecha; si la barra de chat quedaría debajo del avatar, se sube un poco.
  const cornerPosition = (size) => {
    let y = window.innerHeight - 12;
    if (chatBar) {
      const bar = chatBar.element.getBoundingClientRect();
      if (bar.right > window.innerWidth - size.width - 16) y = bar.top - 4;
    }
    return { x: window.innerWidth - size.width / 2 - 16, y };
  };

  /** Limita los pies a la ventana (con el avatar completo visible) y por encima de la barra de chat. */
  function clampPosition(x, y, size = avatar?.size) {
    if (!size) return { x, y };
    const scaleAt = (feetY) => avatar?.scaleForY?.(feetY) ?? avatar?.scale ?? 1;
    const halfW = (size.width * scaleAt(y)) / 2;
    x = Math.min(window.innerWidth - halfW, Math.max(halfW, x));
    y = Math.min(window.innerHeight, y);
    if (chatBar) {
      const bar = chatBar.element.getBoundingClientRect();
      // Los pies (no todo el ancho del canvas, que es casi transparente) sobre la barra: se sube.
      const feetHalf = halfW * 0.35;
      if (bar.width && x + feetHalf > bar.left && x - feetHalf < bar.right && y > bar.top - 4) y = bar.top - 4;
    }
    // La escala depende de y, así que el alto se calcula con la y ya ajustada.
    y = Math.max(size.height * scaleAt(y), y);
    return { x, y };
  }

  /** Casa guardada al soltarla ({ fx, fy } como fracción de la ventana) o null. */
  function savedHome() {
    try {
      const data = JSON.parse(localStorage.getItem("aia-home"));
      if (Number.isFinite(data?.fx) && Number.isFinite(data?.fy)) return data;
    } catch {
      /* dato corrupto: se ignora */
    }
    return null;
  }

  function saveHome(x, y) {
    try {
      localStorage.setItem("aia-home", JSON.stringify({ fx: x / window.innerWidth, fy: y / window.innerHeight }));
    } catch {
      /* sin localStorage (modo privado): la casa dura solo esta sesión de la página */
    }
  }

  const homePosition = (size) => {
    const home = draggable && savedHome();
    if (!home) return cornerPosition(size);
    return clampPosition(home.fx * window.innerWidth, home.fy * window.innerHeight, size);
  };

  function updateLock() {
    root.classList.toggle("is-locked", runningActions || Boolean(story?.active));
  }

  const ready = (async () => {
    const manifest = await loadManifest(manifestUrl);
    const ratio = (manifest.frameSize?.width ?? 768) / (manifest.frameSize?.height ?? 1024);
    const size = { width: Math.round(height * ratio), height };
    root.style.setProperty("--aia-width", `${size.width}px`);
    root.style.setProperty("--aia-height", `${size.height}px`);

    // Con escenario de scroll el avatar se agranda, así que se dibuja con más resolución.
    const dpr = Math.min((window.devicePixelRatio || 1) * (scrollSection ? 1.5 : 1), 3);
    frames = new FrameStore(manifest, {
      width: Math.round(size.width * dpr),
      height: Math.round(size.height * dpr),
    });
    // Primero lo que se ve al cargar; el resto en segundo plano.
    await Promise.all(FIRST_ANIMATIONS.map((name) => frames.ensure(name)));
    if (destroyed) return null;

    avatar = new Avatar({ root, canvas: el(".aia-canvas"), manifest, frames, size, pixelRatio: dpr, reducedMotion });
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

    if (draggable) {
      const drag = createDrag({
        avatar,
        grabEl: el(".aia-grab"),
        canDrag: () => !runningActions && !story?.active,
        clamp: (x, y) => clampPosition(x, y),
        onDragStateChange: (dragging) => root.classList.toggle("is-dragging", dragging),
        onGrab: () => {
          if (!busy) act("think"); // "¡eh!": parece sorprendida
        },
        onDrop: (pos, { source }) => {
          if (source !== "cancel") saveHome(pos.x, pos.y);
          avatar.isHome = true;
          if (busy || source === "keyboard") return;
          if (reducedMotion) {
            act("idle");
            return;
          }
          act("happy").then(() => {
            if (!busy && avatar.current?.name === "happy") act("idle");
          });
        },
        onClick: () => {
          if (!busy) act("wave");
        },
        onReset: () => resetHome(),
      });
      cleanups.push(() => drag.destroy());
    }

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

    const pointer = createPointer({ avatar, reducedMotion });
    queue = createActionQueue({
      click_element: (el) => pointer.clickElement(el),
      point_at: (el) => pointer.pointAt(el),
      scroll_to: (el) => pointer.scrollTo(el),
    });

    bubbles = createBubbles({ avatar, reducedMotion });
    cleanups.push(() => bubbles.destroy());
    if (greet && greeting) setTimeout(() => !busy && bubbles.show(greeting), 500);

    if (scrollSection) {
      story = createScrollStory({
        avatar,
        section: scrollSection,
        stage: scrollSection.querySelector("[data-aia-stage]"),
        depth,
        goHome: () => goHome(),
        onProgress: onScrollProgress,
        onActiveChange: (active) => {
          updateLock();
          onScrollActive?.(active);
        },
      });
      cleanups.push(() => story.destroy());
    }

    // El resto de animaciones se carga cuando el navegador está libre.
    // "turn" (60 frames) solo hace falta si hay sección de scroll o panel de depuración.
    const others = Object.keys(manifest.animations).filter(
      (n) => !FIRST_ANIMATIONS.includes(n) && (n !== "turn" || scrollSection || debug)
    );
    const whenIdle = window.requestIdleCallback || ((fn) => setTimeout(fn, 300));
    whenIdle(() => others.forEach((name) => !destroyed && frames.ensure(name)));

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

  /** Cambia la animación, salvo cuando el avatar está girando en la sección de scroll. */
  function act(name) {
    if (!avatar || story?.active) return Promise.resolve();
    return avatar.play(name);
  }

  function showSubtitle(text) {
    subtitle.textContent = text;
    subtitle.classList.toggle("is-visible", Boolean(text));
  }

  /** Habla con voz (con subtítulos). Si la voz falla, devuelve false. */
  async function speakAloud(text) {
    if (!voice.enabled) return false;
    act("talk");
    showSubtitle(text);
    try {
      await voice.speak(text);
      return true;
    } catch (error) {
      console.warn("[assistant] sin voz disponible", error);
      return false;
    } finally {
      showSubtitle("");
    }
  }

  /** La asistente dice un texto: con voz si el audio está activo, si no en un globo. */
  async function say(text, { emotion = "neutral" } = {}) {
    await ready;
    const spoke = await speakAloud(text);
    if (!spoke) {
      const shout = emotion === "surprised" || (/^¡[^.?]{1,70}!$/.test(text.trim()) && text.length < 70);
      act("talk");
      const bubble = bubbles.show(text, { variant: shout ? "shout" : "normal" });
      await bubble.done;
    }
    if (emotion === "happy") act("happy");
    else act("idle");
  }

  /** Micrófono: un click empieza a grabar, otro click envía lo que dijiste. */
  async function toggleMic() {
    await ready;
    if (!voice.recording) {
      if (busy) return;
      try {
        voice.stop();
        bubbles.clear();
        await voice.startRecording();
        chatBar?.setRecording(true);
        act("think"); // escuchando
      } catch (error) {
        await say(error.friendly || "No pude usar el micrófono.", { emotion: "thinking" });
      }
      return;
    }
    chatBar?.setRecording(false);
    chatBar?.setBusy(true);
    let text = "";
    try {
      text = await voice.stopRecording();
    } catch (error) {
      chatBar?.setBusy(false);
      await say(error.friendly, { emotion: "thinking" });
      return;
    }
    chatBar?.setBusy(false);
    if (!text) {
      await say("No escuché nada. ¿Lo intentamos otra vez?", { emotion: "thinking" });
      return;
    }
    showSubtitle(`🎤 ${text}`);
    setTimeout(() => subtitle.textContent === `🎤 ${text}` && showSubtitle(""), 2500);
    await ask(text);
  }

  /** Envía un mensaje a la IA: piensa, responde en un globo y vuelve a idle. */
  async function ask(text) {
    if (busy || !text?.trim()) return;
    busy = true;
    chatBar?.setBusy(true);
    try {
      await ready;
      bubbles.clear();
      const thought = bubbles.thinking();
      act("think");
      let reply;
      try {
        reply = await chat.send(text.trim(), { pageElements: scanElements() });
      } catch (error) {
        thought.close();
        await say(error.friendly || "Algo salió mal. Intenta otra vez.", { emotion: "thinking" });
        return null;
      }
      thought.close();
      if (reply.actions?.length) {
        // Dice su frase y luego hace las acciones en orden.
        const spoke = await speakAloud(reply.text);
        if (!spoke) {
          act("talk");
          await bubbles.show(reply.text, { variant: "normal" }).done;
        }
        await runActions(reply.actions);
      } else {
        await say(reply.text, { emotion: reply.emotion });
      }
      return reply;
    } finally {
      busy = false;
      chatBar?.setBusy(false);
    }
  }

  /** Ejecuta acciones [{ name, args: { id } }] en cola y luego regresa a su lugar. */
  async function runActions(actions) {
    await ready;
    runningActions = true;
    updateLock();
    try {
      await story?.pause();
      await queue.run(actions);
    } finally {
      story?.resume();
      if (!story?.active) {
        await goHome();
        act("idle");
      }
      runningActions = false;
      updateLock();
    }
  }

  async function goHome() {
    if (!avatar) return;
    const home = homePosition(avatar.size);
    avatar.face("right");
    await avatar.moveTo(home.x, home.y);
    avatar.isHome = true;
  }

  /** Olvida la casa personalizada y regresa a la esquina. */
  async function resetHome() {
    try {
      localStorage.removeItem("aia-home");
    } catch {
      /* sin localStorage */
    }
    await goHome();
  }

  /** Fija una casa nueva (pies en x, y de la ventana) y la lleva ahí. */
  async function setHome(x, y) {
    await ready;
    const pos = clampPosition(x, y);
    saveHome(pos.x, pos.y);
    await goHome();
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
    resetHome,
    setHome,
    say,
    ask,
    runActions,
    voice,
    get history() {
      return chat.history;
    },
    destroy() {
      destroyed = true;
      cleanups.forEach((fn) => fn());
      avatar?.destroy();
      frames?.destroy();
      root.remove();
    },
  };
}

/** Fuentes de cómic de Google Fonts (una sola vez por página). */
function loadComicFonts() {
  if (document.querySelector("link[data-aia-fonts]")) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.dataset.aiaFonts = "";
  link.href = "https://fonts.googleapis.com/css2?family=Bangers&family=Comic+Neue:wght@700&display=swap";
  document.head.append(link);
}
