// Scans elements marked with data-ai-id and runs actions in a queue.

/** Parts of the assistant itself: never offered to the AI. */
export const ASSISTANT_SELECTOR = ".aia-root, .aia-bubbles, .aia-chatbar, .aia-debug";

/** List of elements the assistant can touch, to send to /api/chat. */
export function scanElements(root = document) {
  return [...root.querySelectorAll("[data-ai-id]")]
    .filter((el) => !el.closest(ASSISTANT_SELECTOR))
    .map((el) => ({
      id: el.dataset.aiId,
      label: el.dataset.aiLabel || el.getAttribute("aria-label") || el.textContent.trim().slice(0, 60) || el.dataset.aiId,
      tag: el.tagName.toLowerCase(),
      visible: isUsable(el) && isInViewport(el),
    }));
}

/** The element exists, is displayed and is not inside a closed <dialog>. */
export function isUsable(el) {
  if (!el.isConnected) return false;
  const dialog = el.closest("dialog");
  if (dialog && !dialog.open && dialog !== el) return false;
  if (el.tagName === "DIALOG") return el.open;
  return el.getClientRects().length > 0;
}

export function isInViewport(el, margin = 0) {
  const r = el.getBoundingClientRect();
  return r.bottom > margin && r.top < window.innerHeight - margin && r.right > 0 && r.left < window.innerWidth;
}

/** Looks up by data-ai-id and, if there is none, by data-aiko-id (sections from sections.js). */
export function findElement(id) {
  const key = CSS.escape(id);
  return document.querySelector(`[data-ai-id="${key}"]`) || document.querySelector(`[data-aiko-id="${key}"]`);
}

/**
 * Action queue: they run one after another.
 * @param {object} handlers  { click_element(el), point_at(el), scroll_to(el), tour_section(el, action) } that return promises
 */
export function createActionQueue(handlers) {
  let chain = Promise.resolve();
  let generation = 0; // cancel() increments it: steps from an old generation are skipped

  function run(actions = []) {
    const results = [];
    const gen = generation;
    for (const action of actions) {
      chain = chain.then(async () => {
        if (gen !== generation) {
          results.push({ action, ok: false, cancelled: true });
          return;
        }
        const handler = handlers[action.name];
        const el = action.args?.id ? findElement(action.args.id) : null;
        // The browser validates again: the id must exist and be usable.
        if (!handler || !el || !isUsable(el)) {
          console.warn("[assistant] action ignored", action);
          results.push({ action, ok: false });
          return;
        }
        try {
          await handler(el, action);
          results.push({ action, ok: true });
        } catch (error) {
          console.error("[assistant] action failed", action, error);
          results.push({ action, ok: false });
        }
      });
    }
    return chain.then(() => results);
  }

  /** Skips the pending actions (the one running finishes on its own). */
  function cancel() {
    generation++;
  }

  return { run, cancel };
}
