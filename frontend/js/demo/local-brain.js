// "Cerebro local" de la landing: responde sin servidor ni IA, con palabras clave.
// Es la versión de navegador de backend/src/providers/mock.js, adaptada a esta página.
// createAssistant lo usa (opción localReply) si no hay apiBase o si el servidor no responde.

const MAX_TOUR_STEPS = 8;

// Minúsculas y sin acentos, igual que en mock.js.
const normalize = (t) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const tokenize = (t) => normalize(t).split(/[^a-z0-9]+/).filter(Boolean);

// Palabras de las etiquetas que no sirven para distinguir un elemento de otro.
const GENERIC = new Set([
  "boton", "seccion", "ventana", "enlace", "pagina", "como", "cambiar", "mostrar", "cerrar", "hacer", "sabe",
]);
// Otras formas de pedir lo mismo (por data-ai-id).
const ALIASES = {
  theme: ["oscuro", "claro", "modo"],
  surprise: ["confeti"],
  story: ["giro", "girar"],
  features: ["funciones"],
  playground: ["prueba", "frases"],
  how: ["funciona"],
  about: ["autor"],
};

const TOUR =
  /que hay (aqui|en (la|esta) pagina)|\b(explica|ensena|muestra)(me)? (la|esta) pagina|recorrido|\btour\b|de que (trata|va) (la|esta) pagina/;
const CLICK = /\b(haz|dale|click|clic|cambia|pon|abre|muestra|toca|presiona|pulsa|activa)/;
const POINT = /\b(senala|apunta|donde|ensena)/;
const SCROLL = /\b(lleva|ve a|vamos|baja|sube|ir a|muestra|ensena|abre)/;

// Respuestas fijas: gana la primera que coincida.
const ANSWERS = [
  {
    match: /quien te (hizo|creo|programo|desarrollo)|tu (autor|creador)/,
    text: "Me hizo el autor de esta página, con HTML, CSS y JavaScript puro. Mi código está en el link de abajo.",
    emotion: "happy",
  },
  {
    match: /de que estas? hecha|eres (en )?3d|con que (te hicieron|estas hecha)/,
    text: "Estoy hecha de dibujos 2D en un canvas. Con sombra, inclinación y un giro de 360 grados parezco 3D.",
    emotion: "happy",
  },
  {
    match: /como funcionas?|como te hicieron/,
    text: "Leo las etiquetas de esta página para saber qué tocar. En la versión publicada no uso IA real; en local me conecto a OpenAI.",
    emotion: "neutral",
  },
  {
    match: /\b(ia|openai|chatgpt|gpt|inteligencia artificial)\b/,
    text: "En la versión publicada respondo con frases programadas, sin IA real. En local, con mi servidor, me conecto a OpenAI.",
    emotion: "neutral",
  },
  {
    match: /que (puedes|sabes) hacer|que haces|\bayuda(me)?\b/,
    text: "Platico, toco botones, señalo cosas y te doy un recorrido. Prueba con: dame un tour.",
    emotion: "happy",
  },
  {
    match: /quien eres|como te llamas|tu nombre|presentate/,
    text: "Soy Aiko, una asistente anime que vive en esta página. Aquí respondo sin IA real; en local me conecto a OpenAI.",
    emotion: "happy",
  },
  { match: /\bgracias\b/, text: "¡De nada! Aquí estoy si quieres ver algo más.", emotion: "happy" },
  { match: /\b(adios|bye|hasta luego|nos vemos)\b/, text: "¡Hasta luego! Vuelve cuando quieras.", emotion: "happy" },
  {
    match: /\b(hola|buenas|buenos dias|hey|que tal)\b/,
    text: "¡Hola! Soy Aiko. Pídeme un tour o que cambie el tema.",
    emotion: "happy",
  },
];

const UNKNOWN = [
  "Mmm, eso no lo sé sin mi IA. Pídeme un tour, que cambie el tema o que te lleve a la sección 360.",
  "No te entendí bien. Prueba con: muestra la sorpresa, llévame a proyectos o ¿quién eres?",
];
let unknownIndex = 0;

/** Elemento cuya etiqueta comparte más palabras con el mensaje (o null). */
function findTarget(tokens, elements) {
  let best = null;
  let bestScore = 0;
  for (const el of elements) {
    const words = new Set(
      [...tokenize(`${el.id} ${el.label}`), ...(ALIASES[el.id] || [])].filter(
        (w) => (w.length > 3 || /^\d+$/.test(w)) && !GENERIC.has(w)
      )
    );
    // Cuenta palabras del mensaje; "proyecto" y "proyectos" se consideran iguales.
    const score = tokens.filter((t) =>
      [...words].some((w) => t === w || (t.length > 3 && (w.startsWith(t) || t.startsWith(w))))
    ).length;
    if (score > bestScore) {
      best = el;
      bestScore = score;
    }
  }
  return best;
}

const act = (name, el, text) => ({ text, emotion: "happy", actions: [{ name, args: { id: el.id } }] });

/**
 * Responde a un mensaje con el mismo formato que /api/chat.
 * @param {string} text
 * @param {{ pageElements?: Array<{ id: string, label: string, tag: string }>,
 *   pageSections?: Array<{ id: string, title: string, description: string | null }> }} context
 * @returns {{ text: string, emotion: string, actions: Array<{ name: string, args: object }> }}
 */
export function localReply(text, { pageElements = [], pageSections = [] } = {}) {
  const message = normalize(text);
  const tokens = tokenize(text);

  if (pageSections.length && TOUR.test(message)) {
    return {
      text: "¡Claro! Te enseño la página.",
      emotion: "happy",
      actions: pageSections.slice(0, MAX_TOUR_STEPS).map((s) => ({
        name: "tour_section",
        args: { id: s.id, text: s.description || `Aquí está ${s.title}.` },
      })),
    };
  }

  // Señalar va primero: "¿dónde está el botón de contacto?" no debe tocarlo.
  const any = findTarget(tokens, pageElements);
  if (any && POINT.test(message)) return act("point_at", any, "¡Mira, es aquí!");

  const button = findTarget(tokens, pageElements.filter((e) => e.tag === "button" || e.tag === "a"));
  if (button && CLICK.test(message)) {
    return act("click_element", button, `¡Claro! Toco "${button.label.replace(/^Botón (de )?/i, "")}".`);
  }

  const section = findTarget(tokens, pageElements.filter((e) => e.tag === "section")) || any;
  if (section && SCROLL.test(message)) return act("scroll_to", section, "¡Vamos para allá!");

  const answer = ANSWERS.find((a) => a.match.test(message));
  if (answer) return { text: answer.text, emotion: answer.emotion, actions: [] };

  if (/\b(haz click|dale click|toca|presiona|pulsa|abre|senala|lleva)/.test(message)) {
    return { text: "Mmm, no encuentro eso en esta página. Pídeme un tour y te enseño lo que hay.", emotion: "thinking", actions: [] };
  }
  return { text: UNKNOWN[unknownIndex++ % UNKNOWN.length], emotion: "thinking", actions: [] };
}
