// Chat bar fixed at the bottom.

/**
 * @param {object} opts
 * @param {(key: string) => string} opts.t  text in the current language (see i18n.js)
 */
export function createChatBar({ onSubmit, onMic, onToggleAudio, audioOn = false, t }) {
  const form = document.createElement("form");
  form.className = "aia-chatbar";
  form.innerHTML = `
    <button class="aia-chatbar-icon" type="button" data-audio aria-pressed="false"></button>
    <input class="aia-chatbar-input" type="text" name="message" autocomplete="off" maxlength="500" />
    <button class="aia-chatbar-icon" type="button" data-mic>
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.9V21h2v-3.1a7 7 0 0 0 6-6.9z"/></svg>
    </button>
    <button class="aia-chatbar-send" type="submit">
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M3.4 20.4 21 12 3.4 3.6 3.3 10l12.6 2-12.6 2z"/></svg>
    </button>
  `;
  document.body.append(form);
  const input = form.querySelector("input");
  const button = form.querySelector(".aia-chatbar-send");
  const audioButton = form.querySelector("[data-audio]");
  const micButton = form.querySelector("[data-mic]");
  let recording = false;

  function renderAudio(on) {
    audioButton.setAttribute("aria-pressed", String(on));
    audioButton.setAttribute("aria-label", t(on ? "audioOnLabel" : "audioOffLabel"));
    audioButton.title = t(on ? "audioOnTitle" : "audioOffTitle");
    audioButton.textContent = on ? "🔊" : "🔇";
  }

  /** Puts every label in the current language, without touching what was typed or the focus. */
  function updateText() {
    form.setAttribute("aria-label", t("chatLabel"));
    input.setAttribute("aria-label", t("messageLabel"));
    input.placeholder = t(recording ? "listening" : "placeholder");
    micButton.setAttribute("aria-label", t(recording ? "micStop" : "micLabel"));
    micButton.title = t("micTitle");
    button.setAttribute("aria-label", t("send"));
    renderAudio(audioButton.getAttribute("aria-pressed") === "true");
  }

  renderAudio(audioOn);
  updateText();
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
    setRecording(value) {
      recording = value;
      form.classList.toggle("is-recording", recording);
      updateText();
    },
    /** Updates the 🔇/🔊 button (without notifying onToggleAudio). */
    setAudio: renderAudio,
    /** Re-reads every text after a language change. */
    updateText,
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
