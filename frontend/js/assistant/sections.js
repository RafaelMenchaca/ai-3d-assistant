// Secciones que la asistente puede explicar en un recorrido.
// No es scraping: solo lee el DOM de esta misma página y arma una lista corta.
import { ASSISTANT_SELECTOR, isUsable, isInViewport } from "./actions.js";

const MAX_SECTIONS = 10;
const MAX_DESCRIPTION = 160;
const MAX_TITLE = 60;

const clip = (text, max) => {
  const clean = String(text ?? "").replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
};

/** data-aiko-title, si no el primer h1–h3, si no aria-label, si no el id. */
function sectionTitle(el) {
  const heading = el.querySelector("h1, h2, h3");
  return (
    clip(el.dataset.aikoTitle, MAX_TITLE) ||
    clip(heading?.textContent, MAX_TITLE) ||
    clip(el.getAttribute("aria-label"), MAX_TITLE) ||
    clip(el.id, MAX_TITLE)
  );
}

/** Id estable: data-ai-id, si no su id, si no uno generado (aiko-1, aiko-2…). Se guarda en data-aiko-id. */
function sectionId(el) {
  let id = el.dataset.aiId || el.id || el.dataset.aikoId;
  if (!id) {
    let n = 1;
    while (document.querySelector(`[data-aiko-id="aiko-${n}"]`) || document.getElementById(`aiko-${n}`)) n++;
    id = `aiko-${n}`;
  }
  el.dataset.aikoId = id;
  return id;
}

/**
 * Secciones en orden del documento: todo [data-aiko] y, de respaldo, los <section> sin data-aiko.
 * @returns {Array<{ id: string, title: string, description: string | null, top: number, visible: boolean }>}
 */
export function scanSections(root = document) {
  const chosen = [];
  for (const el of root.querySelectorAll("[data-aiko], section:not([data-aiko])")) {
    if (el.closest("[data-aiko-skip]") || el.closest(ASSISTANT_SELECTOR) || !isUsable(el)) continue;
    // Solo el nivel de arriba: lo que está dentro de una sección ya elegida no cuenta.
    if (chosen.some((c) => c.el.contains(el))) continue;
    const description = clip(el.dataset.aiko, MAX_DESCRIPTION) || null;
    const title = sectionTitle(el);
    if (!title && !description) continue;
    chosen.push({ el, title, description });
    if (chosen.length >= MAX_SECTIONS) break;
  }

  const docHeight = Math.max(1, document.documentElement.scrollHeight);
  return chosen.map(({ el, title, description }) => {
    const top = el.getBoundingClientRect().top + window.scrollY;
    return {
      id: sectionId(el),
      title,
      description,
      top: Math.min(100, Math.max(0, Math.round((top / docHeight) * 100))),
      visible: isInViewport(el),
    };
  });
}

/** Lo que dice en cada sección cuando no hay IA: la descripción o "Aquí está {título}.". */
export function sectionText(section) {
  return section.description || `Aquí está ${section.title}.`;
}
