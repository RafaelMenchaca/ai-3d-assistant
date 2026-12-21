// Assistant texts in English (default) and Spanish.
// Other projects can override any of them with createAssistant({ strings: { en: {...}, es: {...} } }).

export const LANGUAGES = ["en", "es"];
export const DEFAULT_LANG = "en";

export const STRINGS = {
  en: {
    greeting: "Hi! Type below and let's chat.",
    hideReply: "Okay! You'll find me down here 👋",
    backText: "I'm back!",
    tourIntro: "Let me show you the page!",
    noSections: "I couldn't find any sections to explain.",
    loading: "Loading avatar…",
    loadError: "Couldn't load the avatar",
    hideButton: "Hide the assistant",
    showButton: "Show the assistant",
    // Chat bar
    placeholder: "Type something to the assistant…",
    listening: "I'm listening… click the microphone to send",
    chatLabel: "Chat with the assistant",
    messageLabel: "Message",
    send: "Send",
    micLabel: "Talk through the microphone",
    micStop: "Stop and send",
    micTitle: "Click to talk, click again to send",
    audioOnLabel: "Audio on: turn voice off",
    audioOffLabel: "Audio off: turn voice on",
    audioOnTitle: "Voice on",
    audioOffTitle: "Voice off (text bubbles)",
    // Friendly errors
    networkError: "I can't reach the server. Is the backend running?",
    genericError: "Something went wrong. Try again.",
    noServer: "I don't have a server to answer you here.",
    micUnsupported: "Your browser won't let me use the microphone. Type to me below.",
    micDenied: "I don't have permission to use your microphone. You can allow it from the padlock in the address bar, or type to me below.",
    micFailed: "I couldn't use the microphone.",
    sttFailed: "I couldn't understand the audio. Try again or type to me.",
    heardNothing: "I didn't hear anything. Shall we try again?",
    // Dragging
    dragLabel: "Move the assistant (arrow keys to move, Home to go back to the corner)",
    // Tour, for sections without data-aiko
    sectionFallback: "Here's {title}.",
    // Language switch
    languageChanged: "Okay! I'll speak English now.",
    languageAlready: "I'm already speaking English!",
  },
  es: {
    greeting: "¡Hola! Escríbeme abajo y platicamos.",
    hideReply: "¡Va! Aquí abajo me encuentras 👋",
    backText: "¡Ya volví!",
    tourIntro: "¡Te enseño la página!",
    noSections: "No encontré secciones para explicarte.",
    loading: "Cargando avatar…",
    loadError: "No se pudo cargar el avatar",
    hideButton: "Ocultar a la asistente",
    showButton: "Mostrar a la asistente",
    placeholder: "Escríbele algo a la asistente…",
    listening: "Te escucho… click en el micrófono para enviar",
    chatLabel: "Chat con la asistente",
    messageLabel: "Mensaje",
    send: "Enviar",
    micLabel: "Hablar por micrófono",
    micStop: "Detener y enviar",
    micTitle: "Click para hablar, click otra vez para enviar",
    audioOnLabel: "Audio activado: desactivar voz",
    audioOffLabel: "Audio desactivado: activar voz",
    audioOnTitle: "Voz activada",
    audioOffTitle: "Voz desactivada (globos de texto)",
    networkError: "No puedo conectarme con el servidor. ¿Está corriendo el backend?",
    genericError: "Algo salió mal. Intenta otra vez.",
    noServer: "Aquí no tengo un servidor para responderte.",
    micUnsupported: "Tu navegador no me deja usar el micrófono. Escríbeme abajo.",
    micDenied: "No tengo permiso para usar tu micrófono. Puedes activarlo en el candado de la barra de direcciones, o escribirme abajo.",
    micFailed: "No pude usar el micrófono.",
    sttFailed: "No pude entender el audio. Intenta otra vez o escríbeme.",
    heardNothing: "No escuché nada. ¿Lo intentamos otra vez?",
    dragLabel: "Mover a la asistente (flechas para mover, Inicio para volver a la esquina)",
    sectionFallback: "Aquí está {title}.",
    languageChanged: "¡Va! Ahora te hablo en español.",
    languageAlready: "¡Ya te estoy hablando en español!",
  },
};

/** Base STRINGS with a page's overrides ({ en?: {...}, es?: {...} }) on top. */
export function mergeStrings(overrides = {}) {
  return Object.fromEntries(LANGUAGES.map((lang) => [lang, { ...STRINGS[lang], ...overrides?.[lang] }]));
}

/** Text for `key` in `lang` with {name} placeholders filled in. Falls back to English. */
export function t(strings, lang, key, vars = {}) {
  const text = strings?.[lang]?.[key] ?? strings?.en?.[key] ?? STRINGS.en[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (match, name) => (name in vars ? String(vars[name]) : match));
}

/** "en", "es", or null if `value` isn't one of them ("en-US" → "en", "es_MX" → "es"). */
export function matchLang(value) {
  const base = String(value ?? "").trim().toLowerCase().split(/[-_]/)[0];
  return LANGUAGES.includes(base) ? base : null;
}

/** Like matchLang, but anything unknown becomes DEFAULT_LANG. */
export function resolveLang(value) {
  return matchLang(value) ?? DEFAULT_LANG;
}
