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
import { scanSections, sectionText } from "./sections.js";

const FIRST_ANIMATIONS = ["idle", "wave"];
const LEAVE_MS = 400; // despedida: se desvanece y se encoge hacia sus pies
const LEAVE_MS_REDUCED = 150;
const HIDE_REPLY = "¡Va! Aquí abajo me encuentras 👋";
const BACK_TEXT = "¡Ya volví!";
const TOUR_MAX_STEPS = 8;
const TOUR_PAUSE_MS = 400; // pausa al terminar de describir cada sección
const LOCAL_THINK_MS = 600; // "pensando" mínimo cuando responde el cerebro local

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// Minúsculas y sin acentos, igual que backend/src/providers/mock.js.
const normalize = (t) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const HIDE_COMMAND = /\b(ocultate|escondete|vete un rato|desaparece|minimizate)\b/;

/**
 * Crea la asistente dentro de `container`.
 * @param {object} options
 * @param {HTMLElement} options.container
 * @param {string|null} [options.apiBase] URL base de la API (por ejemplo http://localhost:3000/api).
 *   null = sin servidor: responde localReply, usa la voz del navegador y no muestra el micrófono.
 * @param {(text: string, context: { pageElements: object[], pageSections: object[] }) =>
 *   { text: string, emotion?: string, actions?: object[] } | Promise<object>} [options.localReply]
 *   "cerebro local" sin IA: responde si apiBase es null o si no se puede conectar con el servidor.
 * @param {boolean} [options.chat]        muestra la barra de chat (por defecto true)
 * @param {string} [options.manifestUrl]  URL del manifest.json del avatar
 * @param {number} [options.height]       alto del avatar en px (CSS)
 * @param {boolean} [options.debug]       muestra el panel de depuración
 * @param {boolean} [options.greet]       saluda al cargar
 * @param {boolean} [options.draggable]   se puede arrastrar con mouse, dedo o flechas (por defecto true).
 *   Donde se suelta pasa a ser su "casa" (se guarda en localStorage "aia-home"); doble click la regresa a la esquina.
 * @param {boolean} [options.hideable]    se puede ocultar con el botón "–" o diciéndole "ocúltate" (por defecto true).
 *   El estado se recuerda en localStorage "aia-hidden".
 * @param {boolean|HTMLElement} [options.launcher]  burbuja para volver a mostrarla (por defecto true).
 *   false = sin burbuja (la página llama show()); un HTMLElement = ese botón la muestra
 *   (se le pone `hidden` mientras ella está visible).
 * @param {(hidden: boolean) => void} [options.onHiddenChange]  se llama al terminar de ocultarse o mostrarse
 * @param {HTMLElement} [options.scrollSection]  sección alta donde el avatar gira con el scroll
 * @param {(progress: number) => void} [options.onScrollProgress]
 * @param {(active: boolean) => void} [options.onScrollActive]
 */
export function createAssistant(options = {}) {
  const {
    container,
    manifestUrl = "avatar/manifest.json",
    apiBase = "/api",
    localReply,
    chat: withChat = true,
    audioDefault = false,
    height = Math.min(340, Math.round(window.innerHeight * 0.4)),
    debug = false,
    greet = true,
    draggable = true,
    hideable = true,
    launcher: launcherOption = true,
    onHiddenChange,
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
  let actionsDone = Promise.resolve(); // se resuelve cuando termina runActions (y ya regresó a casa)
  let queue = null;
  let pointer = null;
  let touring = false; // las acciones en curso son un recorrido (se pueden cancelar)
  let tourGen = 0; // sube al cancelar: el paso en curso deja de hablar
  let drag = null;
  let hidden = hideable && readHidden(); // estado destino (lo que verá quien pregunte `hidden`)
  let visibility = Promise.resolve(); // cola de animaciones ocultar/mostrar
  const chat = createChat({ apiBase });
  const voice = createVoice({ apiBase, avatar: { setRate: (rate) => avatar?.setRate(rate) } });
  if (localStorage.getItem("aia-audio") === null && audioDefault) voice.setEnabled(true);
  const chatBar = withChat
    ? createChatBar({
        onSubmit: (text) => ask(text),
        onMic: apiBase === null ? undefined : () => toggleMic(), // sin servidor no hay /stt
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
      ${
        hideable
          ? '<button class="aia-hide" type="button" aria-label="Ocultar a la asistente" title="Ocultar a la asistente">–</button>'
          : ""
      }
    </div>
    <div class="aia-loading" role="status">Cargando avatar…</div>
  `;
  container.append(root);
  const el = (selector) => root.querySelector(selector);

  // Botón "–": frena el pointerdown para que no empiece un arrastre.
  const hideButton = el(".aia-hide");
  if (hideButton) {
    const stop = (event) => event.stopPropagation();
    const onHideClick = () => hide();
    hideButton.addEventListener("pointerdown", stop);
    hideButton.addEventListener("click", onHideClick);
    cleanups.push(() => {
      hideButton.removeEventListener("pointerdown", stop);
      hideButton.removeEventListener("click", onHideClick);
    });
  }

  // Burbuja para volver: la propia (true), la de la página (HTMLElement) o ninguna (false).
  const ownLauncher = hideable && launcherOption === true;
  let launcher = null;
  if (ownLauncher) {
    launcher = document.createElement("button");
    launcher.type = "button";
    launcher.className = "aia-launcher";
    launcher.setAttribute("aria-label", "Mostrar a la asistente");
    launcher.title = "Mostrar a la asistente";
    launcher.innerHTML = '<span class="aia-launcher-icon" aria-hidden="true">✨</span>';
    document.body.append(launcher);
  } else if (hideable && launcherOption instanceof HTMLElement) {
    launcher = launcherOption;
  }
  if (launcher) {
    const onLauncherClick = () => show();
    launcher.addEventListener("click", onLauncherClick);
    cleanups.push(() => {
      launcher.removeEventListener("click", onLauncherClick);
      if (ownLauncher) launcher.remove();
    });
  }

  // Si se quedó oculta la última vez, arranca oculta (sin despedida).
  if (hidden) {
    root.classList.add("is-hidden", "is-leaving");
    if (chatBar) chatBar.element.hidden = true;
  }
  if (launcher) launcher.hidden = !hidden;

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
      drag = createDrag({
        avatar,
        grabEl: el(".aia-grab"),
        canDrag: () => !hidden && !runningActions && !story?.active,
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

    if (greet && !hidden) avatar.play("wave");
    else avatar.play("idle");

    pointer = createPointer({ avatar, reducedMotion, clamp: (x, y) => clampPosition(x, y) });
    queue = createActionQueue({
      click_element: (el) => pointer.clickElement(el),
      point_at: (el) => pointer.pointAt(el),
      scroll_to: (el) => pointer.scrollTo(el),
      tour_section: (el, action) => tourStep(el, action.args?.text),
    });

    bubbles = createBubbles({ avatar, reducedMotion });
    cleanups.push(() => bubbles.destroy());
    if (greet && greeting && !hidden) setTimeout(() => !busy && !hidden && bubbles.show(greeting), 500);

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

    // Arrancó oculta: sin render ni escenario hasta que la muestren.
    // (Si en este rato ya la mostraron, show() espera a `ready` y la reanuda.)
    if (root.classList.contains("is-hidden")) {
      avatar.pause();
      story?.pause();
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
      if (touring) {
        // Grabar corta el recorrido (el micrófono queda libre cuando termina de regresar).
        stopTour();
        return;
      }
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

  /** Pide la respuesta al servidor, o al cerebro local si no hay servidor o no se puede conectar. */
  async function getReply(text) {
    const context = { pageElements: scanElements(), pageSections: scanSections() };
    if (apiBase !== null) {
      try {
        return await chat.send(text, context);
      } catch (error) {
        // Solo los fallos de red: los errores que responde el servidor se muestran como siempre.
        if (!localReply || error.message !== "network") throw error;
      }
    } else if (!localReply) {
      throw Object.assign(new Error("no_server"), { friendly: "Aquí no tengo un servidor para responderte." });
    }
    const [reply] = await Promise.all([localReply(text, context), wait(LOCAL_THINK_MS)]);
    return { text: reply.text, emotion: reply.emotion || "neutral", actions: reply.actions || [] };
  }

  /** Enciende o apaga la voz y actualiza el botón 🔇/🔊 de la barra. */
  function setAudio(on) {
    voice.setEnabled(on);
    chatBar?.setAudio(voice.enabled);
  }

  /** Envía un mensaje a la IA: piensa, responde en un globo y vuelve a idle. */
  async function ask(text) {
    if (hidden) return null;
    if (busy || !text?.trim()) return;
    busy = true;
    chatBar?.setBusy(true);
    try {
      await ready;
      // "ocúltate", "vete un rato"…: se resuelve aquí, sin llamar a la IA.
      if (hideable && HIDE_COMMAND.test(normalize(text))) {
        voice.stop();
        bubbles.clear();
        act("talk");
        await bubbles.show(HIDE_REPLY).done;
        await wait(700);
        act("idle");
        await hide();
        return { text: HIDE_REPLY, emotion: "happy", actions: [] };
      }
      bubbles.clear();
      const thought = bubbles.thinking();
      act("think");
      let reply;
      try {
        reply = await getReply(text.trim());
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
    // Un recorrido no arranca si la ocultaron mientras decía su frase de entrada.
    if (hidden && actions.some((a) => a.name === "tour_section")) return [];
    let finished;
    actionsDone = new Promise((resolve) => (finished = resolve));
    runningActions = true;
    touring = actions.some((a) => a.name === "tour_section");
    if (touring) document.addEventListener("keydown", onTourKey);
    updateLock();
    try {
      await story?.pause();
      await queue.run(actions);
    } finally {
      if (touring) {
        document.removeEventListener("keydown", onTourKey);
        clearTouring();
        touring = false;
      }
      story?.resume();
      if (!story?.active) {
        await goHome();
        act("idle");
      }
      runningActions = false;
      updateLock();
      finished();
    }
  }

  /** Un paso del recorrido: va a la sección, la señala y la describe (voz o globo). */
  async function tourStep(el, text) {
    const gen = tourGen;
    bubbles.clear();
    const unmark = await pointer.presentSection(el);
    try {
      if (gen !== tourGen || !text) return;
      const spoke = await speakAloud(text);
      if (gen !== tourGen) return;
      if (!spoke) {
        act("talk");
        await bubbles.show(text, { variant: "normal" }).done;
      }
      act("idle");
      if (gen === tourGen) await wait(TOUR_PAUSE_MS);
    } finally {
      unmark();
    }
  }

  function clearTouring() {
    document.querySelectorAll(".aia-touring").forEach((el) => el.classList.remove("aia-touring"));
  }

  function onTourKey(event) {
    if (event.key === "Escape" && touring) {
      event.preventDefault();
      stopTour();
    }
  }

  /** Corta el recorrido: se calla, quita globos y resaltados, y regresa a casa. */
  function stopTour() {
    if (!touring) return Promise.resolve();
    queue.cancel();
    tourGen++;
    voice.stop();
    showSubtitle("");
    bubbles.clear();
    clearTouring();
    return actionsDone;
  }

  /** Recorrido sin IA (cero tokens): usa las secciones marcadas tal cual. */
  async function tour({ intro = "¡Te enseño la página!" } = {}) {
    if (hidden || busy) return null;
    busy = true;
    chatBar?.setBusy(true);
    try {
      await ready;
      if (hidden) return null;
      const sections = scanSections();
      if (!sections.length) {
        await say("No encontré secciones para explicarte.", { emotion: "thinking" });
        return null;
      }
      const actions = sections
        .slice(0, TOUR_MAX_STEPS)
        .map((s) => ({ name: "tour_section", args: { id: s.id, text: sectionText(s) } }));
      voice.stop();
      bubbles.clear();
      if (intro) {
        const spoke = await speakAloud(intro);
        if (!spoke) {
          act("talk");
          await bubbles.show(intro, { variant: "normal" }).done;
        }
      }
      await runActions(actions);
      return { text: intro, emotion: "happy", actions };
    } finally {
      busy = false;
      chatBar?.setBusy(false);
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

  function readHidden() {
    try {
      return localStorage.getItem("aia-hidden") === "1";
    } catch {
      return false;
    }
  }

  function saveHidden(value) {
    try {
      if (value) localStorage.setItem("aia-hidden", "1");
      else localStorage.removeItem("aia-hidden");
    } catch {
      /* sin localStorage: el estado dura solo esta visita */
    }
  }

  /** Copia la cabeza del canvas actual a la burbuja; si no se puede, se queda el "✨". */
  function snapshotFace() {
    if (!ownLauncher || !avatar) return;
    try {
      const source = avatar.canvas;
      const side = source.width * 0.55;
      const sx = (source.width - side) / 2;
      const sy = Math.max(0, source.height * 0.24 - side / 2);
      const face = document.createElement("canvas");
      face.className = "aia-launcher-face";
      face.width = face.height = 112;
      face.setAttribute("aria-hidden", "true");
      face.getContext("2d").drawImage(source, sx, sy, side, side, 0, 0, face.width, face.height);
      launcher.replaceChildren(face);
    } catch {
      /* canvas sin acceso: queda el ícono */
    }
  }

  /** Oculta a la asistente (con despedida). Si ya está oculta, no hace nada. */
  function hide() {
    if (hidden) return visibility;
    hidden = true;
    visibility = visibility.then(doHide);
    return visibility;
  }

  /** La vuelve a mostrar en su última casa. Si ya está visible, no hace nada. */
  function show() {
    if (!hidden) return visibility;
    hidden = false;
    visibility = visibility.then(doShow);
    return visibility;
  }

  async function doHide() {
    saveHidden(true);
    drag?.cancel();
    await ready;
    // En un recorrido: termina el paso actual y salta los demás.
    if (touring) queue.cancel();
    // Si está tocando botones, termina, regresa a casa y luego se va.
    while (runningActions) await actionsDone;
    if (!hidden) return; // la mostraron mientras esperaba
    voice.stop();
    voice.cancelRecording();
    chatBar?.setRecording(false);
    showSubtitle("");
    await story?.pause();
    if (!reducedMotion) {
      avatar.play("wave");
      await wait(500);
    }
    bubbles.clear();
    root.classList.add("is-leaving");
    await wait(reducedMotion ? LEAVE_MS_REDUCED : LEAVE_MS);
    snapshotFace();
    root.classList.add("is-hidden");
    if (chatBar) chatBar.element.hidden = true;
    avatar.pause();
    avatar.play("idle");
    if (launcher) launcher.hidden = false;
    onHiddenChange?.(true);
  }

  async function doShow() {
    saveHidden(false);
    if (launcher) launcher.hidden = true;
    if (chatBar) chatBar.element.hidden = false;
    await ready;
    const home = homePosition(avatar.size);
    avatar.face("right");
    avatar.setPosition(home.x, home.y);
    avatar.isHome = true;
    avatar.resume();
    root.classList.remove("is-hidden");
    void root.offsetWidth; // aplica el estado "is-leaving" antes de quitarlo, para que haya transición
    root.classList.remove("is-leaving");
    story?.resume();
    act("wave");
    bubbles.show(BACK_TEXT);
    await wait(reducedMotion ? LEAVE_MS_REDUCED : LEAVE_MS);
    onHiddenChange?.(false);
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
    hide,
    show,
    toggle: () => (hidden ? show() : hide()),
    get hidden() {
      return hidden;
    },
    say,
    ask,
    tour,
    stopTour,
    runActions,
    /** true mientras responde, hace acciones o da un recorrido. */
    get busy() {
      return busy || runningActions;
    },
    setAudio,
    voice,
    get history() {
      return chat.history;
    },
    destroy() {
      destroyed = true;
      queue?.cancel();
      document.removeEventListener("keydown", onTourKey);
      clearTouring();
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
