// Proveedor de prueba: responde sin llamar a ninguna IA (AI_PROVIDER=mock).
// Útil para probar la interfaz sin clave ni costo.

const replies = [
  { text: "¡Hola! Soy la asistente de prueba. Todavía no tengo IA conectada, pero ya puedo hablar en globos.", emotion: "happy" },
  { text: "Mmm, déjame pensarlo… En modo de prueba solo repito frases, pero se ve bonito, ¿verdad?", emotion: "thinking" },
  { text: "¡Wow! ¿Eso dijiste? Qué sorpresa.", emotion: "surprised" },
  { text: "Pon tu clave de OpenAI en backend/.env y cambia AI_PROVIDER a openai para hablar de verdad.", emotion: "neutral" },
];
let index = 0;

const GENERIC = new Set(["boton", "seccion", "ventana", "enlace", "pagina"]);
const normalize = (t) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

const TOUR_REQUEST = /que hay aqui|explicame|recorrido|tour|de que (trata|va) (la|esta) pagina|ensename la pagina/;

export async function chat({ messages, elements = [], sections = [] }) {
  await new Promise((r) => setTimeout(r, 700));
  const last = normalize(messages.at(-1)?.content || "");

  // Recorrido simulado: describe cada sección con su propia descripción.
  if (sections.length && TOUR_REQUEST.test(last)) {
    const steps = sections.map((s) => ({ id: s.id, text: s.description || `Aquí está ${s.title}.` }));
    return { text: "¡Claro! Te enseño la página.", emotion: "happy", calls: [{ name: "tour_page", args: { steps } }] };
  }

  // Acciones simuladas por palabras clave, para probar la Fase 4 sin IA.
  const target = elements.find((e) => {
    const words = normalize(`${e.id} ${e.label}`).split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !GENERIC.has(w));
    return words.some((w) => last.includes(w));
  });
  if (target && /haz|dale|click|clic|cambia|abre|muestra|toca|presiona|pulsa/.test(last)) {
    return { text: `¡Claro! Toco "${target.label}".`, emotion: "happy", calls: [{ name: "click_element", args: { id: target.id } }] };
  }
  if (target && /senala|donde|ensena/.test(last)) {
    return { text: "¡Mira, es aquí!", emotion: "happy", calls: [{ name: "point_at", args: { id: target.id } }] };
  }
  if (target && /lleva|ve a|vamos|baja|sube|ir a/.test(last)) {
    return { text: "¡Vamos para allá!", emotion: "happy", calls: [{ name: "scroll_to", args: { id: target.id } }] };
  }
  if (/haz click|toca|presiona|pulsa/.test(last)) {
    return { text: "Mmm, no encuentro ese botón en esta página.", emotion: "thinking", calls: [] };
  }
  const reply = /hola|buenas|hey/.test(last) ? replies[0] : replies[index++ % replies.length];
  return { ...reply, calls: [] };
}

export async function speak() {
  throw Object.assign(new Error("El proveedor de prueba no tiene voz."), { status: 501, code: "not_implemented" });
}

export async function transcribe() {
  throw Object.assign(new Error("El proveedor de prueba no tiene micrófono."), { status: 501, code: "not_implemented" });
}
