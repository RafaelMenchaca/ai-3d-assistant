> 🇺🇸 English · 🇲🇽 [Español](README.es.md)

# AI 3D Assistant

An AI assistant that lives on a web page. She is a 2D anime-style character who **looks 3D**: she is made of image sequences drawn on a `<canvas>`, tilts with the mouse, turns with the scroll like Apple's product pages and, if you ask "cambia el tema" (change the theme), walks to the button, points at it, taps it and the button really gets clicked.

- 💬 Chats using AI (OpenAI by default, swappable).
- 🗯️ Replies in comic/manga bubbles, or 🔊 out loud with lip-sync and subtitles.
- 🎤 You can talk to her through the microphone.
- 👆 Taps buttons, points at things and takes you to sections of the page.
- 🔁 Reusable: a single call to `createAssistant()` and `data-ai-*` attributes in your HTML.

Personal portfolio project. Full specification, by phases, in [docs/SPEC.md](docs/SPEC.md).

---

## Contents

1. [Install and run locally](#1-install-and-run-locally)
2. [Configure `backend/.env`](#2-configure-backendenv)
3. [Use the demo page](#3-use-the-demo-page)
4. [Change the personality](#4-change-the-personality)
5. [Add your own character (real frames)](#5-add-your-own-character-real-frames)
6. [Use it in another project](#6-use-it-in-another-project)
7. [Switch AI provider](#7-switch-ai-provider)
8. [Project structure](#8-project-structure)
9. [Common problems](#9-common-problems)
10. [Publish as a static site (later)](#10-publish-as-a-static-site-later)

---

## 1. Install and run locally

Requirements: **Node.js 22 or higher** (`node -v`) and Git. Works on Windows, macOS and Linux.

```bash
git clone https://github.com/RafaelMenchaca/ai-3d-assistant.git
cd ai-3d-assistant
npm install                                  # installs backend and frontend (npm workspaces)
cp backend/.env.example backend/.env         # Git Bash, macOS or Linux
# copy backend\.env.example backend\.env     # PowerShell or cmd
npm run dev                                  # backend :3000 and frontend :5173
```

Open **http://localhost:5173**. The header should say "API: conectada" (API: connected).

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts backend and frontend together (Ctrl+C stops both). |
| `npm run dev:backend` | Only the API at http://localhost:3000. |
| `npm run dev:frontend` | Only the static files at http://localhost:5173. |
| `npm run check-frames` | Checks the avatar images against the manifest. |

You can also serve the frontend with VS Code's **Live Server**: any `localhost` is allowed in CORS.

## 2. Configure `backend/.env`

The AI key lives **only** in `backend/.env`; it never reaches the browser, and that file is not pushed to git.

| Variable | What it's for | Default |
| --- | --- | --- |
| `OPENAI_API_KEY` | Your OpenAI key. | (empty) |
| `AI_PROVIDER` | `openai` for real AI; `mock` for test replies with no key and no cost. | `openai` |
| `CHAT_MODEL` | Chat model (Responses API, with function calling). | `gpt-6-luna` |
| `CHAT_REASONING` | `none` (fastest), `low`, `medium`. | `none` |
| `CHAT_MAX_TOKENS` | Token limit per reply. | `300` |
| `TTS_MODEL` | Voice. `none` = always use the free browser voice. | `gpt-4o-mini-tts` |
| `TTS_VOICE` | OpenAI voice: `marin`, `cedar`, `coral`, `nova`, `shimmer`… | `marin` |
| `TTS_INSTRUCTIONS` | Voice style (optional). | cheerful anime voice |
| `STT_MODEL` | Microphone (speech to text). | `gpt-transcribe` |
| `RATE_LIMIT_PER_MINUTE` | Chat messages per minute per IP (voice and microphone get twice as many). | `20` |
| `PORT` | Backend port. | `3000` |
| `CORS_ORIGINS` | Extra allowed domains (for when you deploy). | (empty) |

**After editing `.env`, restart `npm run dev`**: `--watch` mode reloads the code, not the `.env`.

> ⚠️ OpenAI shuts down `gpt-4o-mini-tts` on **January 6, 2027**. When that happens, the assistant switches to the browser voice on her own; to get the OpenAI voice back, `speak()` will have to be migrated to the Realtime API (see [section 7](#7-switch-ai-provider)).

## 3. Use the demo page

The demo (`frontend/index.html`) is a portfolio landing page that introduces Aiko. Sections: Inicio (Home), Qué sabe hacer (What she can do), 360°, Pruébala (Try her), Cómo funciona (How it works), Proyectos (Projects), Sobre mí (About me) and Habilidades (Skills). The sample texts you should replace with your own are marked with `TODO` in the HTML.

- **"Dame un tour" (Give me a tour):** goes through the sections and explains them, without AI.
- **"Pruébalo" (Try it):** each card in "Qué sabe hacer" shows that feature live. They run one at a time: while Aiko is busy, other clicks are ignored.
- **Suggested phrases:** in "Pruébala", each one is sent as if you had typed it.
- **Without a server:** if there is no backend, Aiko replies with scripted phrases (`frontend/js/demo/local-brain.js`), speaks with the browser voice and the header says "Modo demo" (Demo mode). To try it locally: http://localhost:5173/?offline (the microphone doesn't appear there either).

What you can do with her:

- **Chat:** type at the bottom. The assistant thinks (cloud with dots), replies in a bubble with a typewriter effect and goes back to idle. Surprises come out in a shout bubble.
- **Voice:** the 🔇/🔊 button turns the voice on (off by default, remembered). With voice on, she speaks, moves her mouth with the volume and shows subtitles. If the OpenAI voice fails, she uses the browser's; if there is none either, she goes back to bubbles.
- **Microphone:** click 🎤 to talk, click again to send.
- **Actions:** "cambia el tema" (change the theme), "muestra la sorpresa" (show the surprise), "abre contacto" (open contact), "señala el botón de sorpresa" (point at the surprise button), "llévame a proyectos" (take me to projects). If you ask for something that doesn't exist, she tells you and does nothing.
- **360° turn:** scroll down to the 360° section; the assistant goes to the stage, grows and turns with the scroll.
- **Debugging:** http://localhost:5173/?debug shows a panel to play each animation, turn her, move her or make her tap any point. `assistant` is available in the console (`assistant.say("Hola", { emotion: "happy" })`).

## 4. Change the personality

Edit **`backend/src/persona.js`**: name (`Aiko`), tone, language and reply length. Keep replies short (2 or 3 sentences) because they appear in bubbles. Restart the backend if it doesn't reload on its own.

Emotions the AI can return: `neutral`, `happy` (celebrates when done), `thinking`, `surprised` (shout bubble).

## 5. Add your own character (real frames)

While there are no images, the page draws a placeholder character. To use your own:

1. Copy the frames to `frontend/avatar/frames/<animation>/<animation>_<NNNN>.webp`, numbered from `0001`:

   ```
   frontend/avatar/frames/
     idle/idle_0001.webp … idle_0024.webp     breathes, blinks (loop)
     think/think_0001.webp … _0016            hand on chin (loop)
     talk/talk_0001.webp … _0016              talks (loop)
     wave/wave_0001.webp … _0020              greeting (once)
     point/point_0001.webp … _0016            points right; the last frame is held
     tap/tap_0001.webp … _0010                taps with her finger (once)
     happy/happy_0001.webp … _0016            celebrates (once)
     turn/turn_0001.webp … _0060              360° turn (with the scroll)
   ```

2. All of them **768 x 1024 px**, transparent background, with the character's feet centered at the bottom and at the same point in every image.
3. Adjust **`frontend/avatar/manifest.json`** if needed:
   - `"frames"`: how many images each animation has.
   - `"format"`: `"webp"` or `"png"`.
   - `"fps"`: speed (global or per animation).
   - `"handAnchor"`: position in pixels of the fingertip in the **last frame of `point`**. This is what makes the finger land right on the button.
   - `"contactFrame"` in `tap`: frame (from 0) where the finger touches and the real click happens.
4. Run `npm run check-frames`: it tells you what is missing, what is extra and what has a different size.

You can add one animation at a time; the rest keep using the placeholder. Pointing left needs no extra art: the canvas is flipped.

## 6. Use it in another project

Copy these folders to your project:

| Copy | What it is |
| --- | --- |
| `frontend/js/assistant/` | The assistant's code (ES modules, no build). |
| `frontend/css/assistant.css` | Her styles (everything prefixed with `aia-`). |
| `frontend/avatar/` | `manifest.json` and your frames. |
| `backend/` | The API (proxy to the AI). Run it with `npm install` and `npm run dev` inside that folder. |

In your HTML:

```html
<link rel="stylesheet" href="css/assistant.css" />

<!-- Mark what the assistant can tap -->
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

There is a complete, minimal example in [frontend/examples/minimal.html](frontend/examples/minimal.html) (with `npm run dev`: http://localhost:5173/examples/minimal.html).

### `createAssistant` options

| Option | Type | Default | What it's for |
| --- | --- | --- | --- |
| `container` | element | **required** | Where the avatar is mounted. |
| `manifestUrl` | string | `"avatar/manifest.json"` | Frames manifest. |
| `apiBase` | string / `null` | `"/api"` | API URL. `null`: no server (`localReply` answers, browser voice and no microphone). |
| `localReply` | function | — | "Local brain" without AI: replies if `apiBase` is `null` or if the server can't be reached (see below). |
| `height` | number | 40% of the height, max. 340 | Avatar height in px. |
| `chat` | boolean | `true` | Shows the chat bar. |
| `audioDefault` | boolean | `false` | Voice on the first time. |
| `greet` / `greeting` | boolean / string | `true` / "¡Hola! …" | Greeting on load. |
| `scrollSection` | element | — | Tall section where she turns with the scroll (needs a `[data-aia-stage]` child inside a `position: sticky` container). |
| `onScrollProgress` | function | — | Receives the turn's 0..1 progress. |
| `draggable` | boolean | `true` | Can be dragged (see below). |
| `hideable` | boolean | `true` | Can be hidden with the "–" button or with "ocúltate" (hide yourself) (see below). |
| `launcher` | boolean / element | `true` | Bubble to show her again. `false`: no bubble; an element: your own button. |
| `onHiddenChange` | function | — | Receives `true`/`false` when she finishes hiding or showing. |
| `debug` | boolean | `false` | Debug panel. |

### Reply without a server (`localReply`)

`localReply(text, { pageElements, pageSections })` returns the same as `/api/chat`, `{ text, emotion, actions }`, or a promise. The actions are validated in the browser just like the AI's.

```js
createAssistant({
  ...,
  apiBase: null,
  localReply: (text) =>
    /contacto/i.test(text)
      ? { text: "¡Claro, lo abro!", emotion: "happy", actions: [{ name: "click_element", args: { id: "contact" } }] }
      : { text: "Pregúntame por el contacto.", emotion: "neutral", actions: [] },
});
```

If there is an `apiBase`, it is only used when the connection fails; errors returned by the server (invalid key, message limit…) are shown as usual. There is a complete example in [frontend/js/demo/local-brain.js](frontend/js/demo/local-brain.js).

### Move the assistant

- **Drag:** grab her by the body with the mouse or your finger and drop her wherever you like. That spot becomes her "home": after going to tap a button she returns there, and it is remembered on reload (`localStorage` `"aia-home"`).
- **Back to the corner:** double click (or double tap) on her.
- **Keyboard:** reach her with Tab; the arrow keys move her 24 px (72 px with Shift) and the Home key sends her back to the corner. Escape cancels a drag.
- She can't be grabbed while she is performing actions on the page or during the scroll section.
- She always stays fully on screen and above the chat bar.
- To turn it off: `createAssistant({ ..., draggable: false })`.

### Hide the assistant

- **"–" button:** appears at the top right of her body on hover (or with Tab); on touch screens it is always visible, but fainter.
- **By chat or voice:** "ocúltate", "escóndete", "vete un rato", "desaparece" or "minimízate" (different ways to say "hide" or "go away for a while"). It is handled in the browser: it doesn't call the AI.
- She says goodbye, fades out and leaves a **bubble** with her little face in the bottom right corner. Tap it and she comes back to her last home and says "¡Ya volví!" (I'm back!).
- While hidden she draws nothing, silences the voice and turns off the microphone; the chat bar is hidden too.
- It is remembered on reload (`localStorage` `"aia-hidden"`).
- **Your own button:** pass it in `launcher`; it gets `hidden` while she is visible.

  ```js
  createAssistant({ ..., launcher: document.querySelector("#mi-boton") });
  // or with no button, and you control it yourself:
  createAssistant({ ..., launcher: false });
  ```

- To turn it off: `hideable: false` (no button, no command and no bubble).

### Explain the page (tour)

Ask her "¿qué hay aquí?" (what's here?), "explícame la página" (explain the page to me) or "dame un tour" (give me a tour). She goes through the sections from top to bottom: she scrolls, walks to each one, points at it, highlights it and describes it in a bubble (or with voice if audio is on). At the end she goes back home.

Mark the sections with `data-aiko` (the description she will use):

```html
<section id="about" data-aiko="Quién soy y qué me gusta hacer.">
  <h2>Sobre mí</h2>
</section>
<div data-aiko="Precios y planes" data-aiko-title="Planes">…</div>
<section data-aiko-skip>…this one is left out of the tour…</section>
```

- **Title:** `data-aiko-title`, otherwise the first `h1`–`h3` inside, otherwise `aria-label`, otherwise the `id`.
- **Fallback:** `<section>`s without `data-aiko` also count if they have a title ("Aquí está {título}.", meaning "Here is {title}.").
- Hidden sections, those with `data-aiko-skip` and those inside another marked section don't count. Maximum 10.
- **Cancel:** Escape, hiding her with the "–" (she finishes the current step and goes back) or `assistant.stopTour()`.
- **It isn't scraping:** she only reads this page's own DOM and sends the AI a short list (id, title, description, position). She never sends the HTML.
- **Without AI (zero tokens):** `assistant.tour()` uses the descriptions as they are, without calling `/api/chat`.

### Methods

```js
await assistant.ready;                              // avatar loaded
assistant.say("Hola", { emotion: "happy" });        // say something (bubble or voice)
await assistant.ask("¿qué puedes hacer?");          // ask the AI
assistant.runActions([{ name: "click_element", args: { id: "contact" } }]);
assistant.play("wave");                             // play an animation
assistant.setAudio(true);                           // turn the voice on and update the 🔇/🔊 button
assistant.busy;                                     // true if replying, performing actions or giving a tour
assistant.setHome(200, 500);                        // new "home" (feet at x, y in the window)
assistant.resetHome();                              // forget the home and go back to the corner
await assistant.hide();                             // hide her (resolves when the animation ends)
await assistant.show();                             // show her again
await assistant.toggle();                           // hide or show
assistant.hidden;                                   // true if hidden
await assistant.tour();                             // tour of the sections, without AI
assistant.stopTour();                               // cut off the tour and go back home
assistant.destroy();                                // remove everything from the page
```

For the scroll turn section:

```html
<section id="scroll-story" style="height: 300vh">
  <div style="position: sticky; top: 0; height: 100vh">
    <div data-aia-stage style="height: 75vh"></div>
  </div>
</section>
```

## 7. Switch AI provider

The frontend doesn't know which AI is used: it only talks to `/api/chat`, `/api/tts` and `/api/stt`, and the reply is always `{ text, emotion, actions }`.

The body of `/api/chat` is `{ messages, pageElements, pageSections }`: `pageSections` is the short list of sections (`id`, `title`, `description`, `top` in %, `visible`). When the AI calls `tour_page`, the server responds with `{ name: "tour_section", args: { id, text } }` actions (maximum 8), which the browser runs one by one.

To add another provider (Anthropic, Gemini, a local model…):

1. Create `backend/src/providers/<name>.js` with three functions:

   ```js
   // Returns { text, emotion, calls: [{ name, args }] }
   export async function chat({ system, messages, tools, elements }) { … }
   // Returns { audio: Buffer, contentType }
   export async function speak({ text }) { … }
   // Returns { text }
   export async function transcribe({ audio, contentType }) { … }
   ```

   If your provider has no voice or microphone, throw an error with `code: "not_implemented"`: the browser uses its own voice or explains it to you in a bubble.
2. Register it in `backend/src/providers/index.js`.
3. Set `AI_PROVIDER=<name>` in `backend/.env`.

`backend/src/providers/mock.js` is a simple example of a provider (fixed replies and keyword actions). The tools the AI can ask for are in `backend/src/tools.js`.

## 8. Project structure

```
ai-3d-assistant/
  package.json               workspaces and scripts (npm run dev, check-frames)
  scripts/dev.js             starts backend and frontend; warns if dependencies are missing
  scripts/check-frames.js    checks the avatar frames
  docs/SPEC.md               specification by phases
  backend/                   Node.js + Express API
    src/index.js             CORS, /api routes, rate limit and friendly errors
    src/routes/chat.js       POST /api/chat
    src/routes/voice.js      POST /api/tts and POST /api/stt
    src/persona.js           personality (system prompt)
    src/tools.js             actions for function calling
    src/providers/           openai.js, mock.js, index.js
    .env.example
  frontend/                  plain HTML + CSS + JS, no build
    index.html               demo page (landing)
    favicon.svg              tab icon
    .nojekyll                so GitHub Pages serves the files as they are
    examples/minimal.html    minimal example for another project
    css/demo.css             demo styles
    css/assistant.css        assistant styles (aia- prefix)
    js/main.js               starts the assistant and the landing's buttons
    js/config.js             decides the API URL (or null: no server)
    js/demo/local-brain.js   replies without a server or AI
    js/assistant/
      index.js               createAssistant (public API)
      avatar.js              frame player and state machine
      frames.js              loads the manifest and the frames
      placeholder.js         character drawn while there are no frames
      depth.js               tilt, shadow, scale and parallax
      drag.js                drag her with mouse, finger or keyboard
      scroll.js              turn tied to the scroll
      sections.js            data-aiko sections for the tour
      chat.js                /api/chat client and history
      bubbles.js             comic bubbles
      ui.js                  chat bar, voice and microphone
      actions.js             data-ai-* elements and action queue
      pointer.js             go to, point at and tap elements
      voice.js               voice, lip-sync and microphone
      debug.js               ?debug panel
    avatar/manifest.json
    avatar/frames/
    dev-server.js            local static server with no dependencies
```

Performance: the canvas is only redrawn when the frame changes; real frames are decoded at their on-screen size (not at 768 x 1024). `idle` and `wave` load first and the rest when the browser is idle (`turn` only if there is a scroll section). With `prefers-reduced-motion`, the tilt, the parallax, the animated movement and the typewriter effect are turned off.

## 9. Common problems

| Symptom | Solution |
| --- | --- |
| "Modo demo (servidor apagado)" (Demo mode, server off) or `ERR_CONNECTION_REFUSED` | The backend isn't running; Aiko replies with scripted phrases. Check the `npm run dev` terminal. |
| `Cannot find package 'openai'` or "Missing dependencies" | Run `npm install` in the root (after every `git pull` that adds packages). |
| `EADDRINUSE` on 3000 or 5173 | You already have another `npm run dev` open. Close it or use that window. |
| "Todavía no tengo mi clave de IA" (I don't have my AI key yet) | Set `OPENAI_API_KEY` in `backend/.env` and restart. |
| "Mi clave de IA no funciona" (My AI key doesn't work) | The key is invalid or was revoked. |
| The voice sounds robotic | You are using the browser voice: check `TTS_MODEL` and your key. |
| The microphone doesn't work | Allow it from the padlock in the address bar. It works on `localhost` or HTTPS. |
| The assistant doesn't appear | She is hidden: tap the bubble in the corner, or delete `aia-hidden` from `localStorage`. |
| She doesn't explain a section | Check that it has `data-aiko` (or is a `<section>` with a title), doesn't have `data-aiko-skip` and isn't hidden. |
| Frame 404s in the console | Normal while there are no real frames: the placeholder is used. |

## 10. Publish as a static site (later)

**It isn't published yet.** The `frontend/` folder is ready: it needs no build, its paths are relative (it works under a subfolder such as `/ai-3d-assistant/`) and it contains no keys.

What changes when you publish it without a backend:

- `apiBase` is `null` and the header says "Modo demo (sin servidor)" (Demo mode, no server).
- The local brain (`js/demo/local-brain.js`) replies, without real AI.
- It uses the browser voice and doesn't show the microphone.

Before publishing, replace the `TODO`s in `frontend/index.html` with your own details.

### GitHub Pages

Choose one option:

- **`gh-pages` branch:** copy only `frontend/` to that branch and enable it in *Settings → Pages → Deploy from a branch* (`gh-pages`, `/ (root)` folder).

  ```bash
  git subtree push --prefix frontend origin gh-pages
  ```

- **GitHub Actions:** in *Settings → Pages* choose *GitHub Actions* and create a workflow with the official actions `actions/upload-pages-artifact` (with `path: frontend`) and `actions/deploy-pages`. This repo doesn't include that workflow.

The page would be at `https://<user>.github.io/ai-3d-assistant/`.

### Custom domain

Upload the contents of `frontend/` to any static hosting with HTTPS. If you use GitHub Pages, enter the domain in *Settings → Pages → Custom domain* and set up the DNS it asks for.

### Connect a backend later

1. Deploy `backend/` to a server with HTTPS and set its variables there (`OPENAI_API_KEY`, `AI_PROVIDER`…).
2. In `CORS_ORIGINS` put the page's origin, without a path: `https://<user>.github.io` or `https://your-domain.com`.
3. In the `<head>` of `frontend/index.html` add:

   ```html
   <meta name="aia-api-base" content="https://api.your-domain.com/api" />
   ```

If that backend goes down, the page keeps working with the local brain.
