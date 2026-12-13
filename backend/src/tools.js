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

/** Frase por defecto si el modelo pidió una acción sin escribir texto. */
export function fallbackText(actions) {
  const first = actions[0]?.name;
  if (first === "click_element") return "¡Claro, lo hago!";
  if (first === "point_at") return "¡Mira, es aquí!";
  if (first === "scroll_to") return "¡Vamos para allá!";
  return "Mmm… no sé qué decir.";
}

/** Normaliza acciones: solo nombres conocidos e ids que existen en la página. */
export function normalizeActions(calls, elements) {
  const ids = new Set(elements.map((e) => e.id));
  const actions = [];
  let emotion = null;
  for (const call of calls) {
    if (call.name === "set_emotion") {
      if (EMOTIONS.includes(call.args?.emotion)) emotion = call.args.emotion;
      continue;
    }
    if (ACTION_NAMES.includes(call.name) && ids.has(call.args?.id)) {
      actions.push({ name: call.name, args: { id: call.args.id } });
    }
  }
  return { actions: actions.slice(0, 4), emotion };
}
