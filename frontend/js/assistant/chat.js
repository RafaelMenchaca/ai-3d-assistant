// Cliente de /api/chat con historial en memoria y en sessionStorage.

const STORAGE_KEY = "aia-chat-history";
const MAX_STORED = 30;

export function createChat({ apiBase }) {
  let history = [];
  try {
    history = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || "[]");
  } catch {
    history = [];
  }

  const save = () => {
    history = history.slice(-MAX_STORED);
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(history));
  };

  /**
   * Envía un mensaje del usuario y devuelve { text, emotion, actions }.
   * Si falla, lanza un Error con `friendly` = texto amable para el globo.
   */
  async function send(text, { pageElements = [], pageSections = [] } = {}) {
    history.push({ role: "user", content: text });
    save();
    let res;
    try {
      res = await fetch(`${apiBase}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history, pageElements, pageSections }),
      });
    } catch {
      history.pop();
      save();
      throw Object.assign(new Error("network"), {
        friendly: "No puedo conectarme con el servidor. ¿Está corriendo el backend?",
      });
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      history.pop();
      save();
      throw Object.assign(new Error(data.error || `HTTP ${res.status}`), {
        friendly: data.message || "Algo salió mal. Intenta otra vez.",
        code: data.error,
      });
    }
    history.push({ role: "assistant", content: data.text });
    save();
    return { text: data.text, emotion: data.emotion || "neutral", actions: data.actions || [] };
  }

  return {
    send,
    get history() {
      return [...history];
    },
    clear() {
      history = [];
      save();
    },
  };
}
