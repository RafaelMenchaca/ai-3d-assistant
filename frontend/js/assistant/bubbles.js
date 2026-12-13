// Globos de diálogo estilo cómic/manga que siguen la cabeza del avatar.
// Variantes: "normal", "thought" (nube con burbujitas) y "shout" (bordes en pico).

const MAX_BUBBLES = 2;
const TYPE_MS = 28; // velocidad de la máquina de escribir (ms por letra)
const SVG_NS = "http://www.w3.org/2000/svg";

/** Polígono en estrella para el globo de grito (en %). */
function burstPolygon(points = 22) {
  const coords = [];
  for (let i = 0; i < points * 2; i++) {
    const angle = (i / (points * 2)) * Math.PI * 2;
    const r = i % 2 === 0 ? 50 : 41 + (i % 4 === 1 ? 2 : 0);
    coords.push(`${(50 + r * Math.cos(angle)).toFixed(1)}% ${(50 + r * Math.sin(angle)).toFixed(1)}%`);
  }
  return `polygon(${coords.join(", ")})`;
}
const BURST = burstPolygon();

export function createBubbles({ avatar, reducedMotion = false }) {
  const layer = document.createElement("div");
  layer.className = "aia-bubbles";
  const live = document.createElement("div");
  live.className = "aia-visually-hidden";
  live.setAttribute("aria-live", "polite");
  document.body.append(layer, live);

  /** @type {Array<ReturnType<typeof makeBubble>>} */
  let bubbles = [];
  let raf = 0;

  function makeBubble(text, variant) {
    const el = document.createElement("div");
    el.className = `aia-bubble aia-bubble--${variant}`;
    const body = document.createElement("div");
    body.className = "aia-bubble-body";
    if (variant === "shout") body.style.clipPath = BURST;
    const textEl = document.createElement("span");
    textEl.className = "aia-bubble-text";
    body.append(textEl);
    const tail = document.createElementNS(SVG_NS, "svg");
    tail.setAttribute("class", "aia-bubble-tail");
    tail.setAttribute("aria-hidden", "true");
    el.append(tail, body);
    layer.append(el);

    const bubble = {
      el,
      body,
      textEl,
      tail,
      variant,
      text,
      typing: null,
      closeTimer: 0,
      closed: false,
      resolveDone: null,
      done: null,
    };
    bubble.done = new Promise((resolve) => (bubble.resolveDone = resolve));
    el.addEventListener("click", () => {
      if (bubble.typing) finishTyping(bubble);
      else close(bubble);
    });
    return bubble;
  }

  function finishTyping(bubble) {
    clearInterval(bubble.typing);
    bubble.typing = null;
    bubble.textEl.textContent = bubble.text;
    bubble.resolveDone();
  }

  function typeText(bubble) {
    if (reducedMotion) {
      finishTyping(bubble);
      return;
    }
    // El texto completo ocupa su lugar desde el inicio (la parte pendiente es invisible),
    // así el globo no cambia de tamaño mientras se escribe.
    const chars = [...bubble.text];
    const shown = document.createElement("span");
    const hidden = document.createElement("span");
    hidden.className = "aia-bubble-pending";
    hidden.textContent = bubble.text;
    bubble.textEl.replaceChildren(shown, hidden);
    let i = 0;
    bubble.typing = setInterval(() => {
      i++;
      shown.textContent = chars.slice(0, i).join("");
      hidden.textContent = chars.slice(i).join("");
      if (i >= chars.length) finishTyping(bubble);
    }, TYPE_MS);
  }

  function close(bubble) {
    if (bubble.closed) return;
    bubble.closed = true;
    clearInterval(bubble.typing);
    clearTimeout(bubble.closeTimer);
    bubble.resolveDone();
    bubble.el.classList.add("is-leaving");
    setTimeout(() => bubble.el.remove(), 250);
    bubbles = bubbles.filter((b) => b !== bubble);
  }

  /** Coloca los globos junto a la cabeza; el más nuevo abajo con su cola, el anterior encima. */
  function layout() {
    const head = avatar.headPoint();
    const w = avatar.size.width * avatar.scale;
    const side = head.x > window.innerWidth / 2 ? "left" : "right";
    const tip = {
      x: head.x + (side === "left" ? -w * 0.28 : w * 0.28),
      y: head.y + w * 0.12,
    };
    let bottomLimit = null;
    for (let i = bubbles.length - 1; i >= 0; i--) {
      const bubble = bubbles[i];
      const isNewest = i === bubbles.length - 1;
      const rect = bubble.el.getBoundingClientRect();
      const bw = rect.width;
      const bh = rect.height;
      let left = side === "left" ? tip.x - bw - 18 : tip.x + 18;
      let top = (bottomLimit ?? tip.y - 46) - bh;
      left = Math.min(Math.max(8, left), window.innerWidth - bw - 8);
      top = Math.max(8, top);
      bubble.el.style.transform = `translate3d(${left.toFixed(1)}px, ${top.toFixed(1)}px, 0)`;
      bottomLimit = top - 10;
      drawTail(bubble, isNewest ? { x: tip.x - left, y: tip.y - top } : null, bw, bh);
    }
  }

  function drawTail(bubble, tipLocal, bw, bh) {
    const svg = bubble.tail;
    svg.setAttribute("width", String(Math.ceil(bw)));
    svg.setAttribute("height", String(Math.ceil(bh)));
    const key = tipLocal ? `${Math.round(tipLocal.x)},${Math.round(tipLocal.y)},${Math.round(bw)},${Math.round(bh)}` : "none";
    if (svg.dataset.key === key) return;
    svg.dataset.key = key;
    svg.replaceChildren();
    if (!tipLocal) return;
    const baseX = Math.min(Math.max(tipLocal.x, bw * 0.25), bw * 0.75);
    const baseY = bh * (bubble.variant === "shout" ? 0.78 : 0.85);
    if (bubble.variant === "thought") {
      [0.35, 0.65, 0.92].forEach((t, i) => {
        const c = document.createElementNS(SVG_NS, "circle");
        c.setAttribute("cx", String(baseX + (tipLocal.x - baseX) * t));
        c.setAttribute("cy", String(bh + (tipLocal.y - bh) * t));
        c.setAttribute("r", String([11, 7, 4.5][i]));
        svg.append(c);
      });
      return;
    }
    const spread = bubble.variant === "shout" ? 12 : 15;
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute(
      "d",
      `M ${baseX - spread} ${baseY} Q ${baseX} ${baseY + (tipLocal.y - baseY) * 0.4} ${tipLocal.x} ${tipLocal.y} ` +
        `Q ${baseX + spread * 0.4} ${baseY + (tipLocal.y - baseY) * 0.35} ${baseX + spread} ${baseY} Z`
    );
    svg.append(path);
  }

  // Mientras haya globos, se recolocan cada frame (siguen al avatar al moverse o hacer scroll).
  function tick() {
    if (!bubbles.length) {
      raf = 0;
      return;
    }
    layout();
    raf = requestAnimationFrame(tick);
  }
  const ensureLoop = () => {
    if (!raf) raf = requestAnimationFrame(tick);
  };

  /**
   * Muestra un globo. Devuelve { done, close }: `done` se resuelve al terminar de escribir.
   */
  function show(text, { variant = "normal", typewriter = true, autoClose = true } = {}) {
    while (bubbles.length >= MAX_BUBBLES) close(bubbles[0]);
    const bubble = makeBubble(text, variant);
    bubbles.push(bubble);
    if (variant !== "thought") live.textContent = text;
    if (typewriter) typeText(bubble);
    else finishTyping(bubble);
    layout();
    ensureLoop();
    if (autoClose) {
      bubble.done.then(() => {
        const readTime = Math.min(12000, 3500 + text.length * 45);
        bubble.closeTimer = setTimeout(() => close(bubble), readTime);
      });
    }
    return { done: bubble.done, close: () => close(bubble), element: bubble.el };
  }

  /** Globo de pensamiento con puntitos mientras se espera la respuesta. */
  function thinking() {
    const handle = show("", { variant: "thought", typewriter: false, autoClose: false });
    handle.element.querySelector(".aia-bubble-text").innerHTML =
      '<span class="aia-dots" aria-label="Pensando"><i></i><i></i><i></i></span>';
    layout();
    return handle;
  }

  return {
    show,
    thinking,
    clear: () => [...bubbles].forEach(close),
    destroy() {
      cancelAnimationFrame(raf);
      bubbles.forEach((b) => clearInterval(b.typing));
      layer.remove();
      live.remove();
    },
  };
}
