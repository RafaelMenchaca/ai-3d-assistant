import { config } from "./config.js";
import { createAssistant } from "./assistant/index.js";
import { localReply } from "./demo/local-brain.js";

const root = document.documentElement;
const THEME_KEY = "demo-theme";
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Tema claro/oscuro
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

// Sorpresa: confeti simple con emojis
const surprise = document.querySelector("#surprise");
document.querySelector("#btn-surprise").addEventListener("click", () => {
  surprise.hidden = false;
  const pieces = ["🎉", "✨", "🎊", "⭐", "💫"];
  // Con movimiento reducido no cae confeti: solo aparece el mensaje.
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

// Modal de contacto
const modal = document.querySelector("#contact-modal");
document.querySelector("#btn-contact").addEventListener("click", () => modal.showModal());

// Estado del backend. Sin él la página funciona igual, con el cerebro local.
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

// Textos de la sección de scroll: cambian según el progreso del giro.
const captions = [...document.querySelectorAll("[data-story-caption]")];
const storyBar = document.querySelector("[data-story-bar]");
function updateStory(progress) {
  const index = Math.min(captions.length - 1, Math.floor(progress * captions.length));
  captions.forEach((caption, i) => caption.classList.toggle("is-active", i === index));
  storyBar.style.transform = `scaleX(${progress})`;
}
updateStory(0);

// Asistente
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
if (debug) window.assistant = assistant; // para probar desde la consola con ?debug

// Demos de la landing: "Dame un tour", botones "Pruébalo" y frases sugeridas.
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const doAction = (name, id) => assistant.runActions([{ name, args: { id } }]);

const demos = {
  tour: () => assistant.tour(),
  bubble: () => {
    assistant.setAudio(false); // con la voz encendida hablaría en vez de mostrar el globo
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

/** Corre una demo a la vez: los clicks mientras Aiko está ocupada se ignoran. */
async function runDemo(demo) {
  if (demoRunning || assistant.busy) return;
  demoRunning = true;
  // aria-disabled (y no disabled) para que el botón no pierda el foco del teclado.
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
