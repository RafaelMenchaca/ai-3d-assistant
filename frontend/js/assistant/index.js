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
import { mergeStrings, t, matchLang, resolveLang } from "./i18n.js";

const FIRST_ANIMATIONS = ["idle", "wave"];
const LEAVE_MS = 400; // farewell: fades out and shrinks toward her feet
const LEAVE_MS_REDUCED = 150;
const LANG_KEY = "aia-lang";
const TOUR_MAX_STEPS = 8;
const TOUR_PAUSE_MS = 400; // pause after describing each section
const LOCAL_THINK_MS = 600; // minimum "thinking" time when the local brain replies

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// Lowercase and without accents, same as backend/src/providers/mock.js.
const normalize = (t) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
// Same, plus punctuation removed and spaces collapsed, for the quick commands.
const clean = (text) => normalize(text).replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();

const HIDE_COMMAND = /\b(ocultate|escondete|vete un rato|desaparece|minimizate)\b/;
// English only counts at the start of a short message: "hide" yes, "how do you hide a button?" no.
const HIDE_COMMAND_EN = /^(?:aiko )?(?:please |can you |could you )?(?:hide|go away|disappear|minimi[sz]e)\b/;
const isHideCommand = (text) =>
  HIDE_COMMAND.test(normalize(text)) || (HIDE_COMMAND_EN.test(clean(text)) && clean(text).split(" ").length <= 6);

// "speak Spanish", "switch to English", "háblame en inglés", "en inglés porfa", "español"…
// The language must close the message, so "how do you say hello in Spanish?" doesn't count.
const LANG_WORDS = { english: "en", ingles: "en", spanish: "es", espanol: "es", castellano: "es" };
const LANG_NAME = "(english|ingles|spanish|espanol|castellano)";
const POLITE = "(?: please| pls| porfa| por favor| now| ya| again| otra vez)*";
const LANG_ONLY = new RegExp(`^(?:in |en )?${LANG_NAME}${POLITE}$`);
const LANG_VERB = new RegExp(
  "^(?:(?:aiko|please|can you|could you|would you|puedes|podrias|por favor) )*" +
    "(?:speak|talk|switch|change|use|reply|answer|respond|habla|hablame|hablemos|cambia|cambiate|cambiale|usa|responde|respondeme|contesta|contestame|pasate|pon)" +
    `(?: [a-z]+){0,5}? ${LANG_NAME}${POLITE}$`
);
/** "en"/"es" if the message asks to switch language, otherwise null. */
function languageCommand(text) {
  const message = clean(text);
  const match = message.match(LANG_ONLY) || message.match(LANG_VERB);
  return match ? LANG_WORDS[match[1]] : null;
}

/** Separates set_language (it has no element, so it skips the queue) from the other actions. */
function splitLanguage(actions = []) {
  let language = null;
  const rest = [];
  for (const action of actions) {
    if (action?.name !== "set_language") rest.push(action);
    else language = matchLang(action.args?.lang) ?? language; // invalid langs are ignored
  }
  return { language, rest };
}

// A short phrase in exclamation marks comes out in a shout bubble.
const SHOUT = { es: /^¡[^.?]{1,70}!$/, en: /^[^.?¡]{1,70}!$/ };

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
 * @param {string} [options.greeting]     greeting text; if given, it wins over the dictionary in every language
 * @param {"en"|"es"} [options.lang]       starting language. Default: localStorage "aia-lang", otherwise "en".
 * @param {{ en?: object, es?: object }} [options.strings]  overrides texts from i18n.js, per language
 *   (for example { es: { greeting: "¡Bienvenido!" } }), without touching the library.
 * @param {(lang: "en"|"es") => void} [options.onLanguageChange]  called after the language changes
 *   (the page can use it to translate its own content)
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
    greeting,
    lang: langOption,
    strings: stringOverrides,
    onLanguageChange,
    scrollSection = null,
    onScrollProgress,
    onScrollActive,
  } = options;
  if (!container) throw new Error("createAssistant: options.container is missing");

  const strings = mergeStrings(stringOverrides);
  let lang = resolveLang(langOption ?? readStoredLang());
  /** Text in the current language. */
  const tr = (key, vars) => t(strings, lang, key, vars);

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
  const chat = createChat({ apiBase, t: tr });
  const voice = createVoice({ apiBase, lang, t: tr, avatar: { setRate: (rate) => avatar?.setRate(rate) } });
  if (localStorage.getItem("aia-audio") === null && audioDefault) voice.setEnabled(true);
  const chatBar = withChat
    ? createChatBar({
        onSubmit: (text) => ask(text),
        onMic: apiBase === null ? undefined : () => toggleMic(), // without a server there is no /stt
        onToggleAudio: (on) => voice.setEnabled(on),
        audioOn: voice.enabled,
        t: tr,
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
          ? '<button class="aia-hide" type="button">–</button>'
          : ""
      }
    </div>
    <div class="aia-loading" role="status"></div>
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

  /** Puts the assistant's own labels in the current language (the chat bar has its own updateText). */
  function updateTexts() {
    for (const button of [hideButton, ownLauncher && launcher]) {
      if (!button) continue;
      const label = tr(button === hideButton ? "hideButton" : "showButton");
      button.setAttribute("aria-label", label);
      button.title = label;
    }
    el(".aia-grab")?.setAttribute("aria-label", tr("dragLabel"));
    const loading = el(".aia-loading");
    if (loading) loading.textContent = tr("failed" in loading.dataset ? "loadError" : "loading");
  }
  updateTexts();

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
        label: tr("dragLabel"),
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
    const greetText = greeting ?? tr("greeting");
    if (greet && greetText && !hidden) setTimeout(() => !busy && !hidden && bubbles.show(greetText), 500);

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
    if (loading) {
      loading.dataset.failed = "";
      loading.textContent = tr("loadError");
    }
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
      const shout = emotion === "surprised" || (SHOUT[lang].test(text.trim()) && text.length < 70);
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
        await say(error.friendly || tr("micFailed"), { emotion: "thinking" });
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
      await say(tr("heardNothing"), { emotion: "thinking" });
      return;
    }
    showSubtitle(`🎤 ${text}`);
    setTimeout(() => subtitle.textContent === `🎤 ${text}` && showSubtitle(""), 2500);
    await ask(text);
  }

  /** Asks the server for the reply, or the local brain if there is no server or it can't be reached. */
  async function getReply(text) {
    const context = { pageElements: scanElements(), pageSections: scanSections(), lang };
    if (apiBase !== null) {
      try {
        return await chat.send(text, context);
      } catch (error) {
        // Only network failures: errors returned by the server are shown as usual.
        if (!localReply || error.message !== "network") throw error;
      }
    } else if (!localReply) {
      throw Object.assign(new Error("no_server"), { friendly: tr("noServer") });
    }
    const [reply] = await Promise.all([localReply(text, context), wait(LOCAL_THINK_MS)]);
    return { text: reply.text, emotion: reply.emotion || "neutral", actions: reply.actions || [] };
  }

  /** Turns the voice on or off and updates the 🔇/🔊 button in the bar. */
  function setAudio(on) {
    voice.setEnabled(on);
    chatBar?.setAudio(voice.enabled);
  }

  function readStoredLang() {
    try {
      return localStorage.getItem(LANG_KEY);
    } catch {
      return null;
    }
  }

  /**
   * Switches language live: chat bar, buttons, voice and what is sent to the server.
   * If she is busy (tour, actions), only the texts change; `announce` only speaks when she is free.
   */
  function setLanguage(value, { announce = false } = {}) {
    const next = matchLang(value);
    if (!next || next === lang) return Promise.resolve(false);
    lang = next;
    try {
      localStorage.setItem(LANG_KEY, lang);
    } catch {
      /* no localStorage: the language only lasts for this visit */
    }
    voice.setLanguage(lang);
    chatBar?.updateText();
    updateTexts();
    onLanguageChange?.(lang);
    if (announce && !busy && !runningActions && !hidden) return say(tr("languageChanged")).then(() => true);
    return Promise.resolve(true);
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
      if (hideable && isHideCommand(text)) {
        const hideReply = tr("hideReply");
        voice.stop();
        bubbles.clear();
        act("talk");
        await bubbles.show(hideReply).done;
        await wait(700);
        act("idle");
        await hide();
        return { text: hideReply, emotion: "happy", actions: [] };
      }
      // "speak Spanish", "háblame en inglés"…: also handled here, and it works without a server.
      const askedLang = languageCommand(text);
      if (askedLang) {
        const already = askedLang === lang;
        if (!already) setLanguage(askedLang);
        const langReply = tr(already ? "languageAlready" : "languageChanged");
        voice.stop();
        bubbles.clear();
        await say(langReply, { emotion: "happy" });
        return { text: langReply, emotion: "happy", actions: [] };
      }
      bubbles.clear();
      const thought = bubbles.thinking();
      act("think");
      let reply;
      try {
        reply = await getReply(text.trim());
      } catch (error) {
        thought.close();
        await say(error.friendly || tr("genericError"), { emotion: "thinking" });
        return null;
      }
      thought.close();
      // set_language goes first, so the reply is already spoken in the new language.
      const { language, rest } = splitLanguage(reply.actions);
      if (language) setLanguage(language);
      if (rest.length) {
        // Says her phrase and then performs the actions in order.
        const spoke = await speakAloud(reply.text);
        if (!spoke) {
          act("talk");
          await bubbles.show(reply.text, { variant: "normal" }).done;
        }
        await runActions(rest);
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
  async function runActions(allActions) {
    await ready;
    const { language, rest: actions } = splitLanguage(allActions);
    if (language) setLanguage(language);
    if (!actions.length) return [];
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
  async function tour({ intro = tr("tourIntro") } = {}) {
    if (hidden || busy) return null;
    busy = true;
    chatBar?.setBusy(true);
    try {
      await ready;
      if (hidden) return null;
      const sections = scanSections();
      if (!sections.length) {
        await say(tr("noSections"), { emotion: "thinking" });
        return null;
      }
      const actions = sections
        .slice(0, TOUR_MAX_STEPS)
        .map((s) => ({ name: "tour_section", args: { id: s.id, text: sectionText(s, lang, strings) } }));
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
    bubbles.show(tr("backText"));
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
    get lang() {
      return lang;
    },
    setLanguage,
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
