// The landing's "local brain": replies without a server or AI, using keywords.
// It is the browser version of backend/src/providers/mock.js, adapted to this page.
// createAssistant uses it (localReply option) if there is no apiBase or the server doesn't respond.
// It understands English and Spanish whatever the current language, and replies in the current one.
// ("speak Spanish" and "hide" never get here: the assistant handles them first.)

const MAX_TOUR_STEPS = 8;

// Lowercase and without accents, same as in mock.js.
const normalize = (t) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const tokenize = (t) => normalize(t).split(/[^a-z0-9]+/).filter(Boolean);

// Label words that don't help tell one element from another.
const GENERIC = new Set([
  "boton", "seccion", "ventana", "enlace", "pagina", "como", "cambiar", "mostrar", "cerrar", "hacer", "sabe",
  "button", "section", "window", "link", "page", "change", "show", "close", "what", "does",
]);
// Other ways to ask for the same thing (by data-ai-id). Labels follow the page language,
// so each element also gets the other language's words.
const ALIASES = {
  home: ["home", "inicio", "portada"],
  theme: ["theme", "tema", "dark", "light", "mode", "oscuro", "claro", "modo"],
  surprise: ["surprise", "sorpresa", "confetti", "confeti"],
  contact: ["contact", "contacto"],
  features: ["features", "funciones"],
  story: ["spin", "turn", "360", "giro", "girar", "showcase", "presentacion"],
  playground: ["playground", "phrases", "prueba", "pruebala", "frases"],
  how: ["works", "funciona"],
  projects: ["projects", "proyectos"],
  about: ["about", "author", "autor", "sobre"],
  skills: ["skills", "habilidades"],
  language: ["language", "idioma", "english", "spanish", "ingles", "espanol"],
};

const TOUR = new RegExp(
  [
    /que hay (aqui|en (la|esta) pagina)|\b(explica|ensena|muestra)(me)? (la|esta) pagina|recorrido|\btour\b|de que (trata|va) (la|esta) pagina/,
    /what'?s (here|on this page)|what is (here|on this page)|show me around|explain (this|the) page|walk ?through|what is this page/,
  ]
    .map((r) => r.source)
    .join("|")
);
// "show" is in CLICK and SCROLL, like "muestra": a matching button wins, otherwise it scrolls.
const CLICK =
  /\b(haz|dale|click|clic|cambia|pon|abre|muestra|toca|presiona|pulsa|activa|press|tap|open|toggle|change|show|make|switch|turn on|put)/;
const POINT = /\b(senala|apunta|donde|ensena|point|where)|show me where/;
const SCROLL = /\b(lleva|ve a|vamos|baja|sube|ir a|muestra|ensena|abre|take me|go to|scroll|bring me|show)/;
const NOT_FOUND = /\b(haz click|dale click|toca|presiona|pulsa|abre|senala|lleva|click|press|tap|take me)/;

const TEXTS = {
  en: {
    tour: "Sure! Let me show you the page.",
    sectionFallback: (title) => `Here's ${title}.`,
    point: "Look, it's right here!",
    click: (label) => `Sure! I'll tap "${label}".`,
    scroll: "Let's go there!",
    notFound: "Hmm, I can't find that on this page. Ask me for a tour and I'll show you what's here.",
  },
  es: {
    tour: "¡Claro! Te enseño la página.",
    sectionFallback: (title) => `Aquí está ${title}.`,
    point: "¡Mira, es aquí!",
    click: (label) => `¡Claro! Toco "${label}".`,
    scroll: "¡Vamos para allá!",
    notFound: "Mmm, no encuentro eso en esta página. Pídeme un tour y te enseño lo que hay.",
  },
};

// Fixed answers: the first match wins. Each regex understands both languages.
const ANSWERS = [
  {
    match: /quien te (hizo|creo|programo|desarrollo)|tu (autor|creador)|who (made|built|created|programmed) you|your (author|creator|maker)/,
    en: "The author of this page made me, with plain HTML, CSS and JavaScript. My code is in the link below.",
    es: "Me hizo el autor de esta página, con HTML, CSS y JavaScript puro. Mi código está en el link de abajo.",
    emotion: "happy",
  },
  {
    match: /de que estas? hecha|eres (en )?3d|con que (te hicieron|estas hecha)|what are you made (of|with)|are you 3d/,
    en: "I'm made of 2D drawings on a canvas. With a shadow, a tilt and a 360-degree turn, I look 3D.",
    es: "Estoy hecha de dibujos 2D en un canvas. Con sombra, inclinación y un giro de 360 grados parezco 3D.",
    emotion: "happy",
  },
  {
    match: /como funcionas?|como te hicieron|how do you work|how were you made|how does (this|it|she) work/,
    en: "I read this page's labels to know what to tap. In the published version I don't use real AI; locally I connect to OpenAI.",
    es: "Leo las etiquetas de esta página para saber qué tocar. En la versión publicada no uso IA real; en local me conecto a OpenAI.",
    emotion: "neutral",
  },
  {
    match: /\b(ia|ai|openai|chatgpt|gpt|inteligencia artificial|artificial intelligence)\b/,
    en: "In the published version I reply with scripted phrases, no real AI. Locally, with my server, I connect to OpenAI.",
    es: "En la versión publicada respondo con frases programadas, sin IA real. En local, con mi servidor, me conecto a OpenAI.",
    emotion: "neutral",
  },
  {
    match: /que (puedes|sabes) hacer|que haces|\bayuda(me)?\b|what (can|do) you do|\bhelp( me)?\b/,
    en: "I chat, tap buttons, point at things, give you a tour, and I speak English and Spanish. Try: give me a tour.",
    es: "Platico, toco botones, señalo cosas, te doy un recorrido y hablo inglés y español. Prueba con: dame un tour.",
    emotion: "happy",
  },
  {
    match: /quien eres|como te llamas|tu nombre|presentate|who are you|what'?s your name|what is your name|your name|introduce yourself/,
    en: "I'm Aiko, an anime assistant who lives on this page. Here I reply without real AI; locally I connect to OpenAI.",
    es: "Soy Aiko, una asistente anime que vive en esta página. Aquí respondo sin IA real; en local me conecto a OpenAI.",
    emotion: "happy",
  },
  {
    match: /\b(gracias|thanks|thank you|thx)\b/,
    en: "You're welcome! I'm here if you want to see anything else.",
    es: "¡De nada! Aquí estoy si quieres ver algo más.",
    emotion: "happy",
  },
  {
    match: /\b(adios|bye|goodbye|hasta luego|nos vemos|see you)\b/,
    en: "See you later! Come back anytime.",
    es: "¡Hasta luego! Vuelve cuando quieras.",
    emotion: "happy",
  },
  {
    match: /\b(hola|buenas|buenos dias|hey|que tal|hi|hello|good (morning|afternoon|evening))\b/,
    en: "Hi! I'm Aiko. Ask me for a tour or to change the theme.",
    es: "¡Hola! Soy Aiko. Pídeme un tour o que cambie el tema.",
    emotion: "happy",
  },
];

const UNKNOWN = [
  {
    en: "Hmm, I don't know that without my AI. Ask me for a tour, to change the theme or to take you to the 360 section.",
    es: "Mmm, eso no lo sé sin mi IA. Pídeme un tour, que cambie el tema o que te lleve a la sección 360.",
  },
  {
    en: "I didn't quite get that. Try: show the surprise, take me to projects or who are you?",
    es: "No te entendí bien. Prueba con: muestra la sorpresa, llévame a proyectos o ¿quién eres?",
  },
];
let unknownIndex = 0;

/** Element whose label shares the most words with the message (or null). Generic words don't count. */
function findTarget(allTokens, elements) {
  // Without this, "show me the projects" would match "showcase" as much as "projects".
  const tokens = allTokens.filter((t) => !GENERIC.has(t));
  let best = null;
  let bestScore = 0;
  for (const el of elements) {
    const words = new Set(
      [...tokenize(`${el.id} ${el.label}`), ...(ALIASES[el.id] || [])].filter(
        (w) => (w.length > 3 || /^\d+$/.test(w)) && !GENERIC.has(w)
      )
    );
    // Counts words in the message; "proyecto" and "proyectos" are considered the same.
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

/** "Botón Cambiar tema" → "Cambiar tema", "Change theme button" → "Change theme", "(English / Español)" goes away. */
const shortLabel = (label) =>
  label
    .replace(/\s*\([^)]*\)\s*$/, "")
    .replace(/^(botón|boton|button)( de)?\s+/i, "")
    .replace(/\s+button\b/i, "")
    .trim() || label;

const act = (name, el, text) => ({ text, emotion: "happy", actions: [{ name, args: { id: el.id } }] });

/**
 * Replies to a message in the same format as /api/chat.
 * @param {string} text
 * @param {{ pageElements?: Array<{ id: string, label: string, tag: string }>,
 *   pageSections?: Array<{ id: string, title: string, description: string | null }>,
 *   lang?: "en"|"es" }} context  lang = the language to reply in (default "en")
 * @returns {{ text: string, emotion: string, actions: Array<{ name: string, args: object }> }}
 */
export function localReply(text, { pageElements = [], pageSections = [], lang = "en" } = {}) {
  lang = lang === "es" ? "es" : "en";
  const t = TEXTS[lang];
  const message = normalize(text);
  const tokens = tokenize(text);

  if (pageSections.length && TOUR.test(message)) {
    return {
      text: t.tour,
      emotion: "happy",
      // data-aiko is already in the page language, so it is used as is.
      actions: pageSections.slice(0, MAX_TOUR_STEPS).map((s) => ({
        name: "tour_section",
        args: { id: s.id, text: s.description || t.sectionFallback(s.title) },
      })),
    };
  }

  // Pointing goes first: "where is the contact button?" must not tap it.
  const any = findTarget(tokens, pageElements);
  if (any && POINT.test(message)) return act("point_at", any, t.point);

  const button = findTarget(tokens, pageElements.filter((e) => e.tag === "button" || e.tag === "a"));
  if (button && CLICK.test(message)) return act("click_element", button, t.click(shortLabel(button.label)));

  const section = findTarget(tokens, pageElements.filter((e) => e.tag === "section")) || any;
  if (section && SCROLL.test(message)) return act("scroll_to", section, t.scroll);

  const answer = ANSWERS.find((a) => a.match.test(message));
  if (answer) return { text: answer[lang], emotion: answer.emotion, actions: [] };

  if (NOT_FOUND.test(message)) return { text: t.notFound, emotion: "thinking", actions: [] };
  return { text: UNKNOWN[unknownIndex++ % UNKNOWN.length][lang], emotion: "thinking", actions: [] };
}
