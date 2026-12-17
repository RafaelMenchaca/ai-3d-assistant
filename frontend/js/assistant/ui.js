// Chat bar fixed at the bottom.

export function createChatBar({
  onSubmit,
  onMic,
  onToggleAudio,
  audioOn = false,
  placeholder = "Escríbele algo a la asistente…",
}) {
  const form = document.createElement("form");
  form.className = "aia-chatbar";
  form.setAttribute("aria-label", "Chat con la asistente");
  form.innerHTML = `
    <button class="aia-chatbar-icon" type="button" data-audio aria-pressed="false"></button>
    <input class="aia-chatbar-input" type="text" name="message" autocomplete="off"
           maxlength="500" placeholder="${placeholder}" aria-label="Mensaje" />
    <button class="aia-chatbar-icon" type="button" data-mic aria-label="Hablar por micrófono" title="Click para hablar, click otra vez para enviar">
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.9V21h2v-3.1a7 7 0 0 0 6-6.9z"/></svg>
    </button>
    <button class="aia-chatbar-send" type="submit" aria-label="Enviar">
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M3.4 20.4 21 12 3.4 3.6 3.3 10l12.6 2-12.6 2z"/></svg>
    </button>
  `;
  document.body.append(form);
  const input = form.querySelector("input");
  const button = form.querySelector(".aia-chatbar-send");
  const audioButton = form.querySelector("[data-audio]");
  const micButton = form.querySelector("[data-mic]");

  function renderAudio(on) {
    audioButton.setAttribute("aria-pressed", String(on));
    audioButton.setAttribute("aria-label", on ? "Audio activado: desactivar voz" : "Audio desactivado: activar voz");
    audioButton.title = on ? "Voz activada" : "Voz desactivada (globos de texto)";
    audioButton.textContent = on ? "🔊" : "🔇";
  }
  renderAudio(audioOn);
  audioButton.addEventListener("click", () => {
    const on = audioButton.getAttribute("aria-pressed") !== "true";
    renderAudio(on);
    onToggleAudio?.(on);
  });
  micButton.addEventListener("click", () => onMic?.());
  if (!onMic) micButton.hidden = true;
  if (!onToggleAudio) audioButton.hidden = true;

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text || form.classList.contains("is-busy")) return;
    input.value = "";
    onSubmit(text);
  });

  return {
    element: form,
    setRecording(recording) {
      form.classList.toggle("is-recording", recording);
      micButton.setAttribute("aria-label", recording ? "Detener y enviar" : "Hablar por micrófono");
      input.placeholder = recording ? "Te escucho… click en el micrófono para enviar" : placeholder;
    },
    /** Updates the 🔇/🔊 button (without notifying onToggleAudio). */
    setAudio: renderAudio,
    setBusy(busy) {
      form.classList.toggle("is-busy", busy);
      button.disabled = busy;
      micButton.disabled = busy;
      if (!busy) input.focus({ preventScroll: true });
    },
    get height() {
      return form.getBoundingClientRect().height;
    },
    destroy() {
      form.remove();
    },
  };
}
