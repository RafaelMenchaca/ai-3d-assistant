// Proveedor OpenAI (Responses API). Toda la lógica específica de OpenAI vive aquí.
import OpenAI from "openai";

const EMOTIONS = ["neutral", "happy", "thinking", "surprised"];

let client = null;
function getClient() {
  if (!process.env.OPENAI_API_KEY) {
    const error = new Error("Falta OPENAI_API_KEY en backend/.env");
    error.code = "missing_api_key";
    error.status = 503;
    throw error;
  }
  client ??= new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  return client;
}

// Respuesta estructurada: siempre llega { text, emotion }.
const replyFormat = {
  type: "json_schema",
  name: "assistant_reply",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    properties: {
      text: { type: "string", description: "Respuesta corta para el globo de diálogo." },
      emotion: { type: "string", enum: EMOTIONS },
    },
    required: ["text", "emotion"],
  },
};

/**
 * @param {{ system: string, messages: Array<{ role: "user" | "assistant", content: string }> }} input
 * @returns {Promise<{ text: string, emotion: string, actions: Array }>}
 */
export async function chat({ system, messages }) {
  const openai = getClient();
  const response = await openai.responses.create({
    model: process.env.CHAT_MODEL || "gpt-6-luna",
    instructions: system,
    input: messages.map((m) => ({ role: m.role, content: m.content })),
    reasoning: { effort: process.env.CHAT_REASONING || "none" },
    max_output_tokens: Number(process.env.CHAT_MAX_TOKENS) || 300,
    text: { format: replyFormat },
    store: false,
  });

  let parsed = {};
  try {
    parsed = JSON.parse(response.output_text || "{}");
  } catch {
    parsed = { text: response.output_text };
  }
  return {
    text: String(parsed.text || "").trim() || "Mmm… no sé qué decir.",
    emotion: EMOTIONS.includes(parsed.emotion) ? parsed.emotion : "neutral",
    actions: [],
  };
}

export async function speak() {
  throw Object.assign(new Error("La voz llega en la Fase 5."), { status: 501, code: "not_implemented" });
}

export async function transcribe() {
  throw Object.assign(new Error("El micrófono llega en la Fase 5."), { status: 501, code: "not_implemented" });
}
