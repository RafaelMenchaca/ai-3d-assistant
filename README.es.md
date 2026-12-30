> 🇺🇸 [English](README.md) · 🇲🇽 Español

# AI 3D Assistant

Una asistente de IA que vive en una página web. Es un personaje 2D estilo anime que **parece 3D**: está hecho con secuencias de imágenes dibujadas en `<canvas>`, se inclina con el mouse, gira con el scroll como en las páginas de producto de Apple y, si le pides "cambia el tema", camina hasta el botón, lo señala, lo toca y el botón se activa de verdad.

- 💬 Conversa con IA (OpenAI por defecto, cambiable).
- 🗯️ Responde en globos de cómic/manga, o 🔊 en voz alta con lip-sync y subtítulos.
- 🎤 Puedes hablarle por micrófono.
- 👆 Toca botones, señala cosas y te lleva a secciones de la página.
- 🌐 Habla inglés (por defecto) y español, y cambia cuando se lo pides.
- 🔁 Reutilizable: una sola llamada a `createAssistant()` y atributos `data-ai-*` en tu HTML.

Proyecto personal de portafolio. Especificación completa por fases en [docs/SPEC.md](docs/SPEC.md).

---

## Índice

1. [Instalar y correr en local](#1-instalar-y-correr-en-local)
2. [Configurar `backend/.env`](#2-configurar-backendenv)
3. [Usar la página demo](#3-usar-la-página-demo)
4. [Cambiar la personalidad](#4-cambiar-la-personalidad)
5. [Poner tu propio personaje (frames reales)](#5-poner-tu-propio-personaje-frames-reales)
6. [Usarla en otro proyecto](#6-usarla-en-otro-proyecto)
7. [Cambiar de proveedor de IA](#7-cambiar-de-proveedor-de-ia)
8. [Estructura del proyecto](#8-estructura-del-proyecto)
9. [Problemas comunes](#9-problemas-comunes)
10. [Publicar como sitio estático (más adelante)](#10-publicar-como-sitio-estático-más-adelante)

---

## 1. Instalar y correr en local

Requisitos: **Node.js 22 o superior** (`node -v`) y Git. Funciona en Windows, macOS y Linux.

```bash
git clone https://github.com/RafaelMenchaca/ai-3d-assistant.git
cd ai-3d-assistant
npm install                                  # instala backend y frontend (npm workspaces)
cp backend/.env.example backend/.env         # Git Bash, macOS o Linux
# copy backend\.env.example backend\.env     # PowerShell o cmd
npm run dev                                  # backend :3000 y frontend :5173
```

Abre **http://localhost:5173**. En la cabecera debe decir "API: connected (openai)" (o `mock`; con la página en español, "API: conectada").

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Arranca backend y frontend juntos (Ctrl+C detiene los dos). |
| `npm run dev:backend` | Solo la API en http://localhost:3000. |
| `npm run dev:frontend` | Solo los archivos estáticos en http://localhost:5173. |
| `npm run check-frames` | Revisa las imágenes del avatar contra el manifest. |

El frontend también se puede servir con **Live Server** de VS Code: cualquier `localhost` está permitido en CORS.

## 2. Configurar `backend/.env`

La clave de IA vive **solo** en `backend/.env`; nunca llega al navegador y ese archivo no se sube a git.

| Variable | Para qué | Por defecto |
| --- | --- | --- |
| `OPENAI_API_KEY` | Tu clave de OpenAI. | (vacía) |
| `AI_PROVIDER` | `openai` para la IA real; `mock` para respuestas de prueba sin clave ni costo. | `openai` |
| `CHAT_MODEL` | Modelo de chat (Responses API, con function calling). | `gpt-6-luna` |
| `CHAT_REASONING` | `none` (más rápido), `low`, `medium`. | `none` |
| `CHAT_MAX_TOKENS` | Tope de tokens por respuesta. Si la página tiene secciones se usan por lo menos `700` (los pasos del recorrido ocupan más). | `300` |
| `TTS_MODEL` | Modelo de voz (Realtime API). `none` = usar siempre la voz gratis del navegador. | `gpt-realtime-2.1-mini` |
| `TTS_VOICE` | Voz de OpenAI: `marin`, `cedar`, `alloy`, `ash`, `ballad`, `coral`, `echo`, `sage`, `shimmer`, `verse`. | `marin` |
| `TTS_INSTRUCTIONS` | Estilo de la voz (opcional). Vacía: estilo alegre de anime en el idioma de la petición (inglés o español). Si tiene valor, reemplaza ese estilo en los dos idiomas; la regla de leer el texto palabra por palabra siempre se queda. | (vacía) |
| `STT_MODEL` | Micrófono (voz a texto). | `gpt-transcribe` |
| `RATE_LIMIT_PER_MINUTE` | Mensajes de chat por minuto por IP (la voz y el micrófono tienen el doble). | `20` |
| `PORT` | Puerto del backend. Si lo cambias, cambia también el `3000` de `frontend/js/config.js`. | `3000` |
| `CORS_ORIGINS` | Dominios extra permitidos (para cuando se despliegue). | (vacía) |

**Después de editar `.env`, reinicia `npm run dev`**: el modo `--watch` recarga el código, no el `.env`.

> ℹ️ La voz usa la **Realtime API** (WebSocket): OpenAI apaga los modelos de voz anteriores (`/v1/audio/speech`) el **6 de enero de 2027**. Si un `.env` viejo todavía tiene uno de ellos en `TTS_MODEL`, o en `TTS_VOICE` una voz que la Realtime API no tiene, el backend usa `gpt-realtime-2.1-mini` y `marin` y avisa una vez en la consola. Cada frase abre su propia conexión, que se cierra al tener el audio (o a los 20 segundos), y regresa como WAV.

## 3. Usar la página demo

La demo (`frontend/index.html`) es una landing de portafolio que presenta a Aiko, en **inglés con español como segundo idioma**. Secciones: Home (Inicio), What she can do (Qué sabe hacer), 360°, Try it (Pruébala), How it works (Cómo funciona), Projects (Proyectos), About me (Sobre mí) y Skills (Habilidades). Los textos de ejemplo que debes cambiar por los tuyos están marcados con `TODO` en el HTML (y viven en `frontend/js/demo/page-strings.js`, en los dos idiomas).

- **"Give me a tour" / "Dame un tour":** recorre las secciones y las explica, sin IA.
- **"Try it" / "Pruébalo":** cada tarjeta de "Qué sabe hacer" muestra esa función en vivo. Corre una a la vez: mientras Aiko está ocupada, los demás clicks se ignoran.
- **Frases sugeridas:** en la sección "Pruébala", cada una se manda como si la hubieras escrito. Siguen el idioma de la página; "Speak Spanish" / "Háblame en inglés" lo cambia.
- **Botón EN / ES** (cabecera): cambia la página y a Aiko juntas, y ella lo anuncia. Aiko también puede tocarlo ("toca el botón de idioma"). Si el idioma cambia por chat o por la IA, la página la sigue. La elección se recuerda (`localStorage` `"aia-lang"`).
- **`?lang=en` o `?lang=es`** en la URL: tiene prioridad sobre lo guardado (y se guarda). Mientras esté en la URL, se actualiza al cambiar de idioma, así que al recargar se conserva el nuevo.
- **Sin servidor:** si no hay backend, Aiko responde con frases programadas (`frontend/js/demo/local-brain.js`, entiende inglés y español), habla con la voz del navegador y la cabecera dice "Demo mode" ("Modo demo" en español). Para probarlo en local: http://localhost:5173/?offline (ahí tampoco aparece el micrófono).

Lo que puedes hacer con ella:

- **Chat:** escribe abajo. La asistente piensa (nube con puntitos), responde en un globo con efecto máquina de escribir y vuelve a reposo. Las respuestas con emoción `surprised` y las exclamaciones cortas ("¡Listo!", "Done!") salen en globo de grito.
- **Voz:** el botón 🔇/🔊 activa la voz (apagada por defecto, se recuerda). Con voz: habla, mueve la boca y muestra subtítulos; con la voz del servidor la boca sigue el volumen, con la del navegador se mueve palabra por palabra. Si la voz de OpenAI falla, usa la del navegador; si tampoco hay, vuelve a los globos.
- **Micrófono:** click en 🎤 para hablar, otro click para enviar.
- **Acciones:** "cambia el tema", "muestra la sorpresa", "abre contacto", "señala el botón de sorpresa", "llévame a proyectos". Si pides algo que no existe, te lo dice sin hacer nada.
- **Giro 360°:** baja hasta la sección 360°; la asistente va al escenario, crece y gira con el scroll.
- **Depuración:** http://localhost:5173/?debug muestra un panel para reproducir cada animación, girarla, moverla o hacer que toque cualquier punto. En la consola queda `assistant` (`assistant.say("Hola", { emotion: "happy" })`).

## 4. Cambiar la personalidad

Edita **`backend/src/persona.js`**: nombre (`Aiko`), tono y largo de las respuestas. El idioma de la respuesta viene de cada petición (`lang`, ver [Idiomas](#idiomas)). Mantén las respuestas cortas (2 o 3 frases) porque salen en globos. Reinicia el backend si no se recarga solo.

Emociones que la IA puede devolver: `neutral`, `happy` (celebra al terminar), `thinking`, `surprised` (globo de grito).

## 5. Poner tu propio personaje (frames reales)

Mientras no haya imágenes, la página dibuja un personaje placeholder. Para usar el tuyo:

1. Copia los frames en `frontend/avatar/frames/<animación>/<animación>_<NNNN>.webp`, numerados desde `0001`:

   ```
   frontend/avatar/frames/
     idle/idle_0001.webp … idle_0024.webp     respira, parpadea (loop)
     think/think_0001.webp … _0016            mano en la barbilla (loop)
     talk/talk_0001.webp … _0016              habla (loop)
     wave/wave_0001.webp … _0020              saludo (una vez)
     point/point_0001.webp … _0016            señala a la derecha; el último frame se mantiene
     tap/tap_0001.webp … _0010                toca con el dedo (una vez)
     happy/happy_0001.webp … _0016            celebra (una vez)
     turn/turn_0001.webp … _0060              giro de 360° (con el scroll)
   ```

2. Todas de **768 x 1024 px**, fondo transparente, personaje con los pies centrados abajo y en el mismo punto en todas.
3. Ajusta **`frontend/avatar/manifest.json`** si hace falta:
   - `"frames"`: cuántas imágenes tiene cada animación.
   - `"format"`: `"webp"` o `"png"`.
   - `"fps"`: velocidad (global o por animación).
   - `"handAnchor"`: posición en píxeles de la punta del dedo en el **último frame de `point`**. Es lo que hace que el dedo caiga justo sobre el botón.
   - `"contactFrame"` en `tap`: frame (desde 0) en el que el dedo toca y se hace el click real.
4. Corre `npm run check-frames`: te dice qué falta, qué sobra o qué tiene otro tamaño.

Puedes agregar una animación a la vez; las demás siguen con placeholder. Para señalar a la izquierda no hace falta arte extra: el canvas se voltea.

## 6. Usarla en otro proyecto

Copia estas carpetas a tu proyecto:

| Copia | Qué es |
| --- | --- |
| `frontend/js/assistant/` | El código de la asistente (módulos ES, sin build). |
| `frontend/css/assistant.css` | Sus estilos (todo con prefijo `aia-`). |
| `frontend/avatar/` | `manifest.json` y tus frames. |
| `backend/` | La API (proxy hacia la IA). Corre con `npm install` y `npm run dev` dentro de esa carpeta. |

Las fuentes de los globos (Bangers y Comic Neue) se cargan de Google Fonts; si no cargan, se usan fuentes parecidas del sistema.

En tu HTML:

```html
<link rel="stylesheet" href="css/assistant.css" />

<!-- Marca lo que la asistente puede tocar -->
<button data-ai-id="contact" data-ai-label="Botón de contacto">Contacto</button>
<section id="projects" data-ai-id="projects" data-ai-label="Sección de proyectos">…</section>

<div id="assistant"></div>

<script type="module">
  import { createAssistant } from "./js/assistant/index.js";

  const assistant = createAssistant({
    container: document.querySelector("#assistant"),
    manifestUrl: "avatar/manifest.json",
    apiBase: "http://localhost:3000/api",
  });
</script>
```

Hay un ejemplo completo y mínimo en [frontend/examples/minimal.html](frontend/examples/minimal.html) (con `npm run dev`: http://localhost:5173/examples/minimal.html).

### Opciones de `createAssistant`

| Opción | Tipo | Por defecto | Para qué |
| --- | --- | --- | --- |
| `container` | elemento | **obligatoria** | Dónde se monta el avatar. |
| `manifestUrl` | string | `"avatar/manifest.json"` | Manifest de los frames. |
| `apiBase` | string / `null` | `"/api"` | URL de la API. `null`: sin servidor (responde `localReply`, voz del navegador y sin micrófono). |
| `localReply` | función | — | "Cerebro local" sin IA: responde si `apiBase` es `null` o si no se puede conectar con el servidor (ver abajo). |
| `height` | número | 40% del alto, máx. 340 | Alto del avatar en px. |
| `chat` | boolean | `true` | Muestra la barra de chat. |
| `audioDefault` | boolean | `false` | Voz encendida la primera vez. |
| `greet` / `greeting` | boolean / string | `true` / según el idioma ("¡Hola! Escríbeme abajo y platicamos.") | Saludo al cargar. `greeting` lo reemplaza en todos los idiomas; para un saludo por idioma usa `strings`. |
| `lang` | `"en"` / `"es"` | lo elegido antes; si no, `"en"` | Idioma inicial (ver [Idiomas](#idiomas)). |
| `strings` | objeto | — | Sobrescribe sus textos por idioma: `{ en: { … }, es: { … } }` (claves de `js/assistant/i18n.js`). |
| `onLanguageChange` | función | — | Recibe `"en"`/`"es"` después de cada cambio de idioma, venga de donde venga. |
| `scrollSection` | elemento | — | Sección alta donde gira con el scroll (necesita un hijo `[data-aia-stage]` dentro de un contenedor `position: sticky`). |
| `onScrollProgress` | función | — | Recibe el progreso 0..1 del giro. |
| `onScrollActive` | función | — | Recibe `true` cuando sube al escenario del scroll y `false` cuando sale. |
| `draggable` | boolean | `true` | Se puede arrastrar (ver abajo). |
| `hideable` | boolean | `true` | Se puede ocultar con el botón "–" o diciéndole "ocúltate" (ver abajo). |
| `launcher` | boolean / elemento | `true` | Burbuja para volver a mostrarla. `false`: sin burbuja; un elemento: tu propio botón. |
| `onHiddenChange` | función | — | Recibe `true`/`false` al terminar de ocultarse o mostrarse. |
| `debug` | boolean | `false` | Panel de depuración. |

### Responder sin servidor (`localReply`)

`localReply(text, { pageElements, pageSections, lang })` devuelve lo mismo que `/api/chat`, `{ text, emotion, actions }`, o una promesa. `lang` es el idioma actual, en el que hay que responder. Las acciones se validan en el navegador igual que las de la IA.

```js
createAssistant({
  ...,
  apiBase: null,
  localReply: (text, { lang }) =>
    /contact/i.test(text)
      ? { text: lang === "es" ? "¡Claro, lo abro!" : "Sure, I'll open it!", emotion: "happy",
          actions: [{ name: "click_element", args: { id: "contact" } }] }
      : { text: lang === "es" ? "Pregúntame por el contacto." : "Ask me about the contact form.", emotion: "neutral", actions: [] },
});
```

Si hay `apiBase`, solo se usa cuando falla la conexión (no llega ninguna respuesta). Cualquier respuesta HTTP se muestra como error en el globo: las del servidor (clave inválida, límite de mensajes…) y también una página 502/503 del hosting. Hay un ejemplo completo en [frontend/js/demo/local-brain.js](frontend/js/demo/local-brain.js).

### Mover a la asistente

- **Arrastrar:** agárrala del cuerpo con el mouse o el dedo y suéltala donde quieras. Ese lugar pasa a ser su "casa": después de ir a tocar un botón regresa ahí, y se recuerda al recargar (`localStorage` `"aia-home"`).
- **Volver a la esquina:** doble click (o doble tap) sobre ella.
- **Teclado:** con Tab llegas a ella; las flechas la mueven 24 px (con Shift, 72 px) y la tecla Inicio la regresa a la esquina. Escape cancela un arrastre.
- No se puede agarrar mientras hace acciones en la página ni durante la sección de scroll.
- Siempre queda completa en pantalla y encima de la barra de chat.
- Para desactivarlo: `createAssistant({ ..., draggable: false })`.

### Ocultar a la asistente

- **Botón "–":** aparece arriba a la derecha de su cuerpo al pasar el mouse (o con Tab); en pantallas táctiles se ve siempre, más tenue.
- **Por chat o voz:** "ocúltate", "escóndete", "vete un rato", "desaparece" o "minimízate", o en inglés "hide", "go away", "disappear" o "minimize" (al inicio de un mensaje corto, para que "how do you hide a button?" no cuente). Se resuelve en el navegador: no llama a la IA.
- Se despide, se desvanece y deja una **burbuja** con su carita en la esquina inferior derecha. Al tocarla vuelve a su última casa y dice "¡Ya volví!" ("I'm back!" en inglés).
- Mientras está oculta no dibuja nada, calla la voz y apaga el micrófono; la barra de chat también se oculta.
- Se recuerda al recargar (`localStorage` `"aia-hidden"`).
- **Tu propio botón:** pásalo en `launcher`; se le pone `hidden` mientras ella está visible.

  ```js
  createAssistant({ ..., launcher: document.querySelector("#mi-boton") });
  // o sin botón y lo controlas tú:
  createAssistant({ ..., launcher: false });
  ```

- Para desactivarlo: `hideable: false` (sin botón, sin comando y sin burbuja).

### Explicar la página (recorrido)

Pregúntale "¿qué hay aquí?", "explícame la página" o "dame un tour". Recorre las secciones de arriba a abajo: hace scroll, camina hacia cada una, la señala, la resalta y la describe en un globo (o con voz si el audio está activo). Al final regresa a su casa.

Marca las secciones con `data-aiko` (la descripción que usará):

```html
<section id="about" data-aiko="Quién soy y qué me gusta hacer.">
  <h2>Sobre mí</h2>
</section>
<div data-aiko="Precios y planes" data-aiko-title="Planes">…</div>
<section data-aiko-skip>…esta no entra al recorrido…</section>
```

- **Título:** `data-aiko-title`, si no el primer `h1`–`h3` de adentro, si no `aria-label`, si no el `id`.
- **Respaldo:** los `<section>` sin `data-aiko` también cuentan si tienen título ("Aquí está {título}." / "Here's {title}.").
- No cuentan las secciones ocultas, las que tienen `data-aiko-skip` ni las que están dentro de otra sección marcada. Detecta hasta 10 secciones y visita máximo 8.
- **Cancelar:** Escape, ocultarla con el "–" (termina el paso actual y regresa) o `assistant.stopTour()`.
- **No es scraping:** solo lee el DOM de esta misma página y manda a la IA una lista corta (id, título, descripción, posición). Nunca manda el HTML.
- **Sin IA (cero tokens):** `assistant.tour()` usa las descripciones tal cual, sin llamar a `/api/chat`.

### Métodos

```js
await assistant.ready;                              // avatar cargado
assistant.say("Hola", { emotion: "happy" });        // decir algo (globo o voz)
await assistant.ask("¿qué puedes hacer?");          // preguntar a la IA
assistant.runActions([{ name: "click_element", args: { id: "contact" } }]);
assistant.play("wave");                             // reproducir una animación
assistant.setAudio(true);                           // activar la voz y actualizar el botón 🔇/🔊
assistant.busy;                                     // true si responde, hace acciones o da un recorrido
assistant.lang;                                     // idioma actual: "en" o "es"
await assistant.setLanguage("es", { announce: true }); // cambiar de idioma (ver Idiomas)
assistant.history;                                  // copia del historial del chat [{ role, content }]
await assistant.moveTo(300, 600);                   // caminar a x, y (pies); su casa no cambia
await assistant.goHome();                           // regresar caminando a su casa
assistant.setHome(200, 500);                        // nueva "casa" (pies en x, y de la ventana)
assistant.resetHome();                              // olvidar la casa y volver a la esquina
await assistant.hide();                             // ocultarla (resuelve al terminar la animación)
await assistant.show();                             // mostrarla otra vez
await assistant.toggle();                           // ocultar o mostrar
assistant.hidden;                                   // true si está oculta
await assistant.tour();                             // recorrido por las secciones, sin IA
assistant.stopTour();                               // cortar el recorrido y regresar a casa
assistant.destroy();                                // quitar todo de la página
```

Para la sección de giro con scroll:

```html
<section id="scroll-story" style="height: 300vh">
  <div style="position: sticky; top: 0; height: 100vh">
    <div data-aia-stage style="height: 75vh"></div>
  </div>
</section>
```

### Idiomas

La asistente habla **inglés** (`"en"`, por defecto) y **español** (`"es"`). Sus propios textos (saludo, barra de chat, botones, errores) están en `frontend/js/assistant/i18n.js`; el servidor responde en el idioma que pide cada petición.

**Idioma inicial:** la opción `lang` → el último elegido (`localStorage` `"aia-lang"`) → `"en"`.

```js
const assistant = createAssistant({
  ...,
  lang: "es",                                        // opcional
  strings: {                                         // opcional: sobrescribe cualquier texto, por idioma
    en: { greeting: "Welcome to my portfolio!" },
    es: { greeting: "¡Bienvenido a mi portafolio!" },
  },
  onLanguageChange: (lang) => traducirMiPagina(lang), // opcional: tu página la sigue
});

assistant.lang;                                      // "en"
await assistant.setLanguage("es", { announce: true }); // dice "¡Va! Ahora te hablo en español."
```

- `setLanguage(lang, { announce })` cambia la barra de chat, las etiquetas de sus botones, la voz y el micrófono, y lo que se manda al servidor, y guarda la elección. Resuelve `true` si el idioma cambió. Con `announce: true` lo dice en voz alta o en globo, pero solo si está libre (sin responder, sin hacer acciones, sin estar oculta).
- No traduce tu página: para eso está `onLanguageChange`. Se llama después de cada cambio: desde tu código, desde el chat o desde la IA.

**Pedírselo a Aiko:**

- **Comando rápido (en el navegador, sin IA, funciona también sin servidor):** "háblame en inglés", "cambia a español", "speak Spanish", "en español porfa" o solo "inglés". El idioma tiene que cerrar el mensaje, para que "¿cómo se dice hola en inglés?" no cuente. Si ya lo está hablando, te lo dice.
- **Con IA:** el servidor le da al modelo la herramienta `set_language`. Si lo pides con otras palabras ("prefiero leer esto en inglés"), el modelo la llama, la respuesta ya llega en el idioma nuevo y el navegador cambia antes de mostrarla.

**Traducir tu propia página:** la biblioteca no toca tu HTML. La demo lo hace con un patrón pequeño que puedes copiar ([frontend/js/demo/page-strings.js](frontend/js/demo/page-strings.js)):

```html
<h2 data-i18n="skills.title">Skills</h2>
<p data-i18n-html="how.text">Marked with <code>data-ai-id</code>.</p>
<section data-ai-id="about" data-aiko="Who made this page."
         data-i18n-attr="data-ai-label:about.label; data-aiko:about.aiko">…</section>
```

```js
import { applyPageLanguage } from "./js/demo/page-strings.js"; // PAGE_STRINGS = { en: {…}, es: {…} }

applyPageLanguage(lang); // antes de createAssistant, para que su primer escaneo lea los textos correctos
createAssistant({ ..., lang, onLanguageChange: applyPageLanguage });
```

- `data-i18n` reemplaza el texto, `data-i18n-html` el HTML de adentro (solo strings tuyos, nunca texto del usuario) y `data-i18n-attr` los atributos que indiques. Si falta una clave, se queda el texto del HTML y sale un aviso en la consola.
- **Traduce también lo que lee Aiko:** `data-aiko` es lo que dice en el recorrido sin IA, `data-ai-label` es cómo la IA (y el cerebro local) reconoce cada elemento y cómo lo nombra, y en la demo `data-ask` es la frase que manda cada chip de sugerencias. Si se quedan en un solo idioma, el recorrido y sus respuestas salen mezclados.
- Escribe el HTML en tu idioma por defecto: se lee bien sin JavaScript y para los buscadores.

**Agregar un tercer idioma** (por ejemplo `"fr"`):

1. `frontend/js/assistant/i18n.js`: agrégalo a `LANGUAGES` y un bloque `fr` en `STRINGS` con las mismas claves.
2. `frontend/js/assistant/voice.js`: sus voces femeninas en `FEMALE_VOICES`, su región preferida y el `utterance.lang` de la voz del navegador.
3. `frontend/js/assistant/index.js`: las palabras del comando rápido (`LANG_WORDS`, `LANG_NAME`) y su regla en `SHOUT` (el globo de grito necesita una por idioma).
4. `backend/src/i18n.js`: `LANGUAGES`, `LANGUAGE_NAMES` y un bloque `fr` en `MESSAGES`. La herramienta `set_language` toma su lista de `LANGUAGES`.
5. `backend/src/persona.js`: `LANGUAGE_RULE`, `EXAMPLE_TOOL`, `EXAMPLE_TOUR` y la línea "You can speak English and Spanish".
6. `backend/src/providers/openai.js` (`VOICE_STYLE`) y `mock.js` (`REPLIES`, `TEXTS`).
7. Tu página: su diccionario, y en la demo también `local-brain.js` y el botón EN / ES.

## 7. Cambiar de proveedor de IA

El frontend no sabe qué IA se usa: solo habla con `/api/chat`, `/api/tts` y `/api/stt`, y la respuesta siempre es `{ text, emotion, actions }`.

| Ruta | Cuerpo | Respuesta |
| --- | --- | --- |
| `POST /api/chat` | `{ messages, pageElements, pageSections, lang }` | `{ text, emotion, actions }` |
| `POST /api/tts` | `{ text, lang }` | `audio/wav` |
| `POST /api/stt?lang=es` | el audio grabado tal cual (`audio/webm`, `audio/ogg`, `audio/mp4`…), no multipart | `{ text }` |
| `GET /api/health` | — | `{ ok, provider, hasKey }` |

`lang` (`"en"` o `"es"`; cualquier otro valor cuenta como `"en"`) decide el idioma de la respuesta, el estilo de la voz, el idioma de la transcripción y el de los mensajes de error. `pageSections` es la lista corta de secciones (`id`, `title`, `description`, `top` en %, `visible`). Cuando la IA llama `tour_page`, el servidor responde acciones `{ name: "tour_section", args: { id, text } }` (máximo 8), que el navegador ejecuta una por una. Cuando llama `set_language`, la acción `{ name: "set_language", args: { lang } }` va primero.

Para agregar otro proveedor (Anthropic, Gemini, un modelo local…):

1. Crea `backend/src/providers/<nombre>.js` con tres funciones:

   ```js
   // Devuelve { text, emotion, calls: [{ name, args }] }; responde en `lang`
   export async function chat({ system, messages, tools, elements, sections, lang }) { … }
   // Devuelve { audio: Buffer, contentType } (cualquier tipo que el navegador reproduzca; el de OpenAI es audio/wav)
   export async function speak({ text, lang }) { … }
   // Devuelve { text }
   export async function transcribe({ audio, contentType, lang }) { … }
   ```

   `system` ya incluye las reglas de idioma y los elementos y secciones de la página; `elements` y `sections` llegan limpios, por si tu proveedor los necesita.

   Si tu proveedor no tiene voz o micrófono, lanza un error con `code: "not_implemented"`: el navegador usa su propia voz o te lo explica en un globo.
2. Regístralo en `backend/src/providers/index.js`.
3. Pon `AI_PROVIDER=<nombre>` en `backend/.env`.

`backend/src/providers/mock.js` es un ejemplo sencillo de proveedor (respuestas fijas y acciones por palabras clave). Las herramientas que la IA puede pedir están en `backend/src/tools.js`. En el proveedor de OpenAI, `speak()` delega en `openai-realtime-tts.js`: abre una sesión Realtime, le indica al modelo que lea el texto palabra por palabra (va como datos JSON, así una pregunta se lee y no se contesta), junta el audio PCM a 24 kHz y le pone un encabezado WAV.

## 8. Estructura del proyecto

```
ai-3d-assistant/
  package.json               workspaces y scripts (npm run dev, check-frames)
  scripts/dev.js             arranca backend y frontend; avisa si faltan dependencias
  scripts/check-frames.js    revisa los frames del avatar
  docs/SPEC.md               especificación por fases
  backend/                   API en Node.js + Express
    src/index.js             CORS, rutas /api y errores amables
    src/rateLimit.js         límite de peticiones por IP, en memoria
    src/i18n.js              idiomas y mensajes de la API (en, es)
    src/routes/chat.js       POST /api/chat
    src/routes/voice.js      POST /api/tts y POST /api/stt
    src/persona.js           personalidad (system prompt)
    src/tools.js             acciones para function calling
    src/providers/           openai.js, openai-realtime-tts.js (voz), mock.js, index.js
    .env.example
  frontend/                  HTML + CSS + JS puro, sin build
    index.html               página demo (landing)
    favicon.svg              ícono de la pestaña
    .nojekyll                para que GitHub Pages sirva los archivos tal cual
    examples/minimal.html    ejemplo mínimo para otro proyecto
    css/demo.css             estilos de la demo
    css/assistant.css        estilos de la asistente (prefijo aia-)
    js/main.js               arranca la asistente y los botones de la landing
    js/config.js             decide la URL de la API (o null: sin servidor)
    js/demo/local-brain.js   respuestas sin servidor ni IA
    js/demo/page-strings.js  textos de la landing en inglés y español
    js/assistant/
      index.js               createAssistant (API pública)
      i18n.js                sus textos en inglés y español
      avatar.js              reproductor de frames y máquina de estados
      frames.js              carga del manifest y de los frames
      placeholder.js         personaje dibujado mientras no hay frames
      depth.js               inclinación, sombra, escala y parallax
      drag.js                arrastrarla con mouse, dedo o teclado
      scroll.js              giro ligado al scroll
      sections.js            secciones data-aiko para el recorrido
      chat.js                cliente de /api/chat e historial
      bubbles.js             globos de cómic
      ui.js                  barra de chat, voz y micrófono
      actions.js             elementos data-ai-* y cola de acciones
      pointer.js             ir, señalar y tocar elementos
      voice.js               voz, lip-sync y micrófono
      debug.js               panel ?debug
    avatar/manifest.json
    avatar/frames/
    dev-server.js            servidor estático local sin dependencias
```

Rendimiento: el canvas solo se redibuja cuando cambia el frame; los frames reales se decodifican al tamaño de pantalla (no a 768 x 1024) y se cargan primero `idle` y `wave`, el resto cuando el navegador está libre (`turn` solo si hay sección de scroll). Con `prefers-reduced-motion` se desactivan la inclinación, el parallax, los desplazamientos animados y la máquina de escribir.

## 9. Problemas comunes

| Síntoma | Solución |
| --- | --- |
| "Demo mode (server off)" / "Modo demo (servidor apagado)" o `ERR_CONNECTION_REFUSED` | El backend no está corriendo; Aiko responde con frases programadas. Revisa la terminal de `npm run dev`. |
| `Cannot find package 'openai'` o "Missing backend dependencies" | Corre `npm install` en la raíz (después de cada `git pull` que agregue paquetes). |
| `EADDRINUSE` en 3000 o 5173 | Ya tienes otro `npm run dev` abierto. Ciérralo o usa esa ventana. |
| "I don't have my AI key yet. Put it in backend/.env (OPENAI_API_KEY) and restart the backend." | Pon `OPENAI_API_KEY` en `backend/.env` y reinicia. (Los mensajes de configuración siempre salen en inglés.) |
| "My AI key doesn't work. Check OPENAI_API_KEY in backend/.env." | La clave es inválida o fue revocada. |
| Habla en el idioma equivocado | Usa el botón EN / ES o dile "háblame en español". La elección se guarda en `localStorage` `"aia-lang"`; en la demo manda `?lang=` de la URL. |
| La voz suena robótica | Estás usando la voz del navegador: revisa `TTS_MODEL` y tu clave. |
| El micrófono no funciona | Da permiso en el candado de la barra de direcciones. Funciona en `localhost` o HTTPS. |
| No aparece la asistente | Está oculta: toca la burbuja de la esquina, o borra `aia-hidden` del `localStorage`. |
| No explica una sección | Revisa que tenga `data-aiko` (o sea un `<section>` con título), que no tenga `data-aiko-skip` y que no esté oculta. |
| 404 de frames en la consola | Normal mientras no haya frames reales: se usa el placeholder. |

## 10. Publicar como sitio estático (más adelante)

**Todavía no está publicado.** La carpeta `frontend/` ya está lista: no necesita build, sus rutas son relativas (funciona bajo una subcarpeta como `/ai-3d-assistant/`) y no contiene claves.

Qué cambia al publicarla sin backend:

- `apiBase` queda en `null` y la cabecera dice "Demo mode (no server)" ("Modo demo (sin servidor)" en español).
- Responde el cerebro local (`js/demo/local-brain.js`), sin IA real.
- Usa la voz del navegador y no muestra el micrófono.

Antes de publicar, reemplaza los `TODO` de `frontend/index.html` con tus datos.

### GitHub Pages

Elige una opción:

- **Rama `gh-pages`:** copia solo `frontend/` a esa rama y actívala en *Settings → Pages → Deploy from a branch* (`gh-pages`, carpeta `/ (root)`).

  ```bash
  git subtree push --prefix frontend origin gh-pages
  ```

- **GitHub Actions:** en *Settings → Pages* elige *GitHub Actions* y crea un workflow con las acciones oficiales `actions/upload-pages-artifact` (con `path: frontend`) y `actions/deploy-pages`. Este repo no incluye ese workflow.

La página quedaría en `https://<usuario>.github.io/ai-3d-assistant/`.

### Dominio propio

Sube el contenido de `frontend/` a cualquier hosting estático con HTTPS. Si usas GitHub Pages, escribe el dominio en *Settings → Pages → Custom domain* y configura el DNS que te indique.

### Conectar un backend después

1. Despliega `backend/` en un servidor con HTTPS y configura ahí sus variables (`OPENAI_API_KEY`, `AI_PROVIDER`…).
2. En `CORS_ORIGINS` pon el origen de la página, sin ruta: `https://<usuario>.github.io` o `https://tu-dominio.com`.
3. En el `<head>` de `frontend/index.html` agrega:

   ```html
   <meta name="aia-api-base" content="https://api.tu-dominio.com/api" />
   ```

Si ese backend se cae, la página sigue funcionando con el cerebro local.
