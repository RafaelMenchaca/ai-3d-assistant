// OpenAI provider (Responses API). All the OpenAI-specific logic lives here.
import OpenAI, { toFile } from "openai";

import { EMOTIONS } from "../tools.js";
import { LANGUAGE_NAMES, msg, pickLang } from "../i18n.js";
import { buildTtsInstructions, synthesize } from "./openai-realtime-tts.js";

// Voice: Realtime API model (gpt-4o-mini-tts and tts-1* shut down on January 6, 2027).
const DEFAULT_TTS_MODEL = "gpt-realtime-2.1-mini";
const OLD_TTS_MODEL = /^(gpt-4o-mini-tts|tts-1)/i;
const DEFAULT_TTS_VOICE = "marin";
const OLD_TTS_VOICES = ["nova", "fable", "onyx"]; // not available in the Realtime API

// Default voice style per language (TTS_INSTRUCTIONS in .env overrides both; the reading rules stay).
const VOICE_STYLE = {
  en: "Speak in natural American English with a cheerful, youthful, expressive voice, like a friendly anime character.",
  es: "Habla en español latino neutro, con voz alegre, juvenil y expresiva, como un personaje de anime amable.",
};

let client = null;
function getClient() {
  if (!process.env.OPENAI_API_KEY) {
    const error = new Error("Missing OPENAI_API_KEY in backend/.env");
    error.code = "missing_api_key";
    error.status = 503;
    throw error;
  }
  client ??= new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  return client;
}

// Structured response: { text, emotion } always arrives.
const replyFormat = {
  type: "json_schema",
  name: "assistant_reply",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    properties: {
      text: { type: "string", description: "Short reply for the speech bubble, in the current language." },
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
  // The tour_page steps take more tokens: with sections, at least 700.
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

  // Function calls (function calling). The server does not run them.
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

const warned = new Set();
function warnOnce(key, message) {
  if (warned.has(key)) return;
  warned.add(key);
  console.warn(message);
}

/** TTS_MODEL, with old /v1/audio/speech models swapped for the Realtime one (so an old .env keeps her voice). */
function ttsModel() {
  const model = (process.env.TTS_MODEL || "").trim();
  if (!model) return DEFAULT_TTS_MODEL;
  if (OLD_TTS_MODEL.test(model)) {
    warnOnce("model", `TTS_MODEL=${model} no longer works for the voice; using ${DEFAULT_TTS_MODEL}. Update backend/.env.`);
    return DEFAULT_TTS_MODEL;
  }
  return model;
}

/** TTS_VOICE, with voices the Realtime API doesn't have swapped for marin. */
function ttsVoice() {
  const voice = (process.env.TTS_VOICE || "").trim();
  if (!voice) return DEFAULT_TTS_VOICE;
  if (OLD_TTS_VOICES.includes(voice.toLowerCase())) {
    warnOnce("voice", `TTS_VOICE=${voice} doesn't exist in the Realtime API; using ${DEFAULT_TTS_VOICE}. Update backend/.env.`);
    return DEFAULT_TTS_VOICE;
  }
  return voice;
}

/**
 * Text to speech with a Realtime voice model. Returns { audio: Buffer, contentType: "audio/wav" }.
 * If it fails, the frontend uses the browser voice.
 */
export async function speak({ text, lang }) {
  lang = pickLang(lang);
  if ((process.env.TTS_MODEL || "").trim().toLowerCase() === "none") {
    throw Object.assign(new Error(msg(lang, "ttsDisabled")), { status: 501, code: "not_implemented" });
  }
  const audio = await synthesize({
    client: getClient(),
    model: ttsModel(),
    voice: ttsVoice(),
    instructions: buildTtsInstructions({
      languageName: LANGUAGE_NAMES[lang],
      style: (process.env.TTS_INSTRUCTIONS || "").trim() || VOICE_STYLE[lang],
    }),
    text,
  });
  return { audio, contentType: "audio/wav" };
}

/** Speech to text. Takes the audio recorded in the browser and returns { text }. */
export async function transcribe({ audio, contentType, lang }) {
  const openai = getClient();
  const ext = contentType.includes("ogg") ? "ogg" : contentType.includes("mp4") ? "mp4" : contentType.includes("wav") ? "wav" : "webm";
  const file = await toFile(audio, `grabacion.${ext}`, { type: contentType });
  const result = await openai.audio.transcriptions.create({
    model: process.env.STT_MODEL || "gpt-transcribe",
    file,
    language: pickLang(lang),
  });
  return { text: (result.text || "").trim() };
}
