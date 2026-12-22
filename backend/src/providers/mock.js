// Test provider: replies without calling any AI (AI_PROVIDER=mock).
// Useful for testing the interface without a key or cost. Understands English and Spanish.
import { msg, pickLang } from "../i18n.js";

const REPLIES = {
  en: [
    { text: "Hi! I'm the test assistant. I don't have AI connected yet, but I can already talk in bubbles.", emotion: "happy" },
    { text: "Hmm, let me think… In test mode I just repeat phrases, but it looks nice, right?", emotion: "thinking" },
    { text: "Wow! Did you really say that? What a surprise.", emotion: "surprised" },
    { text: "Put your OpenAI key in backend/.env and set AI_PROVIDER to openai to really talk.", emotion: "neutral" },
  ],
  es: [
    { text: "¡Hola! Soy la asistente de prueba. Todavía no tengo IA conectada, pero ya puedo hablar en globos.", emotion: "happy" },
    { text: "Mmm, déjame pensarlo… En modo de prueba solo repito frases, pero se ve bonito, ¿verdad?", emotion: "thinking" },
    { text: "¡Wow! ¿Eso dijiste? Qué sorpresa.", emotion: "surprised" },
    { text: "Pon tu clave de OpenAI en backend/.env y cambia AI_PROVIDER a openai para hablar de verdad.", emotion: "neutral" },
  ],
};
const TEXTS = {
  en: {
    tour: "Sure! Let me show you the page.",
    click: (label) => `Sure! I'll tap "${label}".`,
    point: "Look, it's right here!",
    scroll: "Let's go there!",
    notFound: "Hmm, I can't find that button on this page.",
  },
  es: {
    tour: "¡Claro! Te enseño la página.",
    click: (label) => `¡Claro! Toco "${label}".`,
    point: "¡Mira, es aquí!",
    scroll: "¡Vamos para allá!",
    notFound: "Mmm, no encuentro ese botón en esta página.",
  },
};
let index = 0;

// Label words that don't help tell one element from another.
const GENERIC = new Set(["boton", "seccion", "ventana", "enlace", "pagina", "button", "section", "window", "link", "page"]);
const normalize = (t) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

const TOUR_REQUEST =
  /que hay aqui|explicame|recorrido|tour|de que (trata|va) (la|esta) pagina|ensename la pagina|what'?s here|what is here|explain (this|the) page|show me around|walk ?through/;
const POINT = /senala|donde|ensena|\bpoint|where is|where'?s|show me where/;
const CLICK = /haz|dale|click|clic|cambia|abre|muestra|toca|presiona|pulsa|\bpress|\btap\b|\bopen|\bshow|\bchange|toggle/;
const SCROLL = /lleva|ve a|vamos|baja|sube|ir a|take me|go to|scroll|bring me/;
const NOT_FOUND = /haz click|toca|presiona|pulsa|\bclick|\bpress|\btap\b/;
const GREETING = /hola|buenas|\bhey\b|\bhi\b|hello/;
// "speak Spanish", "switch to English", "háblame en inglés"… (the language closes the message).
const LANGUAGE_REQUEST =
  /^(?:(?:speak|talk|switch|change|reply|answer|use|habla|hablame|cambia|cambiate|responde|usa)\b.*\b|(?:in |en )?)(english|ingles|spanish|espanol)\W*$/;

export async function chat({ messages, elements = [], sections = [], lang }) {
  await new Promise((r) => setTimeout(r, 700));
  lang = pickLang(lang);
  const last = normalize(messages.at(-1)?.content || "").trim();
  const t = TEXTS[lang];

  // Language switch: the reply is already in the new language.
  const asked = last.match(LANGUAGE_REQUEST);
  if (asked) {
    const next = /english|ingles/.test(asked[1]) ? "en" : "es";
    return { text: msg(next, "languageChanged"), emotion: "happy", calls: [{ name: "set_language", args: { lang: next } }] };
  }

  // Simulated tour: describes each section with its own description.
  if (sections.length && TOUR_REQUEST.test(last)) {
    const steps = sections.map((s) => ({ id: s.id, text: s.description || msg(lang, "sectionFallback", { title: s.title }) }));
    return { text: t.tour, emotion: "happy", calls: [{ name: "tour_page", args: { steps } }] };
  }

  // Simulated actions by keyword, to test Phase 4 without AI. Pointing first: "where is the contact button?" must not tap it.
  const target = elements.find((e) => {
    const words = normalize(`${e.id} ${e.label}`).split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !GENERIC.has(w));
    return words.some((w) => last.includes(w));
  });
  if (target && POINT.test(last)) {
    return { text: t.point, emotion: "happy", calls: [{ name: "point_at", args: { id: target.id } }] };
  }
  if (target && CLICK.test(last)) {
    return { text: t.click(target.label), emotion: "happy", calls: [{ name: "click_element", args: { id: target.id } }] };
  }
  if (target && SCROLL.test(last)) {
    return { text: t.scroll, emotion: "happy", calls: [{ name: "scroll_to", args: { id: target.id } }] };
  }
  if (NOT_FOUND.test(last)) {
    return { text: t.notFound, emotion: "thinking", calls: [] };
  }
  const replies = REPLIES[lang];
  const reply = GREETING.test(last) ? replies[0] : replies[index++ % replies.length];
  return { ...reply, calls: [] };
}

export async function speak({ lang } = {}) {
  throw Object.assign(new Error(msg(pickLang(lang), "mockNoVoice")), { status: 501, code: "not_implemented" });
}

export async function transcribe({ lang } = {}) {
  throw Object.assign(new Error(msg(pickLang(lang), "mockNoMic")), { status: 501, code: "not_implemented" });
}
