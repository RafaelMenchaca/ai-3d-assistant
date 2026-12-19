// "Apple product page" effect: the avatar's turn (turn animation) follows the scroll.
// While the section is on screen, the assistant goes to the stage, grows and turns;
// on leaving it she goes back to her corner.

const SMOOTHING = 0.14; // 0..1: higher = follows the scroll faster

/**
 * @param {object} opts
 * @param {import("./avatar.js").Avatar} opts.avatar
 * @param {HTMLElement} opts.section     tall section (for example 300vh) with a sticky container
 * @param {HTMLElement} [opts.stage]     area where the avatar is placed (by default, the center of the section)
 * @param {object} opts.depth            depth effects (for the zoom)
 * @param {() => Promise<void>} opts.goHome
 * @param {(progress: number) => void} [opts.onProgress]
 * @param {(active: boolean) => void} [opts.onActiveChange]
 */
export function createScrollStory({ avatar, section, stage, depth, goHome, onProgress, onActiveChange }) {
  let active = false;
  let target = 0;
  let current = 0;
  let raf = 0;
  let transition = Promise.resolve();
  let settled = false; // true when the avatar has reached the stage and must follow it
  let paused = false; // during actions (click, point) the section doesn't control the avatar

  /** 0..1 scroll progress within the section. */
  function readProgress() {
    const rect = section.getBoundingClientRect();
    const scrollable = rect.height - window.innerHeight;
    if (scrollable <= 0) return 0;
    return Math.min(1, Math.max(0, -rect.top / scrollable));
  }

  /** The section is "in charge" when its sticky part fills the screen. */
  function isInside() {
    const rect = section.getBoundingClientRect();
    const middle = window.innerHeight / 2;
    return rect.top <= middle && rect.bottom >= middle;
  }

  /** Center of the stage on screen (follows the stage while it moves with the scroll). */
  function stageSpot() {
    const el = stage || section;
    const box = el.getBoundingClientRect();
    // The stage's real height is used (not the visible part) so the size doesn't change.
    const height = Math.min(el.offsetHeight || box.height, window.innerHeight);
    const zoom = Math.min(1.6, Math.max(1, (height * 0.85) / avatar.size.height));
    return {
      x: box.left + box.width / 2,
      // Feet at half height + half avatar: the avatar is centered on the stage.
      y: box.top + box.height / 2 + (avatar.size.height * zoom * 0.95) / 2,
      zoom,
    };
  }

  function enter() {
    active = true;
    onActiveChange?.(true);
    avatar.isHome = false;
    current = target = readProgress();
    avatar.scrub(current);
    const spot = stageSpot();
    transition = transition.then(async () => {
      if (!active) return;
      avatar.face("right");
      await avatar.play("turn");
      await Promise.all([
        avatar.moveTo(spot.x, spot.y, { duration: 700, follow: () => stageSpot() }),
        depth.setZoom(spot.zoom),
      ]);
      if (active) {
        settled = true;
        followStage();
      }
    });
  }

  function leave() {
    active = false;
    settled = false;
    onActiveChange?.(false);
    transition = transition.then(async () => {
      if (active) return;
      await Promise.all([depth.setZoom(1), goHome()]);
      if (!active) avatar.play("idle");
    });
  }

  // Interpolation (lerp) so the turn doesn't jitter; stops on its own on arrival.
  function tick() {
    current += (target - current) * SMOOTHING;
    if (Math.abs(target - current) < 0.0005) current = target;
    avatar.scrub(current);
    onProgress?.(current);
    raf = current === target ? 0 : requestAnimationFrame(tick);
  }

  /** Keeps the avatar attached to the stage while the section scrolls. */
  function followStage() {
    if (!settled) return;
    const spot = stageSpot();
    avatar.setPosition(spot.x, spot.y);
  }

  function onScroll() {
    if (paused) return;
    const inside = isInside();
    if (inside && !active) enter();
    else if (!inside && active) leave();
    if (!active) return;
    followStage();
    target = readProgress();
    if (!raf) raf = requestAnimationFrame(tick);
  }

  function onResize() {
    if (!active) return;
    depth.setZoom(stageSpot().zoom, 0);
    followStage();
  }

  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onResize);
  // In case the page loads already inside the section.
  requestAnimationFrame(onScroll);

  return {
    get active() {
      return active;
    },
    /** Releases the avatar (no zoom) and stops controlling it until resume(). */
    async pause() {
      paused = true;
      cancelAnimationFrame(raf);
      raf = 0;
      if (active) {
        active = false;
        settled = false;
        onActiveChange?.(false);
        await transition;
        await depth.setZoom(1, 400);
      }
    },
    /** Follows the scroll again (if the section is on screen, the avatar goes back to the stage). */
    resume() {
      paused = false;
      onScroll();
    },
    destroy() {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
    },
  };
}
