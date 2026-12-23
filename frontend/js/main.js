import { config } from "./config.js";
import { createAssistant } from "./assistant/index.js";
import { matchLang } from "./assistant/i18n.js";
import { localReply } from "./demo/local-brain.js";
import { applyPageLanguage, pageText } from "./demo/page-strings.js";

const root = document.documentElement;
const THEME_KEY = "demo-theme";
const LANG_KEY = "aia-lang"; // the same key the assistant uses, so both always agree
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Starting language: ?lang=en|es → saved language → English.
const urlLang = matchLang(new URLSearchParams(location.search).get("lang"));
let lang = urlLang ?? matchLang(readStoredLang()) ?? "en";
if (urlLang) saveLang(urlLang);
const tp = (key, vars) => pageText(lang, key, vars);
// Before the assistant exists, so its section scan already reads this language.
applyPageLanguage(lang);

function readStoredLang() {
  try {
    return localStorage.getItem(LANG_KEY);
  } catch {
    return null;
  }
}

function saveLang(value) {
  try {
    localStorage.setItem(LANG_KEY, value);
  } catch {
    /* no localStorage: the language only lasts for this visit */
  }
}

/** The page follows Aiko: called on every switch (button, chat, AI or set_language). */
function onLanguageChange(next) {
  lang = next;
  applyPageLanguage(lang);
  refreshApiStatus();
  // If the URL says ?lang=, it is updated too, so a reload keeps the new language.
  // (Plain replace: URLSearchParams would turn ?offline into ?offline=.)
  const search = location.search.replace(/([?&]lang=)[^&]*/, `$1${lang}`);
  if (search !== location.search) history.replaceState(history.state, "", search + location.hash);
}

// Light/dark theme
function setTheme(theme) {
  root.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]').content = theme === "dark" ? "#13111f" : "#f6f4ff";
}
const savedTheme = localStorage.getItem(THEME_KEY);
if (savedTheme) setTheme(savedTheme);

document.querySelector("#btn-theme").addEventListener("click", () => {
  setTheme(root.dataset.theme === "dark" ? "light" : "dark");
  localStorage.setItem(THEME_KEY, root.dataset.theme);
});

// Surprise: simple emoji confetti
const surprise = document.querySelector("#surprise");
document.querySelector("#btn-surprise").addEventListener("click", () => {
  surprise.hidden = false;
  const pieces = ["🎉", "✨", "🎊", "⭐", "💫"];
  // With reduced motion no confetti falls: only the message appears.
  for (let i = 0; i < (reducedMotion ? 0 : 30); i++) {
    const piece = document.createElement("span");
    piece.className = "confetti";
    piece.textContent = pieces[i % pieces.length];
    piece.style.left = `${Math.random() * 100}vw`;
    piece.style.animationDelay = `${Math.random() * 0.4}s`;
    document.body.append(piece);
    piece.addEventListener("animationend", () => piece.remove());
  }
  clearTimeout(surprise._timer);
  surprise._timer = setTimeout(() => (surprise.hidden = true), 2000);
});

// Contact modal
const modal = document.querySelector("#contact-modal");
document.querySelector("#btn-contact").addEventListener("click", () => modal.showModal());

// Backend status. Without it the page works the same, with the local brain.
// The state is kept so the text can be redrawn in the other language.
const status = document.querySelector("#api-status");
let apiState = config.apiBase === null ? { mode: "offline" } : { mode: "checking" };

function refreshApiStatus() {
  const { mode, provider } = apiState;
  const texts = {
    checking: [tp("api.checking"), tp("api.title")],
    offline: [tp("api.offline"), tp("api.offlineTitle")],
    ok: [tp("api.ok", { provider }), tp("api.title")],
    down: [tp("api.down"), tp("api.downTitle", { url: config.apiBase })],
  };
  [status.textContent, status.title] = texts[mode];
  status.classList.toggle("is-ok", mode === "ok");
}
refreshApiStatus();

if (config.apiBase !== null) {
  fetch(`${config.apiBase}/health`)
    .then((res) => (res.ok ? res.json() : Promise.reject(new Error(res.status))))
    .then((data) => (apiState = { mode: "ok", provider: data.provider }))
    .catch(() => (apiState = { mode: "down" }))
    .finally(refreshApiStatus);
}

// Scroll section texts: they change with the turn's progress.
const captions = [...document.querySelectorAll("[data-story-caption]")];
const storyBar = document.querySelector("[data-story-bar]");
function updateStory(progress) {
  const index = Math.min(captions.length - 1, Math.floor(progress * captions.length));
  captions.forEach((caption, i) => caption.classList.toggle("is-active", i === index));
  storyBar.style.transform = `scaleX(${progress})`;
}
updateStory(0);

// Assistant
const debug = new URLSearchParams(location.search).has("debug");
const assistant = createAssistant({
  container: document.querySelector("#assistant"),
  manifestUrl: "avatar/manifest.json",
  apiBase: config.apiBase,
  localReply,
  lang,
  onLanguageChange,
  debug,
  scrollSection: document.querySelector("#scroll-story"),
  onScrollProgress: updateStory,
});
if (debug) window.assistant = assistant; // to experiment from the console with ?debug

// EN / ES button in the header. Aiko can tap it too (data-ai-id="language").
const otherLang = () => (assistant.lang === "en" ? "es" : "en");
document.querySelector("#btn-lang").addEventListener("click", () => {
  assistant.setLanguage(otherLang(), { announce: true });
});

// Landing demos: "Give me a tour", "Try it" buttons and suggested phrases.
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const doAction = (name, id) => assistant.runActions([{ name, args: { id } }]);

const demos = {
  tour: () => assistant.tour(),
  bubble: () => {
    assistant.setAudio(false); // with the voice on she would speak instead of showing the bubble
    return assistant.say(tp("demo.bubble"));
  },
  voice: () => {
    assistant.setAudio(true);
    return assistant.say(tp("demo.voice"), { emotion: "happy" });
  },
  language: () => assistant.setLanguage(otherLang(), { announce: true }),
  click: () => doAction("click_element", "theme"),
  point: () => doAction("point_at", "surprise"),
  scroll: () => doAction("scroll_to", "skills"),
  spin: () => doAction("scroll_to", "story"),
  hide: async () => {
    await assistant.hide();
    await wait(2000);
    await assistant.show();
  },
};

const demoButtons = [...document.querySelectorAll("[data-demo], [data-ask]")];
let demoRunning = false;

/** Runs one demo at a time: clicks while Aiko is busy are ignored. */
async function runDemo(demo) {
  if (demoRunning || assistant.busy) return;
  demoRunning = true;
  // aria-disabled (and not disabled) so the button doesn't lose keyboard focus.
  demoButtons.forEach((button) => button.setAttribute("aria-disabled", "true"));
  try {
    await assistant.ready;
    if (assistant.hidden) await assistant.show();
    await demo();
  } catch (error) {
    console.error("[demo]", error);
  } finally {
    demoRunning = false;
    demoButtons.forEach((button) => button.removeAttribute("aria-disabled"));
  }
}

for (const button of demoButtons) {
  // data-ask is read on each click: it changes with the language.
  button.addEventListener("click", () => {
    const { demo, ask } = button.dataset;
    runDemo(ask ? () => assistant.ask(ask) : demos[demo]);
  });
}
