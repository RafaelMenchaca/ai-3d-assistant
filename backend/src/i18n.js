// Languages of the API: English (default) and Spanish.
// Only texts that reach the user live here; messages for developers stay in English in the code.

export const LANGUAGES = ["en", "es"];
export const DEFAULT_LANG = "en";

/** "en" or "es" ("en-US" → "en", "es-MX" → "es"); anything else → DEFAULT_LANG. */
export function pickLang(value) {
  const base = String(value ?? "").trim().toLowerCase().split(/[-_]/)[0];
  return LANGUAGES.includes(base) ? base : DEFAULT_LANG;
}

/** Name of each language, in English, for the system prompt. */
export const LANGUAGE_NAMES = { en: "English", es: "Spanish" };

const MESSAGES = {
  en: {
    // Errors shown in the bubble
    badMessages: "Send { messages: [...] }.",
    lastNotUser: "The last message must come from the user.",
    sendText: "Send { text }.",
    heardNothing: "I didn't hear anything. Try talking a little longer.",
    notFound: "That API route doesn't exist.",
    tooLarge: "That message is too long for me.",
    rateLimited: "You're going too fast. Wait a moment before writing again.",
    providerBusy: "The AI is overloaded or out of credit. Try again in a moment.",
    serverError: "Something went wrong on my side. Try again in a moment.",
    cors: "Origin not allowed by CORS: {origin}",
    mockNoVoice: "The test provider has no voice.",
    mockNoMic: "The test provider has no microphone.",
    ttsDisabled: "OpenAI voice is turned off (TTS_MODEL=none).",
    // Default phrases when the model asked for an action without writing any text
    fallbackTour: "Let me give you a tour!",
    fallbackClick: "Sure, I'm on it!",
    fallbackPoint: "Look, it's right here!",
    fallbackScroll: "Let's go there!",
    fallbackNone: "Hmm… I'm not sure what to say.",
    languageChanged: "Okay! I'll speak English now.",
    languageAlready: "I'm already speaking English!",
    // Tour step for a section without a description
    sectionFallback: "Here's {title}.",
  },
  es: {
    badMessages: "Envía { messages: [...] }.",
    lastNotUser: "El último mensaje debe ser del usuario.",
    sendText: "Envía { text }.",
    heardNothing: "No escuché nada. Intenta hablar un poco más.",
    notFound: "Esa ruta de la API no existe.",
    tooLarge: "Ese mensaje es demasiado largo para mí.",
    rateLimited: "Vas muy rápido. Espera un momento antes de escribir otra vez.",
    providerBusy: "La IA está saturada o se acabó el saldo. Intenta en un momento.",
    serverError: "Algo falló de mi lado. Intenta otra vez en un momento.",
    cors: "Origen no permitido por CORS: {origin}",
    mockNoVoice: "El proveedor de prueba no tiene voz.",
    mockNoMic: "El proveedor de prueba no tiene micrófono.",
    ttsDisabled: "Voz de OpenAI desactivada (TTS_MODEL=none).",
    fallbackTour: "¡Te doy un recorrido!",
    fallbackClick: "¡Claro, lo hago!",
    fallbackPoint: "¡Mira, es aquí!",
    fallbackScroll: "¡Vamos para allá!",
    fallbackNone: "Mmm… no sé qué decir.",
    languageChanged: "¡Va! Ahora te hablo en español.",
    languageAlready: "¡Ya te estoy hablando en español!",
    sectionFallback: "Aquí está {title}.",
  },
};

/** Message `key` in `lang`, with {name} placeholders filled in. Falls back to English. */
export function msg(lang, key, vars = {}) {
  const text = MESSAGES[lang]?.[key] ?? MESSAGES.en[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (match, name) => (name in vars ? String(vars[name]) : match));
}

/** Language of a request: body.lang (chat, tts) or ?lang= (stt). */
export const requestLang = (req) => pickLang(req.body?.lang ?? req.query?.lang);
