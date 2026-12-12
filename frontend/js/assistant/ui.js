// Barra de chat fija abajo.

export function createChatBar({ onSubmit, placeholder = "Escríbele algo a la asistente…" }) {
  const form = document.createElement("form");
  form.className = "aia-chatbar";
  form.setAttribute("aria-label", "Chat con la asistente");
  form.innerHTML = `
    <input class="aia-chatbar-input" type="text" name="message" autocomplete="off"
           maxlength="500" placeholder="${placeholder}" aria-label="Mensaje" />
    <button class="aia-chatbar-send" type="submit" aria-label="Enviar">
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M3.4 20.4 21 12 3.4 3.6 3.3 10l12.6 2-12.6 2z"/></svg>
    </button>
  `;
  document.body.append(form);
  const input = form.querySelector("input");
  const button = form.querySelector("button");

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text || form.classList.contains("is-busy")) return;
    input.value = "";
    onSubmit(text);
  });

  return {
    element: form,
    setBusy(busy) {
      form.classList.toggle("is-busy", busy);
      button.disabled = busy;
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
