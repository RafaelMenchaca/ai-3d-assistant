// The landing's own texts in English (the HTML default) and Spanish.
// index.html marks what gets translated:
//   data-i18n="key"                       → replaces textContent
//   data-i18n-html="key"                  → replaces innerHTML (only these strings, never user text)
//   data-i18n-attr="attr:key; attr:key"   → sets attributes (aria-label, title, placeholder, data-aiko, data-ask…)
// The assistant's own texts (chat bar, greeting…) live in js/assistant/i18n.js.

export const PAGE_STRINGS = {
  en: {
    "meta.title": "Aiko · AI anime assistant",
    "meta.description":
      "Aiko is an anime assistant who lives on your web page: she chats, points, clicks for you and gives you a tour. Made with plain HTML, CSS and JavaScript.",
    "meta.ogDescription": "An anime assistant who lives on your page: she chats, points, clicks and gives you a tour.",

    "nav.label": "Sections",
    "nav.features": "Features",
    "nav.playground": "Try it",
    "nav.how": "How it works",
    "nav.projects": "Projects",
    "nav.about": "About me",
    "nav.skills": "Skills",
    "lang.label": "Language button (English / Español)",
    // Written in the language it switches to, so whoever needs it can read it.
    "lang.switch": "Cambiar a español",

    "home.label": "Home",
    "home.aiko": "The front page: here you can ask me for a tour, change the theme, see a surprise or open the contact window.",
    "home.lead": "An anime assistant who lives on your page: she chats, points, clicks and gives you a tour.",
    "home.tour": "Give me a tour",
    "home.hint": "Type to her below or tap a button.",
    "theme.label": "Change theme button",
    "theme.text": "Change theme",
    "surprise.label": "Show surprise button",
    "surprise.text": "Show surprise",
    "contact.label": "Contact button",
    "contact.text": "Contact",

    "features.label": "What she can do section",
    "features.aiko": "Everything I can do. Each card has a button to see it live.",
    "features.title": "What she can do",
    "features.lead": "Tap “Try it” and Aiko really does it, right here.",
    try: "Try it",
    "bubble.title": "Chat in bubbles",
    "bubble.text": "She replies in comic bubbles that type themselves letter by letter and follow her wherever she goes.",
    "bubble.try": "Try it: chat in bubbles",
    "voice.title": "Talk out loud",
    "voice.text": "She speaks out loud, moves her mouth and shows subtitles. Turn it off with the 🔊 button on the bar.",
    "voice.try": "Try it: talk out loud",
    "language.title": "Speaks two languages",
    "language.text": "English and Spanish, and the whole page switches with her. Use the EN / ES button up top or just ask her.",
    "language.try": "Try it: switch language",
    "click.title": "Click for you",
    "click.text": "She walks up to a button and taps it. The click is real: here it changes the page's theme.",
    "click.try": "Try it: click for you",
    "point.title": "Point at things",
    "point.text": "Can't find something? She goes there, points at it and highlights it without touching it.",
    "point.try": "Try it: point at things",
    "scroll.title": "Take you to a section",
    "scroll.text": "Tell her where you want to go and she scrolls the page for you. Here she takes you to Skills.",
    "scroll.try": "Try it: take you to a section",
    "tour.title": "Guided tour",
    "tour.text": "She visits each section and explains it. Press Escape to stop it whenever you want.",
    "tour.try": "Try it: guided tour",
    "spin.title": "Spin 360°",
    "spin.text": "She steps onto the stage, grows and turns all the way around as you scroll.",
    "spin.try": "Try it: spin 360 degrees",
    "hide.title": "Move her and hide her",
    "hide.text": "Drag her wherever you like; double-click sends her back to her corner. The “–” hides her.",
    "hide.try": "Try it: hide her and show her again",

    "story.label": "360 showcase section",
    "story.title": "360° showcase",
    "story.aiko": "Here I spin around when you scroll; I look 3D, but I'm made of frames.",
    "story.kicker": "Scroll to spin",
    "story.caption0": "Hi, I'm Aiko",
    "story.caption1": "I'm made of frames",
    "story.caption2": "But I look 3D",

    "playground.label": "Try it section",
    "playground.aiko": "Ready-made phrases to try me out: tap one, or type whatever you want in the bar below.",
    "playground.title": "Try it",
    "playground.lead": "Tap a phrase or type your own in the bar below.",
    "chip.whatsHere": "What's here?",
    "chip.theme": "Change the theme",
    "chip.surprise": "Show the surprise",
    "chip.skills": "Take me to skills",
    "chip.who": "Who are you?",
    "chip.hide": "Hide",
    "chip.language": "Speak Spanish",

    "how.label": "How it works section",
    "how.aiko": "How I'm made on the inside, and the code to put me on another page.",
    "how.title": "How it works",
    "how.frames.title": "2D that looks 3D",
    "how.frames.text": "It's a sequence of frames in a <code>&lt;canvas&gt;</code>, with tilt, shadow and scale based on distance.",
    "how.key.title": "The key never leaves the server",
    "how.key.text": "The AI goes through its own backend. Your key never reaches the browser.",
    "how.actions.title": "Validated actions",
    "how.actions.text":
      "She only touches what you mark with <code>data-ai-id</code>, and the browser checks that it exists and can be used.",
    "how.tour.title": "Tours without scraping",
    "how.tour.text": "She reads the <code>data-aiko</code> attributes on this same page. The HTML is never sent.",
    "how.lang.title": "Bilingual",
    "how.lang.text":
      "English by default, Spanish too: the EN / ES button up top switches the page and Aiko, or just tell her “speak Spanish”.",
    "how.snippetTitle": "Put her on your page",
    "how.snippetLabel": "Code example",
    "snippet.label": "Contact button",
    "snippet.text": "Contact",

    "projects.label": "Projects section",
    "projects.aiko": "Portfolio projects. The first one is me; the others are examples.",
    "projects.title": "Projects",
    "projects.aiko.title": "Aiko, an assistant for web pages",
    "projects.aiko.text": "An animated canvas character that chats, taps buttons and explains the page. Plain JavaScript and Node.js.",
    "projects.aiko.link": "See Aiko's code",
    "projects.sample1.title": "Sample project",
    "projects.sample1.text": "This is where you say what problem it solves, who it's for and what it's made with.",
    "projects.sample2.title": "Another sample project",
    "projects.sample2.text": "This is where you say what you achieved and what you learned along the way.",

    "about.label": "About me section",
    "about.aiko": "This is where the person who made this page introduces themselves.",
    "about.title": "About me",
    "about.text": "Sample text: a short introduction goes here, what kind of projects I like and what I'm working on.",

    "skills.label": "Skills section",
    "skills.aiko": "The skills used to make me: JavaScript, Node.js, canvas, AI and design.",
    "skills.title": "Skills",
    "skills.lead": "What was used to build Aiko.",
    "skills.ai": "AI",
    "skills.design": "Design",

    "footer.made": "Made with plain HTML, CSS and JS.",
    "footer.github": "Code on GitHub",
    "footer.debug": "Debug mode",
    "surprise.banner": "🎉 Surprise!",

    "contact.window": "Contact window",
    "contact.title": "Contact",
    "contact.note": "Sample window: the message isn't sent anywhere yet.",
    "contact.message": "Your message",
    "contact.placeholder": "Type something…",
    "contact.close": "Close",
    "contact.closeLabel": "Close contact button",

    // Backend status (main.js)
    "api.checking": "API: checking…",
    "api.title": "Backend status",
    "api.ok": "API: connected ({provider})",
    "api.offline": "Demo mode (no server)",
    "api.offlineTitle": "Aiko replies with scripted phrases, no real AI.",
    "api.down": "Demo mode (server off)",
    "api.downTitle": "{url}/health doesn't respond: Aiko uses scripted phrases, no real AI.",

    // Demo phrases (main.js)
    "demo.bubble": "This is how I chat! My bubbles look like a comic and type themselves letter by letter.",
    "demo.voice": "Now you can hear me! And my subtitles show up down here.",
  },

  es: {
    "meta.title": "Aiko · Asistente anime con IA",
    "meta.description":
      "Aiko es una asistente anime que vive en tu página web: platica, señala, hace click por ti y te da un recorrido. Hecha con HTML, CSS y JavaScript puro.",
    "meta.ogDescription": "Una asistente anime que vive en tu página: platica, señala, hace click y te da un recorrido.",

    "nav.label": "Secciones",
    "nav.features": "Qué hace",
    "nav.playground": "Pruébala",
    "nav.how": "Cómo funciona",
    "nav.projects": "Proyectos",
    "nav.about": "Sobre mí",
    "nav.skills": "Habilidades",
    "lang.label": "Botón de idioma (English / Español)",
    "lang.switch": "Switch to English",

    "home.label": "Inicio",
    "home.aiko": "La portada: aquí puedes pedirme un tour, cambiar el tema, ver una sorpresa o abrir el contacto.",
    "home.lead": "Una asistente anime que vive en tu página: platica, señala, hace click y te da un recorrido.",
    "home.tour": "Dame un tour",
    "home.hint": "Escríbele abajo o tócale un botón.",
    "theme.label": "Botón Cambiar tema",
    "theme.text": "Cambiar tema",
    "surprise.label": "Botón Mostrar sorpresa",
    "surprise.text": "Mostrar sorpresa",
    "contact.label": "Botón de contacto",
    "contact.text": "Contacto",

    "features.label": "Sección Qué sabe hacer",
    "features.aiko": "Todo lo que sé hacer. Cada tarjeta tiene un botón para verlo en vivo.",
    "features.title": "Qué sabe hacer",
    "features.lead": "Toca “Pruébalo” y Aiko lo hace de verdad, aquí mismo.",
    try: "Pruébalo",
    "bubble.title": "Platicar en globos",
    "bubble.text": "Responde en globos de cómic que se escriben letra por letra y la siguen a donde va.",
    "bubble.try": "Pruébalo: platicar en globos",
    "voice.title": "Hablar con voz",
    "voice.text": "Habla en voz alta, mueve la boca y muestra subtítulos. Se apaga con el botón 🔊 de la barra.",
    "voice.try": "Pruébalo: hablar con voz",
    "language.title": "Habla dos idiomas",
    "language.text": "Inglés y español, y toda la página cambia con ella. Usa el botón EN / ES de arriba o pídeselo.",
    "language.try": "Pruébalo: cambiar de idioma",
    "click.title": "Hacer click por ti",
    "click.text": "Camina hasta un botón y lo toca. El click es real: aquí cambia el tema de la página.",
    "click.try": "Pruébalo: hacer click por ti",
    "point.title": "Señalar cosas",
    "point.text": "¿No encuentras algo? Va hasta ahí, lo señala y lo resalta sin tocarlo.",
    "point.try": "Pruébalo: señalar cosas",
    "scroll.title": "Llevarte a una sección",
    "scroll.text": "Le dices a dónde quieres ir y mueve la página por ti. Aquí te lleva a Habilidades.",
    "scroll.try": "Pruébalo: llevarte a una sección",
    "tour.title": "Recorrido guiado",
    "tour.text": "Visita cada sección y te la explica. Con Escape lo cortas cuando quieras.",
    "tour.try": "Pruébalo: recorrido guiado",
    "spin.title": "Girar 360°",
    "spin.text": "Sube al escenario, crece y da la vuelta completa al ritmo de tu scroll.",
    "spin.try": "Pruébalo: girar 360 grados",
    "hide.title": "Moverla y ocultarla",
    "hide.text": "Arrástrala a donde quieras; con doble click regresa a su esquina. Con el “–” se oculta.",
    "hide.try": "Pruébalo: ocultarla y volver a mostrarla",

    "story.label": "Sección de presentación 360",
    "story.title": "Presentación 360°",
    "story.aiko": "Aquí giro conmigo misma cuando haces scroll; parezco 3D, pero estoy hecha de frames.",
    "story.kicker": "Scroll para girar",
    "story.caption0": "Hola, soy Aiko",
    "story.caption1": "Estoy hecha de frames",
    "story.caption2": "Pero parezco 3D",

    "playground.label": "Sección Pruébala",
    "playground.aiko": "Frases listas para probarme: toca una, o escríbeme lo que quieras en la barra de abajo.",
    "playground.title": "Pruébala",
    "playground.lead": "Toca una frase o escribe la tuya en la barra de abajo.",
    "chip.whatsHere": "¿Qué hay aquí?",
    "chip.theme": "Cambia el tema",
    "chip.surprise": "Muestra la sorpresa",
    "chip.skills": "Llévame a habilidades",
    "chip.who": "¿Quién eres?",
    "chip.hide": "Ocúltate",
    "chip.language": "Háblame en inglés",

    "how.label": "Sección Cómo funciona",
    "how.aiko": "Cómo estoy hecha por dentro, y el código para ponerme en otra página.",
    "how.title": "Cómo funciona",
    "how.frames.title": "2D que parece 3D",
    "how.frames.text":
      "Es una secuencia de frames en un <code>&lt;canvas&gt;</code>, con inclinación, sombra y escala según la distancia.",
    "how.key.title": "La clave no sale del servidor",
    "how.key.text": "La IA pasa por un backend propio. Tu clave nunca llega al navegador.",
    "how.actions.title": "Acciones validadas",
    "how.actions.text": "Solo toca lo que marcas con <code>data-ai-id</code>, y el navegador revisa que exista y se pueda usar.",
    "how.tour.title": "Recorrido sin scraping",
    "how.tour.text": "Lee los <code>data-aiko</code> de esta misma página. El HTML nunca se envía.",
    "how.lang.title": "Bilingüe",
    "how.lang.text":
      "Inglés por defecto y también español: el botón EN / ES de arriba cambia la página y a Aiko, o dile “háblame en inglés”.",
    "how.snippetTitle": "Ponla en tu página",
    "how.snippetLabel": "Código de ejemplo",
    "snippet.label": "Botón de contacto",
    "snippet.text": "Contacto",

    "projects.label": "Sección de proyectos",
    "projects.aiko": "Proyectos del portafolio. El primero soy yo; los otros son de ejemplo.",
    "projects.title": "Proyectos",
    "projects.aiko.title": "Aiko, asistente para páginas web",
    "projects.aiko.text":
      "Personaje animado en canvas que conversa, toca botones y explica la página. JavaScript puro y Node.js.",
    "projects.aiko.link": "Ver el código de Aiko",
    "projects.sample1.title": "Proyecto de ejemplo",
    "projects.sample1.text": "Aquí va qué problema resuelve, para quién es y con qué está hecho.",
    "projects.sample2.title": "Otro proyecto de ejemplo",
    "projects.sample2.text": "Aquí va el resultado que lograste y lo que aprendiste al hacerlo.",

    "about.label": "Sección sobre mí",
    "about.aiko": "Aquí va la presentación de quien hizo esta página.",
    "about.title": "Sobre mí",
    "about.text":
      "Texto de ejemplo: aquí va una presentación corta, qué tipo de proyectos me gustan y en qué estoy trabajando.",

    "skills.label": "Sección de habilidades",
    "skills.aiko": "Las habilidades que se usaron para hacerme: JavaScript, Node.js, canvas, IA y diseño.",
    "skills.title": "Habilidades",
    "skills.lead": "Lo que se usó para construir a Aiko.",
    "skills.ai": "IA",
    "skills.design": "Diseño",

    "footer.made": "Hecho con HTML, CSS y JS puro.",
    "footer.github": "Código en GitHub",
    "footer.debug": "Modo debug",
    "surprise.banner": "🎉 ¡Sorpresa!",

    "contact.window": "Ventana de contacto",
    "contact.title": "Contacto",
    "contact.note": "Ventana de ejemplo: el mensaje todavía no se envía a ningún lado.",
    "contact.message": "Tu mensaje",
    "contact.placeholder": "Escribe algo…",
    "contact.close": "Cerrar",
    "contact.closeLabel": "Botón Cerrar contacto",

    "api.checking": "API: comprobando…",
    "api.title": "Estado del backend",
    "api.ok": "API: conectada ({provider})",
    "api.offline": "Modo demo (sin servidor)",
    "api.offlineTitle": "Aiko responde con frases programadas, sin IA real.",
    "api.down": "Modo demo (servidor apagado)",
    "api.downTitle": "No responde {url}/health: Aiko usa frases programadas, sin IA real.",

    "demo.bubble": "¡Así platico! Mis globos parecen de cómic y se escriben letra por letra.",
    "demo.voice": "¡Ahora me escuchas! Y aquí abajo salen mis subtítulos.",
  },
};

const pick = (lang) => (lang in PAGE_STRINGS ? lang : "en");

/** Page text for `key` in `lang`, with {name} placeholders filled in. Missing keys return null. */
export function pageText(lang, key, vars = {}) {
  const text = PAGE_STRINGS[pick(lang)][key];
  if (text === undefined) return null;
  return text.replace(/\{(\w+)\}/g, (match, name) => (name in vars ? String(vars[name]) : match));
}

/** Text for `key`, or null with a warning, so a missing key keeps whatever the HTML already had. */
function lookup(lang, key) {
  const text = pageText(lang, key);
  if (text === null) console.warn(`[page-strings] missing key "${key}" (${lang})`);
  return text;
}

/** Puts every marked text on the page, plus <html lang>, the title and the meta description, in `lang`. */
export function applyPageLanguage(lang, root = document) {
  lang = pick(lang);
  for (const el of root.querySelectorAll("[data-i18n]")) {
    const text = lookup(lang, el.dataset.i18n);
    if (text !== null) el.textContent = text;
  }
  for (const el of root.querySelectorAll("[data-i18n-html]")) {
    const html = lookup(lang, el.dataset.i18nHtml);
    if (html !== null) el.innerHTML = html;
  }
  for (const el of root.querySelectorAll("[data-i18n-attr]")) {
    for (const pair of el.dataset.i18nAttr.split(";")) {
      const [attr, key] = pair.split(":").map((part) => part.trim());
      if (!attr || !key) continue;
      const text = lookup(lang, key);
      if (text !== null) el.setAttribute(attr, text);
    }
  }

  document.documentElement.lang = lang;
  const title = lookup(lang, "meta.title");
  if (title !== null) document.title = title;
  const meta = {
    'meta[name="description"]': "meta.description",
    'meta[property="og:title"]': "meta.title",
    'meta[property="og:description"]': "meta.ogDescription",
  };
  for (const [selector, key] of Object.entries(meta)) {
    const el = document.querySelector(selector);
    const text = lookup(lang, key);
    if (el && text !== null) el.content = text;
  }
}
