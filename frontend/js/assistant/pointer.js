// Animación de "tocar" elementos de la página: ir, señalar, tocar y volver.
import { isInViewport } from "./actions.js";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Espera a que termine un scroll suave (o un tiempo máximo). */
function waitForScrollEnd(timeout = 1500) {
  return new Promise((resolve) => {
    let last = window.scrollY;
    let still = 0;
    const start = performance.now();
    const check = () => {
      still = window.scrollY === last ? still + 1 : 0;
      last = window.scrollY;
      if (still > 6 || performance.now() - start > timeout) resolve();
      else requestAnimationFrame(check);
    };
    requestAnimationFrame(check);
  });
}

function center(el) {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

function ripple(x, y) {
  const dot = document.createElement("div");
  dot.className = "aia-ripple";
  dot.style.left = `${x}px`;
  dot.style.top = `${y}px`;
  document.body.append(dot);
  dot.addEventListener("animationend", () => dot.remove());
  setTimeout(() => dot.remove(), 1000);
}

export function createPointer({ avatar, reducedMotion = false, onBusyChange }) {
  const behavior = reducedMotion ? "auto" : "smooth";

  async function bringIntoView(el, block = "center") {
    if (isInViewport(el, 80)) return;
    el.scrollIntoView({ behavior, block, inline: "nearest" });
    await waitForScrollEnd();
  }

  /** Mueve al avatar para que la punta de su dedo quede sobre el centro del elemento. */
  async function approach(el) {
    const target = center(el);
    const facing = target.x < avatar.position.x ? "left" : "right";
    avatar.face(facing);
    avatar.isHome = false;
    await avatar.moveTo(0, 0, {
      duration: reducedMotion ? 0 : 850,
      // El destino se recalcula cada frame por si la página se mueve.
      follow: () => {
        const c = center(el);
        return avatar.feetForHandAt(c.x, c.y, facing);
      },
    });
  }

  async function pointAt(el) {
    onBusyChange?.(true);
    try {
      await bringIntoView(el);
      await approach(el);
      el.classList.add("aia-highlight");
      await avatar.play("point");
      await wait(1400);
      el.classList.remove("aia-highlight");
    } finally {
      onBusyChange?.(false);
    }
  }

  async function clickElement(el) {
    onBusyChange?.(true);
    try {
      await bringIntoView(el);
      await approach(el);
      el.classList.add("aia-highlight");
      await avatar.play("point");

      // Tap: en el frame de contacto se hace el click real.
      const contactFrame = avatar.animation("tap")?.contactFrame ?? 4;
      let clicked = false;
      const doClick = () => {
        if (clicked) return;
        clicked = true;
        const c = center(el);
        ripple(c.x, c.y);
        el.classList.add("aia-pressed");
        setTimeout(() => el.classList.remove("aia-pressed"), 180);
        el.click();
      };
      const off = avatar.on((event) => {
        if (event.type === "frame" && event.name === "tap" && event.frame >= contactFrame) doClick();
      });
      await avatar.play("tap");
      off();
      doClick(); // por si el frame de contacto no se vio (pestaña en segundo plano)

      el.classList.remove("aia-highlight");
      await avatar.play("happy");
    } finally {
      el.classList.remove("aia-highlight");
      onBusyChange?.(false);
    }
  }

  async function scrollTo(el) {
    onBusyChange?.(true);
    try {
      el.scrollIntoView({ behavior, block: "start" });
      await waitForScrollEnd(2000);
      el.classList.add("aia-highlight-section");
      setTimeout(() => el.classList.remove("aia-highlight-section"), 1200);
      await avatar.play("happy");
    } finally {
      onBusyChange?.(false);
    }
  }

  return { pointAt, clickElement, scrollTo };
}
