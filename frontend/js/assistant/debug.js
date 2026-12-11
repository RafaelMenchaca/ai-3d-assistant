// Panel de depuración (solo con ?debug en la URL).

export function createDebugPanel({ avatar, manifest, frames, goHome }) {
  const panel = document.createElement("aside");
  panel.className = "aia-debug";
  panel.setAttribute("aria-label", "Panel de depuración del avatar");
  const names = Object.keys(manifest.animations);

  panel.innerHTML = `
    <strong>Avatar · debug</strong>
    <div class="aia-debug-row">${names
      .filter((n) => manifest.animations[n].mode !== "scrub")
      .map((n) => `<button type="button" data-anim="${n}">${n}</button>`)
      .join("")}</div>
    <label class="aia-debug-row">turn <input type="range" min="0" max="1" step="0.001" value="0" data-scrub /></label>
    <div class="aia-debug-row">
      <button type="button" data-face="left">◀ izquierda</button>
      <button type="button" data-face="right">derecha ▶</button>
    </div>
    <div class="aia-debug-row">
      <button type="button" data-mode="move">Mover a un click</button>
      <button type="button" data-mode="point">Tocar un click</button>
      <button type="button" data-home>Casa</button>
    </div>
    <div class="aia-debug-status" data-status></div>
    <div class="aia-debug-frames" data-frames></div>
  `;
  document.body.append(panel);

  const status = panel.querySelector("[data-status]");
  const framesInfo = panel.querySelector("[data-frames]");
  let clickMode = null;
  let fps = 0;
  let frameCount = 0;
  let lastFpsCheck = performance.now();

  const updateFramesInfo = () => {
    framesInfo.textContent = names
      .map((n) => `${n}: ${frames.isLoaded(n) ? (frames.hasRealFrames(n) ? "reales" : "placeholder") : "…"}`)
      .join(" · ");
  };

  const updateStatus = () => {
    const { x, y } = avatar.position;
    status.textContent = `estado: ${avatar.stateName} · frame ${(avatar.current?.frame ?? 0) + 1} · ${avatar.facing} · pies (${Math.round(x)}, ${Math.round(y)}) · ${fps} fps${clickMode ? " · haz click en la página" : ""}`;
  };

  const off = avatar.on((event) => {
    if (event.type === "frame") frameCount++;
    updateStatus();
  });

  const timer = setInterval(() => {
    const now = performance.now();
    fps = Math.round((frameCount * 1000) / (now - lastFpsCheck));
    frameCount = 0;
    lastFpsCheck = now;
    updateStatus();
    updateFramesInfo();
  }, 1000);

  panel.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.dataset.anim) avatar.play(button.dataset.anim);
    if (button.dataset.face) avatar.face(button.dataset.face);
    if (button.dataset.mode) {
      clickMode = button.dataset.mode;
      document.body.classList.add("aia-debug-picking");
    }
    if (button.hasAttribute("data-home")) {
      goHome().then(() => avatar.play("idle"));
    }
    updateStatus();
  });

  panel.querySelector("[data-scrub]").addEventListener("input", (event) => {
    if (avatar.stateName !== "turn") avatar.play("turn");
    avatar.scrub(Number(event.target.value));
  });

  // Click en la página mientras se elige un punto.
  const onPick = async (event) => {
    if (!clickMode || panel.contains(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
    const mode = clickMode;
    clickMode = null;
    document.body.classList.remove("aia-debug-picking");
    const { clientX: x, clientY: y } = event;
    avatar.isHome = false;
    showMarker(x, y);

    if (mode === "move") {
      avatar.face(x < avatar.position.x ? "left" : "right");
      await avatar.moveTo(x, y);
      avatar.play("idle");
      return;
    }
    // Señalar y tocar: el dedo debe quedar sobre el punto.
    const facing = x < avatar.position.x ? "left" : "right";
    avatar.face(facing);
    const feet = avatar.feetForHandAt(x, y, facing);
    await avatar.moveTo(feet.x, feet.y);
    await avatar.play("point");
    await avatar.play("tap");
    await avatar.play("happy");
  };
  document.addEventListener("click", onPick, true);

  function showMarker(x, y) {
    const marker = document.createElement("div");
    marker.className = "aia-debug-marker";
    marker.style.left = `${x}px`;
    marker.style.top = `${y}px`;
    document.body.append(marker);
    setTimeout(() => marker.remove(), 3000);
  }

  updateStatus();
  updateFramesInfo();

  return {
    destroy() {
      off();
      clearInterval(timer);
      document.removeEventListener("click", onPick, true);
      panel.remove();
    },
  };
}
