// Proveedor OpenAI (Responses API). Toda la lógica específica de OpenAI vive aquí.
import OpenAI, { toFile } from "openai";

import { EMOTIONS } from "../tools.js";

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
 * @param {{ system: string, messages: Array<{ role: "user" | "assistant", content: string }>, tools?: Array }} input
 * @returns {Promise<{ text: string, emotion: string, calls: Array<{ name: string, args: object }> }>}
 */
export async function chat({ system, messages, tools = [], sections = [] }) {
  const openai = getClient();
  // Los pasos de tour_page ocupan más tokens: con secciones, al menos 700.
  const baseTokens = Number(process.env.CHAT_MAX_TOKENS) || 300;
  const maxTokens = sections.length ? Math.max(700, baseTokens) : baseTokens;
  const response = await openai.responses.create({
    model: process.env.CHAT_MODEL || "gpt-6-luna",
    instructions: system,
    input: messages.map((m) => ({ role: m.role, content: m.content })),
    reasoning: { effort: process.env.CHAT_REASONING || "none" },
    max_output_tokens: maxTokens,
    text: { format: replyFormat },
    tools,
    tool_choice: tools.length ? "auto" : undefined,
    parallel_tool_calls: true,
    store: false,
  });

  // Llamadas a funciones (function calling). El servidor no las ejecuta.
  const calls = (response.output || [])
    .filter((item) => item.type === "function_call")
    .map((item) => {
      try {
        return { name: item.name, args: JSON.parse(item.arguments || "{}") };
      } catch {
        return { name: item.name, args: {} };
      }
    });

  let parsed = {};
  try {
    parsed = JSON.parse(response.output_text || "{}");
  } catch {
    parsed = { text: response.output_text };
  }
  return {
    text: String(parsed.text || "").trim(),
    emotion: EMOTIONS.includes(parsed.emotion) ? parsed.emotion : "neutral",
    calls,
  };
}

/**
 * Texto a voz. Devuelve { audio: Buffer, contentType }.
 * Nota: gpt-4o-mini-tts se apaga el 6 de enero de 2027; el frontend usa la voz del navegador si esto falla.
 */
export async function speak({ text }) {
  if ((process.env.TTS_MODEL || "").toLowerCase() === "none") {
    throw Object.assign(new Error("Voz de OpenAI desactivada (TTS_MODEL=none)."), { status: 501, code: "not_implemented" });
  }
  const openai = getClient();
  const response = await openai.audio.speech.create({
    model: process.env.TTS_MODEL || "gpt-4o-mini-tts",
    voice: process.env.TTS_VOICE || "marin",
    input: text,
    instructions:
      process.env.TTS_INSTRUCTIONS ||
      "Habla en español latino neutro, con voz alegre, juvenil y expresiva, como un personaje de anime amable.",
    response_format: "mp3",
  });
  return { audio: Buffer.from(await response.arrayBuffer()), contentType: "audio/mpeg" };
}

/** Voz a texto. Recibe el audio grabado en el navegador y devuelve { text }. */
export async function transcribe({ audio, contentType }) {
  const openai = getClient();
  const ext = contentType.includes("ogg") ? "ogg" : contentType.includes("mp4") ? "mp4" : contentType.includes("wav") ? "wav" : "webm";
  const file = await toFile(audio, `grabacion.${ext}`, { type: contentType });
  const result = await openai.audio.transcriptions.create({
    model: process.env.STT_MODEL || "gpt-transcribe",
    file,
    language: "es",
  });
  return { text: (result.text || "").trim() };
}
