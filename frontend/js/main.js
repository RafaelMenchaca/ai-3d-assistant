import { config } from "./config.js";
import { createAssistant } from "./assistant/index.js";
import { localReply } from "./demo/local-brain.js";

const root = document.documentElement;
const THEME_KEY = "demo-theme";
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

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
const status = document.querySelector("#api-status");
if (config.apiBase === null) {
  status.textContent = "Modo demo (sin servidor)";
  status.title = "Aiko responde con frases programadas, sin IA real.";
} else {
  fetch(`${config.apiBase}/health`)
    .then((res) => (res.ok ? res.json() : Promise.reject(new Error(res.status))))
    .then((data) => {
      status.textContent = `API: conectada (${data.provider})`;
      status.classList.add("is-ok");
    })
    .catch(() => {
      status.textContent = "Modo demo (servidor apagado)";
      status.title = `No responde ${config.apiBase}/health: Aiko usa frases programadas, sin IA real.`;
    });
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
  debug,
  scrollSection: document.querySelector("#scroll-story"),
  onScrollProgress: updateStory,
});
if (debug) window.assistant = assistant; // to experiment from the console with ?debug

// Landing demos: "Dame un tour", "Pruébalo" buttons and suggested phrases.
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const doAction = (name, id) => assistant.runActions([{ name, args: { id } }]);

const demos = {
  tour: () => assistant.tour(),
  bubble: () => {
    assistant.setAudio(false); // with the voice on she would speak instead of showing the bubble
    return assistant.say("¡Así platico! Mis globos parecen de cómic y se escriben letra por letra.");
  },
  voice: () => {
    assistant.setAudio(true);
    return assistant.say("¡Ahora me escuchas! Y aquí abajo salen mis subtítulos.", { emotion: "happy" });
  },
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
  const { demo, ask } = button.dataset;
  button.addEventListener("click", () => runDemo(ask ? () => assistant.ask(ask) : demos[demo]));
}
