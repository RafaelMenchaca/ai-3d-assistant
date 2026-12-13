import { config } from "./config.js";
import { createAssistant } from "./assistant/index.js";

const root = document.documentElement;
const THEME_KEY = "demo-theme";

// Tema claro/oscuro
const savedTheme = localStorage.getItem(THEME_KEY);
if (savedTheme) root.dataset.theme = savedTheme;

document.querySelector("#btn-theme").addEventListener("click", () => {
  root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
  localStorage.setItem(THEME_KEY, root.dataset.theme);
});

// Sorpresa: confeti simple con emojis
const surprise = document.querySelector("#surprise");
document.querySelector("#btn-surprise").addEventListener("click", () => {
  surprise.hidden = false;
  const pieces = ["🎉", "✨", "🎊", "⭐", "💫"];
  for (let i = 0; i < 30; i++) {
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

// Estado del backend
const status = document.querySelector("#api-status");
fetch(`${config.apiBase}/health`)
  .then((res) => (res.ok ? res.json() : Promise.reject(new Error(res.status))))
  .then((data) => {
    status.textContent = `API: conectada (${data.provider})`;
    status.classList.add("is-ok");
  })
  .catch((err) => {
    console.error(`[demo] No se pudo conectar a ${config.apiBase}/health`, err);
    status.textContent = "API: sin conexión";
    status.title = `No responde ${config.apiBase}/health. ¿Está corriendo el backend? Revisa la consola (F12).`;
    status.classList.add("is-error");
  });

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
  debug,
  scrollSection: document.querySelector("#scroll-story"),
  onScrollProgress: updateStory,
});
if (debug) window.assistant = assistant; // para probar desde la consola con ?debug
