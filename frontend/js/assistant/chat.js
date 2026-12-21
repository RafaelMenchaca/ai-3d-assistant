// /api/chat client with history in memory and in sessionStorage.

const STORAGE_KEY = "aia-chat-history";
const MAX_STORED = 30;

/**
 * @param {object} opts
 * @param {string|null} opts.apiBase
 * @param {(key: string) => string} opts.t  text in the current language, for the friendly errors
 */
export function createChat({ apiBase, t }) {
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
   * Sends a user message and returns { text, emotion, actions }.
   * If it fails, throws an Error with `friendly` = friendly text for the bubble.
   */
  async function send(text, { pageElements = [], pageSections = [], lang } = {}) {
    history.push({ role: "user", content: text });
    save();
    let res;
    try {
      res = await fetch(`${apiBase}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history, pageElements, pageSections, lang }),
      });
    } catch {
      history.pop();
      save();
      throw Object.assign(new Error("network"), { friendly: t("networkError") });
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      history.pop();
      save();
      throw Object.assign(new Error(data.error || `HTTP ${res.status}`), {
        friendly: data.message || t("genericError"),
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
