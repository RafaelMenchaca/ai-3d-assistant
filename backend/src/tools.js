// Actions the AI can ask for. The server does NOT run them: it returns them to the browser.
import { LANGUAGES, msg, pickLang } from "./i18n.js";

export const EMOTIONS = ["neutral", "happy", "thinking", "surprised"];
export const ACTION_NAMES = ["click_element", "point_at", "scroll_to"];

const idParam = (description) => ({
  type: "object",
  additionalProperties: false,
  properties: { id: { type: "string", description } },
  required: ["id"],
});

/** Tool definitions in function calling format (OpenAI Responses API). */
export const tools = [
  {
    type: "function",
    name: "click_element",
    description: "Walk to an element on the page, point at it and click it (buttons, links).",
    parameters: idParam("data-ai-id of the element, taken from the list of page elements."),
    strict: true,
  },
  {
    type: "function",
    name: "point_at",
    description: "Point at and highlight an element on the page without clicking it.",
    parameters: idParam("data-ai-id of the element."),
    strict: true,
  },
  {
    type: "function",
    name: "scroll_to",
    description: "Smoothly scroll to a section of the page.",
    parameters: idParam("data-ai-id of the section."),
    strict: true,
  },
  {
    type: "function",
    name: "tour_page",
    description:
      "Give a tour of the page: the assistant goes to each section, points at it and describes it. " +
      "Use it when they ask you to explain the page, what's here, or for a tour or walkthrough. " +
      "Use only ids from the list of sections, in order from top to bottom (1 to 8 steps). " +
      "Each text is a short sentence (about 20 words at most) in the current language, based on that section's description, without making things up.",
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: {
        steps: {
          type: "array",
          description: "Tour steps, from top to bottom (1 to 8).",
          items: {
            type: "object",
            additionalProperties: false,
            properties: {
              id: { type: "string", description: "id of the section, taken from the list of sections." },
              text: { type: "string", description: "Short sentence she says in that section." },
            },
            required: ["id", "text"],
          },
        },
      },
      required: ["steps"],
    },
    strict: true,
  },
  {
    type: "function",
    name: "set_emotion",
    description: "Change the assistant's reaction.",
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: { emotion: { type: "string", enum: EMOTIONS } },
      required: ["emotion"],
    },
    strict: true,
  },
  {
    type: "function",
    name: "set_language",
    description:
      "Switch the language of the assistant and the page. Use it only when the user asks to speak English or Spanish.",
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: { lang: { type: "string", enum: LANGUAGES } },
      required: ["lang"],
    },
    strict: true,
  },
];

/** Cleans the list of elements sent by the browser. */
export function sanitizeElements(pageElements) {
  if (!Array.isArray(pageElements)) return [];
  return pageElements
    .filter((e) => e && typeof e.id === "string" && e.id.length <= 60)
    .slice(0, 40)
    .map((e) => ({
      id: e.id,
      label: String(e.label || e.id).slice(0, 80),
      tag: String(e.tag || "").slice(0, 20).toLowerCase(),
      visible: Boolean(e.visible),
    }));
}

/** Text for the system prompt with the available elements. */
export function describeElements(elements) {
  if (!elements.length) return "There are no interactive elements on this page.";
  return elements
    .map((e) => `- id "${e.id}": ${e.label} (${e.tag}${e.visible ? "" : ", off screen"})`)
    .join("\n");
}

const MAX_SECTIONS = 10;
const MAX_TOUR_STEPS = 8;

/** Cleans the list of sections sent by the browser. */
export function sanitizeSections(pageSections) {
  if (!Array.isArray(pageSections)) return [];
  return pageSections
    .filter((s) => s && typeof s.id === "string" && s.id.length > 0 && s.id.length <= 60)
    .slice(0, MAX_SECTIONS)
    .map((s) => {
      const top = Math.round(Number(s.top));
      return {
        id: s.id,
        title: String(s.title || s.id).slice(0, 60),
        description: s.description ? String(s.description).slice(0, 160) : null,
        top: Number.isFinite(top) ? Math.min(100, Math.max(0, top)) : 0,
        visible: Boolean(s.visible),
      };
    });
}

/** Text for the system prompt: one line per section. */
export function describeSections(sections) {
  if (!sections.length) return "This page has no marked sections.";
  return sections
    .map((s) => `- id "${s.id}" (${s.top}%): ${s.title}${s.description ? ` — ${s.description}` : ""}`)
    .join("\n");
}

const FALLBACK_KEYS = {
  tour_section: "fallbackTour",
  click_element: "fallbackClick",
  point_at: "fallbackPoint",
  scroll_to: "fallbackScroll",
};

/**
 * Default phrase if the model asked for an action without writing any text.
 * `alreadyInLang`: the model asked to switch to the language she already speaks.
 */
export function fallbackText(actions, lang, alreadyInLang = false) {
  if (alreadyInLang && !actions.length) return msg(lang, "languageAlready");
  // After a switch she already speaks the NEW language.
  const switched = actions.find((a) => a.name === "set_language");
  const speaking = switched ? switched.args.lang : lang;
  // set_language goes first in the list, so look at the first action that isn't it.
  const first = actions.find((a) => a.name !== "set_language");
  if (first) return msg(speaking, FALLBACK_KEYS[first.name] || "fallbackNone");
  return msg(speaking, switched ? "languageChanged" : "fallbackNone");
}

/** Valid tour_page steps as tour_section actions (only ids of sections that exist). */
function tourActions(call, sections, lang) {
  const byId = new Map(sections.map((s) => [s.id, s]));
  const steps = Array.isArray(call.args?.steps) ? call.args.steps : [];
  return steps
    .filter((step) => step && byId.has(step.id))
    .slice(0, MAX_TOUR_STEPS)
    .map((step) => {
      const section = byId.get(step.id);
      const text = typeof step.text === "string" ? step.text.trim().slice(0, 160) : "";
      return {
        name: "tour_section",
        args: { id: step.id, text: text || section.description || msg(lang, "sectionFallback", { title: section.title }) },
      };
    });
}

/**
 * Normalizes actions: only known names and ids that exist on the page.
 * A valid set_language always goes first (also before a tour) and doesn't count towards the limit of 4.
 * A switch to the language she already speaks is dropped and reported as `alreadyInLang`.
 */
export function normalizeActions(calls, elements, sections = [], lang = "en") {
  const ids = new Set(elements.map((e) => e.id));
  const actions = [];
  let emotion = null;
  let language = null;
  let alreadyInLang = false;
  for (const call of calls) {
    if (call.name === "set_emotion" && EMOTIONS.includes(call.args?.emotion)) emotion = call.args.emotion;
    if (call.name === "set_language" && LANGUAGES.includes(call.args?.lang)) language = call.args.lang;
  }
  if (language && language === pickLang(lang)) {
    language = null;
    alreadyInLang = true;
  }
  const head = language ? [{ name: "set_language", args: { lang: language } }] : [];
  // Tour steps are written in the language she will be speaking.
  const tourLang = pickLang(language || lang);
  // A valid tour takes priority over the other actions.
  const tourCall = calls.find((call) => call.name === "tour_page");
  if (tourCall) {
    const tour = tourActions(tourCall, sections, tourLang);
    if (tour.length) return { actions: [...head, ...tour], emotion, alreadyInLang };
  }
  for (const call of calls) {
    if (ACTION_NAMES.includes(call.name) && ids.has(call.args?.id)) {
      actions.push({ name: call.name, args: { id: call.args.id } });
    }
  }
  return { actions: [...head, ...actions.slice(0, 4)], emotion, alreadyInLang };
}
