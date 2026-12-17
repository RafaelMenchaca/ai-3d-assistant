// Animation for "tapping" page elements: go, point, tap and come back.
import { isInViewport, isUsable } from "./actions.js";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Waits for a smooth scroll to finish (or a maximum time). */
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

/**
 * @param {object} opts
 * @param {(x: number, y: number) => { x: number, y: number }} [opts.clamp]  limit for the feet
 *   (only used by presentSection, so the tour doesn't take her off the screen)
 */
export function createPointer({ avatar, reducedMotion = false, onBusyChange, clamp }) {
  const behavior = reducedMotion ? "auto" : "smooth";

  async function bringIntoView(el, block = "center") {
    if (isInViewport(el, 80)) return;
    el.scrollIntoView({ behavior, block, inline: "nearest" });
    await waitForScrollEnd();
  }

  /** Moves the avatar so her fingertip lands on the center of the element. */
  function approach(el) {
    return approachPoint(() => center(el));
  }

  /** Same as approach, but toward a point recalculated every frame (and with an optional limit). */
  async function approachPoint(getPoint, limit) {
    const target = getPoint();
    const facing = target.x < avatar.position.x ? "left" : "right";
    avatar.face(facing);
    avatar.isHome = false;
    await avatar.moveTo(0, 0, {
      duration: reducedMotion ? 0 : 850,
      // The destination is recalculated every frame in case the page moves.
      follow: () => {
        const c = getPoint();
        const feet = avatar.feetForHandAt(c.x, c.y, facing);
        return limit ? limit(feet.x, feet.y) : feet;
      },
    });
  }

  /**
   * Tour: brings the section to the top of the screen, walks to its heading, highlights it and points at it.
   * Returns a function that removes the highlight.
   */
  async function presentSection(el) {
    onBusyChange?.(true);
    try {
      const fits = el.getBoundingClientRect().height <= window.innerHeight * 0.85;
      el.scrollIntoView({ behavior, block: fits ? "center" : "start", inline: "nearest" });
      await waitForScrollEnd(2000);
      // The first visible h1–h3 inside; if there is none, a point at the top left of the section.
      const heading = [...el.querySelectorAll("h1, h2, h3")].find(
        (h) => isUsable(h) && isInViewport(h, 40) && getComputedStyle(h).opacity !== "0"
      );
      const spot = heading
        ? () => center(heading)
        : () => {
            const r = el.getBoundingClientRect();
            return { x: r.left + r.width * 0.25, y: Math.max(r.top, 0) + 80 };
          };
      await approachPoint(spot, clamp);
      el.classList.add("aia-touring");
      await avatar.play("point");
    } finally {
      onBusyChange?.(false);
    }
    return () => el.classList.remove("aia-touring");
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

      // Tap: the real click happens on the contact frame.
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
      doClick(); // in case the contact frame was never shown (background tab)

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

  return { pointAt, clickElement, scrollTo, presentSection };
}
