// Proveedor de prueba: responde sin llamar a ninguna IA (AI_PROVIDER=mock).
// Útil para probar la interfaz sin clave ni costo.

const replies = [
  { text: "¡Hola! Soy la asistente de prueba. Todavía no tengo IA conectada, pero ya puedo hablar en globos.", emotion: "happy" },
  { text: "Mmm, déjame pensarlo… En modo de prueba solo repito frases, pero se ve bonito, ¿verdad?", emotion: "thinking" },
  { text: "¡Wow! ¿Eso dijiste? Qué sorpresa.", emotion: "surprised" },
  { text: "Pon tu clave de OpenAI en backend/.env y cambia AI_PROVIDER a openai para hablar de verdad.", emotion: "neutral" },
];
let index = 0;

export async function chat({ messages }) {
  await new Promise((r) => setTimeout(r, 700));
  const last = messages.at(-1)?.content?.toLowerCase() || "";
  const reply = /hola|buenas|hey/.test(last) ? replies[0] : replies[index++ % replies.length];
  return { ...reply, actions: [] };
}

export async function speak() {
  throw Object.assign(new Error("El proveedor de prueba no tiene voz."), { status: 501, code: "not_implemented" });
}

export async function transcribe() {
  throw Object.assign(new Error("El proveedor de prueba no tiene micrófono."), { status: 501, code: "not_implemented" });
}
