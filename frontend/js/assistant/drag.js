// Drag the assistant with mouse, finger or keyboard.

const DRAG_THRESHOLD = 5; // px before treating it as a drag and not a click
const FACE_HYSTERESIS = 6; // px in the new direction before flipping her
const DOUBLE_TAP_MS = 320;
const KEY_STEP = 24;
const KEY_STEP_BIG = 72;

/**
 * @param {object} opts
 * @param {import("./avatar.js").Avatar} opts.avatar
 * @param {HTMLElement} opts.grabEl                 invisible area over the body
 * @param {() => boolean} opts.canDrag
 * @param {(x: number, y: number) => { x: number, y: number }} opts.clamp
 * @param {() => void} [opts.onGrab]
 * @param {(pos: { x: number, y: number }) => void} [opts.onMove]
 * @param {(pos: { x: number, y: number }, info: { source: "pointer" | "keyboard" | "cancel" }) => void} [opts.onDrop]
 * @param {() => void} [opts.onClick]
 * @param {() => void} [opts.onReset]   double click/tap or Home key
 * @param {(dragging: boolean) => void} [opts.onDragStateChange]
 * @param {string} [opts.label]                     aria-label of the grab area (createAssistant updates it on language change)
 */
export function createDrag({ avatar, grabEl, canDrag, clamp, onGrab, onMove, onDrop, onClick, onReset, onDragStateChange, label }) {
  grabEl.tabIndex = 0;
  grabEl.setAttribute("role", "button");
  if (label) grabEl.setAttribute("aria-label", label);

  let press = null; // { id, startX, startY, offsetX, offsetY, origin, dragging, anchorX }
  let lastTap = 0;

  function onPointerDown(event) {
    if (event.button !== 0 || press || !canDrag()) return;
    event.preventDefault();
    grabEl.setPointerCapture(event.pointerId);
    const { x, y } = avatar.position;
    press = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      offsetX: x - event.clientX, // pointer → feet offset, so she doesn't "jump"
      offsetY: y - event.clientY,
      origin: { x, y },
      originFacing: avatar.facing,
      dragging: false,
      anchorX: event.clientX,
    };
  }

  function startDragging() {
    press.dragging = true;
    avatar.stopMove();
    onDragStateChange?.(true);
    onGrab?.();
  }

  function onPointerMove(event) {
    if (!press || event.pointerId !== press.id) return;
    if (!press.dragging) {
      const moved = Math.hypot(event.clientX - press.startX, event.clientY - press.startY);
      if (moved < DRAG_THRESHOLD) return;
      startDragging();
    }
    // Flip according to the direction, with hysteresis so it doesn't flicker.
    const dx = event.clientX - press.anchorX;
    if (dx > FACE_HYSTERESIS) {
      avatar.face("right");
      press.anchorX = event.clientX;
    } else if (dx < -FACE_HYSTERESIS) {
      avatar.face("left");
      press.anchorX = event.clientX;
    } else if ((avatar.facing === "right" && dx > 0) || (avatar.facing === "left" && dx < 0)) {
      press.anchorX = event.clientX; // still going in the same direction: the anchor moves along with her
    }
    const pos = clamp(event.clientX + press.offsetX, event.clientY + press.offsetY);
    avatar.setPosition(pos.x, pos.y);
    onMove?.(pos);
  }

  function release(event) {
    if (grabEl.hasPointerCapture?.(event.pointerId)) grabEl.releasePointerCapture(event.pointerId);
  }

  function onPointerUp(event) {
    if (!press || event.pointerId !== press.id) return;
    const { dragging } = press;
    press = null;
    release(event);
    if (dragging) {
      onDragStateChange?.(false);
      onDrop?.({ ...avatar.position }, { source: "pointer" });
      return;
    }
    // Click without dragging: is it the second of a double click/tap?
    const now = performance.now();
    if (now - lastTap < DOUBLE_TAP_MS) {
      lastTap = 0;
      onReset?.();
    } else {
      lastTap = now;
      onClick?.();
    }
  }

  function onPointerCancel(event) {
    if (!press || event.pointerId !== press.id) return;
    const { dragging } = press;
    press = null;
    release(event);
    if (dragging) {
      onDragStateChange?.(false);
      onDrop?.({ ...avatar.position }, { source: "pointer" });
    }
  }

  /** Escape while dragging: goes back to where she was. */
  function cancelDrag() {
    if (!press) return;
    const { dragging, origin, originFacing, id } = press;
    press = null;
    if (grabEl.hasPointerCapture?.(id)) grabEl.releasePointerCapture(id);
    if (!dragging) return;
    avatar.setPosition(origin.x, origin.y);
    avatar.face(originFacing);
    onDragStateChange?.(false);
    onDrop?.({ ...origin }, { source: "cancel" });
  }

  function onWindowKeyDown(event) {
    if (event.key === "Escape" && press?.dragging) {
      event.preventDefault();
      cancelDrag();
    }
  }

  function onKeyDown(event) {
    if (event.key === "Home") {
      event.preventDefault();
      onReset?.();
      return;
    }
    const step = event.shiftKey ? KEY_STEP_BIG : KEY_STEP;
    const delta = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    }[event.key];
    if (!delta) return;
    event.preventDefault();
    if (press || !canDrag()) return;
    avatar.stopMove();
    if (delta[0]) avatar.face(delta[0] < 0 ? "left" : "right");
    const pos = clamp(avatar.position.x + delta[0], avatar.position.y + delta[1]);
    avatar.setPosition(pos.x, pos.y);
    onMove?.(pos);
    onDrop?.(pos, { source: "keyboard" });
  }

  grabEl.addEventListener("pointerdown", onPointerDown);
  grabEl.addEventListener("pointermove", onPointerMove);
  grabEl.addEventListener("pointerup", onPointerUp);
  grabEl.addEventListener("pointercancel", onPointerCancel);
  grabEl.addEventListener("lostpointercapture", onPointerCancel);
  grabEl.addEventListener("keydown", onKeyDown);
  window.addEventListener("keydown", onWindowKeyDown);

  return {
    get dragging() {
      return Boolean(press?.dragging);
    },
    cancel: cancelDrag,
    destroy() {
      cancelDrag();
      grabEl.removeEventListener("pointerdown", onPointerDown);
      grabEl.removeEventListener("pointermove", onPointerMove);
      grabEl.removeEventListener("pointerup", onPointerUp);
      grabEl.removeEventListener("pointercancel", onPointerCancel);
      grabEl.removeEventListener("lostpointercapture", onPointerCancel);
      grabEl.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keydown", onWindowKeyDown);
    },
  };
}
