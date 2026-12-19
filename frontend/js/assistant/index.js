// Public API of the assistant: createAssistant(options).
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
const LEAVE_MS = 400; // farewell: fades out and shrinks toward her feet
const LEAVE_MS_REDUCED = 150;
const HIDE_REPLY = "¡Va! Aquí abajo me encuentras 👋";
const BACK_TEXT = "¡Ya volví!";
const TOUR_MAX_STEPS = 8;
const TOUR_PAUSE_MS = 400; // pause after describing each section
const LOCAL_THINK_MS = 600; // minimum "thinking" time when the local brain replies

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// Lowercase and without accents, same as backend/src/providers/mock.js.
const normalize = (t) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const HIDE_COMMAND = /\b(ocultate|escondete|vete un rato|desaparece|minimizate)\b/;

/**
 * Creates the assistant inside `container`.
 * @param {object} options
 * @param {HTMLElement} options.container
 * @param {string|null} [options.apiBase] Base URL of the API (for example http://localhost:3000/api).
 *   null = no server: localReply answers, the browser voice is used and the microphone is not shown.
 * @param {(text: string, context: { pageElements: object[], pageSections: object[] }) =>
 *   { text: string, emotion?: string, actions?: object[] } | Promise<object>} [options.localReply]
 *   "local brain" without AI: replies if apiBase is null or if the server can't be reached.
 * @param {boolean} [options.chat]        shows the chat bar (default true)
 * @param {string} [options.manifestUrl]  URL of the avatar's manifest.json
 * @param {number} [options.height]       avatar height in px (CSS)
 * @param {boolean} [options.debug]       shows the debug panel
 * @param {boolean} [options.greet]       greets on load
 * @param {boolean} [options.draggable]   can be dragged with mouse, finger or arrow keys (default true).
 *   Where she is dropped becomes her "home" (saved in localStorage "aia-home"); double click sends her back to the corner.
 * @param {boolean} [options.hideable]    can be hidden with the "–" button or by telling her "ocúltate" (default true).
 *   The state is remembered in localStorage "aia-hidden".
 * @param {boolean|HTMLElement} [options.launcher]  bubble to show her again (default true).
 *   false = no bubble (the page calls show()); an HTMLElement = that button shows her
 *   (it gets `hidden` while she is visible).
 * @param {(hidden: boolean) => void} [options.onHiddenChange]  called when she finishes hiding or showing
 * @param {HTMLElement} [options.scrollSection]  tall section where the avatar turns with the scroll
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
  if (!container) throw new Error("createAssistant: options.container is missing");

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const cleanups = [];
  let avatar = null;
  let frames = null;
  let destroyed = false;
  let bubbles = null;
  let story = null;
  let busy = false;
  let runningActions = false; // while she walks to buttons, pointer.js controls her position
  let actionsDone = Promise.resolve(); // resolves when runActions finishes (and she is already back home)
  let queue = null;
  let pointer = null;
  let touring = false; // the actions in progress are a tour (they can be cancelled)
  let tourGen = 0; // incremented on cancel: the step in progress stops talking
  let drag = null;
  let hidden = hideable && readHidden(); // target state (what anyone reading `hidden` will see)
  let visibility = Promise.resolve(); // queue of hide/show animations
  const chat = createChat({ apiBase });
  const voice = createVoice({ apiBase, avatar: { setRate: (rate) => avatar?.setRate(rate) } });
  if (localStorage.getItem("aia-audio") === null && audioDefault) voice.setEnabled(true);
  const chatBar = withChat
    ? createChatBar({
        onSubmit: (text) => ask(text),
        onMic: apiBase === null ? undefined : () => toggleMic(), // without a server there is no /stt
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

  // DOM structure (everything prefixed with aia-)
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

  // "–" button: stops pointerdown so a drag doesn't start.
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

  // Bubble to come back: our own (true), the page's (HTMLElement) or none (false).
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

  // If she was left hidden last time, she starts hidden (no farewell).
  if (hidden) {
    root.classList.add("is-hidden", "is-leaving");
    if (chatBar) chatBar.element.hidden = true;
  }
  if (launcher) launcher.hidden = !hidden;

  // Bottom right corner; if the chat bar would end up under the avatar, she moves up a bit.
  const cornerPosition = (size) => {
    let y = window.innerHeight - 12;
    if (chatBar) {
      const bar = chatBar.element.getBoundingClientRect();
      if (bar.right > window.innerWidth - size.width - 16) y = bar.top - 4;
    }
    return { x: window.innerWidth - size.width / 2 - 16, y };
  };

  /** Keeps the feet inside the window (with the whole avatar visible) and above the chat bar. */
  function clampPosition(x, y, size = avatar?.size) {
    if (!size) return { x, y };
    const scaleAt = (feetY) => avatar?.scaleForY?.(feetY) ?? avatar?.scale ?? 1;
    const halfW = (size.width * scaleAt(y)) / 2;
    x = Math.min(window.innerWidth - halfW, Math.max(halfW, x));
    y = Math.min(window.innerHeight, y);
    if (chatBar) {
      const bar = chatBar.element.getBoundingClientRect();
      // The feet (not the full canvas width, which is mostly transparent) over the bar: she moves up.
      const feetHalf = halfW * 0.35;
      if (bar.width && x + feetHalf > bar.left && x - feetHalf < bar.right && y > bar.top - 4) y = bar.top - 4;
    }
    // The scale depends on y, so the height is calculated with the already adjusted y.
    y = Math.max(size.height * scaleAt(y), y);
    return { x, y };
  }

  /** Home saved when she was dropped ({ fx, fy } as a fraction of the window) or null. */
  function savedHome() {
    try {
      const data = JSON.parse(localStorage.getItem("aia-home"));
      if (Number.isFinite(data?.fx) && Number.isFinite(data?.fy)) return data;
    } catch {
      /* corrupt data: ignored */
    }
    return null;
  }

  function saveHome(x, y) {
    try {
      localStorage.setItem("aia-home", JSON.stringify({ fx: x / window.innerWidth, fy: y / window.innerHeight }));
    } catch {
      /* no localStorage (private mode): the home only lasts for this page session */
    }
  }

  const homePosition = (size) => {
    const home = draggable && savedHome();
    if (!home) return cornerPosition(size);
    return clampPosition(home.fx * window.innerWidth, home.fy * window.innerHeight, size);
  };

  function updateLock() {
    root.classList.toggle("is-locked", runningActions || Boolean(story?.active));
    // On a tour the "–" button stays available to cut it short.
    root.classList.toggle("is-touring", runningActions && touring);
  }

  const ready = (async () => {
    const manifest = await loadManifest(manifestUrl);
    const ratio = (manifest.frameSize?.width ?? 768) / (manifest.frameSize?.height ?? 1024);
    const size = { width: Math.round(height * ratio), height };
    root.style.setProperty("--aia-width", `${size.width}px`);
    root.style.setProperty("--aia-height", `${size.height}px`);

    // With a scroll stage the avatar gets bigger, so it is drawn at a higher resolution.
    const dpr = Math.min((window.devicePixelRatio || 1) * (scrollSection ? 1.5 : 1), 3);
    frames = new FrameStore(manifest, {
      width: Math.round(size.width * dpr),
      height: Math.round(size.height * dpr),
    });
    // First what is visible on load; the rest in the background.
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
          if (!busy) act("think"); // "hey!": she looks surprised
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

    // She started hidden: no rendering or stage until she is shown.
    // (If she was already shown in the meantime, show() waits for `ready` and resumes her.)
    if (root.classList.contains("is-hidden")) {
      avatar.pause();
      story?.pause();
    }

    // The rest of the animations load when the browser is idle.
    // "turn" (60 frames) is only needed if there is a scroll section or debug panel.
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

  /** Changes the animation, except when the avatar is turning in the scroll section. */
  function act(name) {
    if (!avatar || story?.active) return Promise.resolve();
    return avatar.play(name);
  }

  function showSubtitle(text) {
    subtitle.textContent = text;
    subtitle.classList.toggle("is-visible", Boolean(text));
  }

  /** Speaks with voice (with subtitles). If the voice fails, returns false. */
  async function speakAloud(text) {
    if (!voice.enabled) return false;
    act("talk");
    showSubtitle(text);
    try {
      await voice.speak(text);
      return true;
    } catch (error) {
      console.warn("[assistant] no voice available", error);
      return false;
    } finally {
      showSubtitle("");
    }
  }

  /** The assistant says a text: with voice if audio is on, otherwise in a bubble. */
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

  /** Microphone: one click starts recording, another click sends what you said. */
  async function toggleMic() {
    await ready;
    if (!voice.recording) {
      if (touring) {
        // Recording cuts off the tour (the microphone is free once she finishes going back).
        stopTour();
        return;
      }
      if (busy) return;
      try {
        voice.stop();
        bubbles.clear();
        await voice.startRecording();
        chatBar?.setRecording(true);
        act("think"); // listening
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

  /** Asks the server for the reply, or the local brain if there is no server or it can't be reached. */
  async function getReply(text) {
    const context = { pageElements: scanElements(), pageSections: scanSections() };
    if (apiBase !== null) {
      try {
        return await chat.send(text, context);
      } catch (error) {
        // Only network failures: errors returned by the server are shown as usual.
        if (!localReply || error.message !== "network") throw error;
      }
    } else if (!localReply) {
      throw Object.assign(new Error("no_server"), { friendly: "Aquí no tengo un servidor para responderte." });
    }
    const [reply] = await Promise.all([localReply(text, context), wait(LOCAL_THINK_MS)]);
    return { text: reply.text, emotion: reply.emotion || "neutral", actions: reply.actions || [] };
  }

  /** Turns the voice on or off and updates the 🔇/🔊 button in the bar. */
  function setAudio(on) {
    voice.setEnabled(on);
    chatBar?.setAudio(voice.enabled);
  }

  /** Sends a message to the AI: thinks, replies in a bubble and goes back to idle. */
  async function ask(text) {
    if (hidden) return null;
    if (busy || !text?.trim()) return;
    busy = true;
    chatBar?.setBusy(true);
    try {
      await ready;
      // "ocúltate", "vete un rato"…: handled here, without calling the AI.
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
        // Says her phrase and then performs the actions in order.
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

  /** Runs actions [{ name, args: { id } }] in a queue and then goes back to her place. */
  async function runActions(actions) {
    await ready;
    // A tour doesn't start if she was hidden while saying her opening phrase.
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
        updateLock(); // hides "–" again while she walks back home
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

  /** One tour step: goes to the section, points at it and describes it (voice or bubble). */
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

  /** Cuts off the tour: goes quiet, removes bubbles and highlights, and goes back home. */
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

  /** Tour without AI (zero tokens): uses the marked sections as they are. */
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

  /** Forgets the custom home and goes back to the corner. */
  async function resetHome() {
    try {
      localStorage.removeItem("aia-home");
    } catch {
      /* no localStorage */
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
      /* no localStorage: the state only lasts for this visit */
    }
  }

  /** Copies the head from the current canvas to the bubble; if it can't, the "✨" stays. */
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
      /* canvas not accessible: the icon stays */
    }
  }

  /** Hides the assistant (with a farewell). If she is already hidden, does nothing. */
  function hide() {
    if (hidden) return visibility;
    hidden = true;
    visibility = visibility.then(doHide);
    return visibility;
  }

  /** Shows her again at her last home. If she is already visible, does nothing. */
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
    // On a tour: finishes the current step and skips the rest.
    if (touring) queue.cancel();
    // If she is tapping buttons, she finishes, goes back home and then leaves.
    while (runningActions) await actionsDone;
    if (!hidden) return; // she was shown while waiting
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
    void root.offsetWidth; // applies the "is-leaving" state before removing it, so there is a transition
    root.classList.remove("is-leaving");
    story?.resume();
    act("wave");
    bubbles.show(BACK_TEXT);
    await wait(reducedMotion ? LEAVE_MS_REDUCED : LEAVE_MS);
    onHiddenChange?.(false);
  }

  /** Sets a new home (feet at x, y in the window) and takes her there. */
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
    /** true while replying, performing actions or giving a tour. */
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

/** Comic fonts from Google Fonts (only once per page). */
function loadComicFonts() {
  if (document.querySelector("link[data-aia-fonts]")) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.dataset.aiaFonts = "";
  link.href = "https://fonts.googleapis.com/css2?family=Bangers&family=Comic+Neue:wght@700&display=swap";
  document.head.append(link);
}
