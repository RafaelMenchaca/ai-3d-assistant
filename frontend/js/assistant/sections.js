// Sections the assistant can explain on a tour.
// This is not scraping: it only reads this page's own DOM and builds a short list.
import { ASSISTANT_SELECTOR, isUsable, isInViewport } from "./actions.js";
import { STRINGS, DEFAULT_LANG, t } from "./i18n.js";

const MAX_SECTIONS = 10;
const MAX_DESCRIPTION = 160;
const MAX_TITLE = 60;

const clip = (text, max) => {
  const clean = String(text ?? "").replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
};

/** data-aiko-title, otherwise the first h1–h3, otherwise aria-label, otherwise the id. */
function sectionTitle(el) {
  const heading = el.querySelector("h1, h2, h3");
  return (
    clip(el.dataset.aikoTitle, MAX_TITLE) ||
    clip(heading?.textContent, MAX_TITLE) ||
    clip(el.getAttribute("aria-label"), MAX_TITLE) ||
    clip(el.id, MAX_TITLE)
  );
}

/** Stable id: data-ai-id, otherwise its id, otherwise a generated one (aiko-1, aiko-2…). Saved in data-aiko-id. */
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
 * Sections in document order: every [data-aiko] and, as a fallback, the <section>s without data-aiko.
 * @returns {Array<{ id: string, title: string, description: string | null, top: number, visible: boolean }>}
 */
export function scanSections(root = document) {
  const chosen = [];
  for (const el of root.querySelectorAll("[data-aiko], section:not([data-aiko])")) {
    if (el.closest("[data-aiko-skip]") || el.closest(ASSISTANT_SELECTOR) || !isUsable(el)) continue;
    // Top level only: whatever is inside an already chosen section doesn't count.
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

/** What she says in each section when there is no AI: the description or sectionFallback ("Here's {title}."). */
export function sectionText(section, lang = DEFAULT_LANG, strings = STRINGS) {
  return section.description || t(strings, lang, "sectionFallback", { title: section.title });
}
