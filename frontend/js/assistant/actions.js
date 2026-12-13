// Escaneo de elementos marcados con data-ai-id y ejecución de acciones en cola.

/** Lista de elementos que la asistente puede tocar, para enviar a /api/chat. */
export function scanElements(root = document) {
  return [...root.querySelectorAll("[data-ai-id]")]
    .filter((el) => !el.closest(".aia-root, .aia-bubbles, .aia-chatbar, .aia-debug"))
    .map((el) => ({
      id: el.dataset.aiId,
      label: el.dataset.aiLabel || el.getAttribute("aria-label") || el.textContent.trim().slice(0, 60) || el.dataset.aiId,
      tag: el.tagName.toLowerCase(),
      visible: isUsable(el) && isInViewport(el),
    }));
}

/** El elemento existe, se muestra y no está dentro de un <dialog> cerrado. */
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

export function findElement(id) {
  return document.querySelector(`[data-ai-id="${CSS.escape(id)}"]`);
}

/**
 * Cola de acciones: se ejecutan una tras otra.
 * @param {object} handlers  { click_element(el), point_at(el), scroll_to(el) } que devuelven promesas
 */
export function createActionQueue(handlers) {
  let chain = Promise.resolve();

  function run(actions = []) {
    const results = [];
    for (const action of actions) {
      chain = chain.then(async () => {
        const handler = handlers[action.name];
        const el = action.args?.id ? findElement(action.args.id) : null;
        // El navegador valida otra vez: el id debe existir y poder usarse.
        if (!handler || !el || !isUsable(el)) {
          console.warn("[assistant] acción ignorada", action);
          results.push({ action, ok: false });
          return;
        }
        try {
          await handler(el, action);
          results.push({ action, ok: true });
        } catch (error) {
          console.error("[assistant] la acción falló", action, error);
          results.push({ action, ok: false });
        }
      });
    }
    return chain.then(() => results);
  }

  return { run };
}
