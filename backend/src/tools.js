// Acciones que la IA puede pedir. El servidor NO las ejecuta: las devuelve al navegador.

export const EMOTIONS = ["neutral", "happy", "thinking", "surprised"];
export const ACTION_NAMES = ["click_element", "point_at", "scroll_to"];

const idParam = (description) => ({
  type: "object",
  additionalProperties: false,
  properties: { id: { type: "string", description } },
  required: ["id"],
});

/** Definición de herramientas en formato function calling (Responses API de OpenAI). */
export const tools = [
  {
    type: "function",
    name: "click_element",
    description: "Ve hasta un elemento de la página, señálalo y haz click en él (botones, enlaces).",
    parameters: idParam("data-ai-id del elemento, tomado de la lista de elementos de la página."),
    strict: true,
  },
  {
    type: "function",
    name: "point_at",
    description: "Señala y resalta un elemento de la página sin hacer click.",
    parameters: idParam("data-ai-id del elemento."),
    strict: true,
  },
  {
    type: "function",
    name: "scroll_to",
    description: "Haz scroll suave hasta una sección de la página.",
    parameters: idParam("data-ai-id de la sección."),
    strict: true,
  },
  {
    type: "function",
    name: "tour_page",
    description:
      "Da un recorrido por la página: la asistente va a cada sección, la señala y la describe. " +
      "Úsala cuando pidan explicar la página, qué hay aquí, un tour o un recorrido. " +
      "Usa solo ids de la lista de secciones, en orden de arriba a abajo (de 1 a 8 pasos). " +
      "Cada text es una frase corta (máximo unas 20 palabras) basada en la descripción de esa sección, sin inventar.",
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: {
        steps: {
          type: "array",
          description: "Pasos del recorrido, de arriba a abajo (1 a 8).",
          items: {
            type: "object",
            additionalProperties: false,
            properties: {
              id: { type: "string", description: "id de la sección, tomado de la lista de secciones." },
              text: { type: "string", description: "Frase corta que dice en esa sección." },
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
    description: "Cambia la reacción de la asistente.",
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: { emotion: { type: "string", enum: EMOTIONS } },
      required: ["emotion"],
    },
    strict: true,
  },
];

/** Limpia la lista de elementos que manda el navegador. */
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

/** Texto para el system prompt con los elementos disponibles. */
export function describeElements(elements) {
  if (!elements.length) return "No hay elementos interactivos en esta página.";
  return elements
    .map((e) => `- id "${e.id}": ${e.label} (${e.tag}${e.visible ? "" : ", fuera de pantalla"})`)
    .join("\n");
}

const MAX_SECTIONS = 10;
const MAX_TOUR_STEPS = 8;

/** Limpia la lista de secciones que manda el navegador. */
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

/** Texto para el system prompt: una línea por sección. */
export function describeSections(sections) {
  if (!sections.length) return "Esta página no tiene secciones marcadas.";
  return sections
    .map((s) => `- id "${s.id}" (${s.top}%): ${s.title}${s.description ? ` — ${s.description}` : ""}`)
    .join("\n");
}

/** Frase por defecto si el modelo pidió una acción sin escribir texto. */
export function fallbackText(actions) {
  const first = actions[0]?.name;
  if (first === "tour_section") return "¡Te doy un recorrido!";
  if (first === "click_element") return "¡Claro, lo hago!";
  if (first === "point_at") return "¡Mira, es aquí!";
  if (first === "scroll_to") return "¡Vamos para allá!";
  return "Mmm… no sé qué decir.";
}

/** Pasos válidos de tour_page como acciones tour_section (solo ids de secciones que existen). */
function tourActions(call, sections) {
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
        args: { id: step.id, text: text || section.description || `Aquí está ${section.title}.` },
      };
    });
}

/** Normaliza acciones: solo nombres conocidos e ids que existen en la página. */
export function normalizeActions(calls, elements, sections = []) {
  const ids = new Set(elements.map((e) => e.id));
  const actions = [];
  let emotion = null;
  for (const call of calls) {
    if (call.name === "set_emotion" && EMOTIONS.includes(call.args?.emotion)) emotion = call.args.emotion;
  }
  // Un recorrido válido manda sobre las demás acciones.
  const tourCall = calls.find((call) => call.name === "tour_page");
  if (tourCall) {
    const tour = tourActions(tourCall, sections);
    if (tour.length) return { actions: tour, emotion };
  }
  for (const call of calls) {
    if (call.name === "set_emotion" || call.name === "tour_page") continue;
    if (ACTION_NAMES.includes(call.name) && ids.has(call.args?.id)) {
      actions.push({ name: call.name, args: { id: call.args.id } });
    }
  }
  return { actions: actions.slice(0, 4), emotion };
}
