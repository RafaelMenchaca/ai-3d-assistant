> 🇺🇸 English · 🇲🇽 [Español](README.es.md)

# AI 3D Assistant

An AI assistant that lives on a web page. She is a 2D anime-style character who **looks 3D**: she is made of image sequences drawn on a `<canvas>`, tilts with the mouse, turns with the scroll like Apple's product pages and, if you ask her to "change the theme", walks to the button, points at it, taps it and the button really gets clicked.

- 💬 Chats using AI (OpenAI by default, swappable).
- 🗯️ Replies in comic/manga bubbles, or 🔊 out loud with lip-sync and subtitles.
- 🎤 You can talk to her through the microphone.
- 👆 Taps buttons, points at things and takes you to sections of the page.
- 🌐 Speaks English (default) and Spanish, and switches when you ask her.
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

Open **http://localhost:5173**. The header should say "API: connected (openai)" (or `mock`).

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
| `CHAT_MAX_TOKENS` | Token limit per reply. If the page has sections, at least `700` is used (tour steps take more). | `300` |
| `TTS_MODEL` | Voice model (Realtime API). `none` = always use the free browser voice. | `gpt-realtime-2.1-mini` |
| `TTS_VOICE` | OpenAI voice: `marin`, `cedar`, `alloy`, `ash`, `ballad`, `coral`, `echo`, `sage`, `shimmer`, `verse`. | `marin` |
| `TTS_INSTRUCTIONS` | Voice style (optional). Empty: a cheerful anime style in the request's language (English or Spanish). If set, it replaces that style in both languages; the rule to read the text word for word always stays. | (empty) |
| `STT_MODEL` | Microphone (speech to text). | `gpt-transcribe` |
| `RATE_LIMIT_PER_MINUTE` | Chat messages per minute per IP (voice and microphone get twice as many). | `20` |
| `PORT` | Backend port. If you change it, also change the `3000` in `frontend/js/config.js`. | `3000` |
| `CORS_ORIGINS` | Extra allowed domains (for when you deploy). | (empty) |

**After editing `.env`, restart `npm run dev`**: `--watch` mode reloads the code, not the `.env`.

> ℹ️ The voice uses the **Realtime API** (WebSocket): OpenAI shuts down the old voice models (`/v1/audio/speech`) on **January 6, 2027**. If an old `.env` still names one of them in `TTS_MODEL`, or a voice the Realtime API doesn't have in `TTS_VOICE`, the backend uses `gpt-realtime-2.1-mini` and `marin` and warns once in the console. Each phrase opens its own connection, which closes when the audio is ready (or after 20 seconds), and comes back as WAV.

## 3. Use the demo page

The demo (`frontend/index.html`) is a portfolio landing page that introduces Aiko, in **English with Spanish as a second language**. Sections: Home, What she can do, 360°, Try it, How it works, Projects, About me and Skills. The sample texts you should replace with your own are marked with `TODO` in the HTML (and live in `frontend/js/demo/page-strings.js`, in both languages).

- **"Give me a tour":** goes through the sections and explains them, without AI.
- **"Try it":** each card in "What she can do" shows that feature live. They run one at a time: while Aiko is busy, other clicks are ignored.
- **Suggested phrases:** in the "Try it" section, each one is sent as if you had typed it. They follow the page language; "Speak Spanish" / "Háblame en inglés" switches it.
- **EN / ES button** (header): switches the page and Aiko together, and she announces it. Aiko can tap it too ("click the language button"). If the language changes by chat or by the AI, the page follows her. The choice is remembered (`localStorage` `"aia-lang"`).
- **`?lang=en` or `?lang=es`** in the URL: wins over the saved choice (and is saved). While it is in the URL, it is updated when you switch, so a reload keeps the new language.
- **Without a server:** if there is no backend, Aiko replies with scripted phrases (`frontend/js/demo/local-brain.js`, it understands English and Spanish), speaks with the browser voice and the header says "Demo mode". To try it locally: http://localhost:5173/?offline (the microphone doesn't appear there either).

What you can do with her:

- **Chat:** type at the bottom. The assistant thinks (cloud with dots), replies in a bubble with a typewriter effect and goes back to idle. Replies with the `surprised` emotion and short exclamations ("Done!", "¡Listo!") come out in a shout bubble.
- **Voice:** the 🔇/🔊 button turns the voice on (off by default, remembered). With voice on, she speaks, moves her mouth and shows subtitles: with the server voice her mouth follows the volume; with the browser voice it moves word by word. If the OpenAI voice fails, she uses the browser's; if there is none either, she goes back to bubbles.
- **Microphone:** click 🎤 to talk, click again to send.
- **Actions:** "change the theme", "show the surprise", "open contact", "point at the surprise button", "take me to projects". If you ask for something that doesn't exist, she tells you and does nothing.
- **360° turn:** scroll down to the 360° section; the assistant goes to the stage, grows and turns with the scroll.
- **Debugging:** http://localhost:5173/?debug shows a panel to play each animation, turn her, move her or make her tap any point. `assistant` is available in the console (`assistant.say("Hi", { emotion: "happy" })`).

## 4. Change the personality

Edit **`backend/src/persona.js`**: name (`Aiko`), tone and reply length. The reply language comes from each request (`lang`, see [Languages](#languages)). Keep replies short (2 or 3 sentences) because they appear in bubbles. Restart the backend if it doesn't reload on its own.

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

The bubble fonts (Bangers and Comic Neue) are loaded from Google Fonts; if they can't load, similar system fonts are used.

In your HTML:

```html
<link rel="stylesheet" href="css/assistant.css" />

<!-- Mark what the assistant can tap -->
<button data-ai-id="contact" data-ai-label="Contact button">Contact</button>
<section id="projects" data-ai-id="projects" data-ai-label="Projects section">…</section>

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
| `greet` / `greeting` | boolean / string | `true` / per language ("Hi! Type below and let's chat.") | Greeting on load. `greeting` replaces it in every language; for one greeting per language use `strings`. |
| `lang` | `"en"` / `"es"` | saved choice, otherwise `"en"` | Starting language (see [Languages](#languages)). |
| `strings` | object | — | Overrides her texts per language: `{ en: { … }, es: { … } }` (keys from `js/assistant/i18n.js`). |
| `onLanguageChange` | function | — | Receives `"en"`/`"es"` after every language switch, whatever started it. |
| `scrollSection` | element | — | Tall section where she turns with the scroll (needs a `[data-aia-stage]` child inside a `position: sticky` container). |
| `onScrollProgress` | function | — | Receives the turn's 0..1 progress. |
| `onScrollActive` | function | — | Receives `true` when she steps onto the scroll stage and `false` when she leaves it. |
| `draggable` | boolean | `true` | Can be dragged (see below). |
| `hideable` | boolean | `true` | Can be hidden with the "–" button or by telling her "hide" (see below). |
| `launcher` | boolean / element | `true` | Bubble to show her again. `false`: no bubble; an element: your own button. |
| `onHiddenChange` | function | — | Receives `true`/`false` when she finishes hiding or showing. |
| `debug` | boolean | `false` | Debug panel. |

### Reply without a server (`localReply`)

`localReply(text, { pageElements, pageSections, lang })` returns the same as `/api/chat`, `{ text, emotion, actions }`, or a promise. `lang` is the current language, the one to reply in. The actions are validated in the browser just like the AI's.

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

If there is an `apiBase`, it is only used when the connection fails (no response at all). Any HTTP response is shown as an error in the bubble: the server's own (invalid key, message limit…) and also a 502/503 page from the hosting. There is a complete example in [frontend/js/demo/local-brain.js](frontend/js/demo/local-brain.js).

### Move the assistant

- **Drag:** grab her by the body with the mouse or your finger and drop her wherever you like. That spot becomes her "home": after going to tap a button she returns there, and it is remembered on reload (`localStorage` `"aia-home"`).
- **Back to the corner:** double click (or double tap) on her.
- **Keyboard:** reach her with Tab; the arrow keys move her 24 px (72 px with Shift) and the Home key sends her back to the corner. Escape cancels a drag.
- She can't be grabbed while she is performing actions on the page or during the scroll section.
- She always stays fully on screen and above the chat bar.
- To turn it off: `createAssistant({ ..., draggable: false })`.

### Hide the assistant

- **"–" button:** appears at the top right of her body on hover (or with Tab); on touch screens it is always visible, but fainter.
- **By chat or voice:** "hide", "go away", "disappear" or "minimize" (at the start of a short message, so "how do you hide a button?" doesn't count), or in Spanish "ocúltate", "escóndete", "vete un rato", "desaparece" or "minimízate". It is handled in the browser: it doesn't call the AI.
- She says goodbye, fades out and leaves a **bubble** with her little face in the bottom right corner. Tap it and she comes back to her last home and says "I'm back!".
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

Ask her "what's here?", "explain this page" or "give me a tour". She goes through the sections from top to bottom: she scrolls, walks to each one, points at it, highlights it and describes it in a bubble (or with voice if audio is on). At the end she goes back home.

Mark the sections with `data-aiko` (the description she will use):

```html
<section id="about" data-aiko="Who I am and what I like to do.">
  <h2>About me</h2>
</section>
<div data-aiko="Prices and plans" data-aiko-title="Plans">…</div>
<section data-aiko-skip>…this one is left out of the tour…</section>
```

- **Title:** `data-aiko-title`, otherwise the first `h1`–`h3` inside, otherwise `aria-label`, otherwise the `id`.
- **Fallback:** `<section>`s without `data-aiko` also count if they have a title ("Here's {title}." / "Aquí está {title}.").
- Hidden sections, those with `data-aiko-skip` and those inside another marked section don't count. She detects up to 10 sections and visits at most 8.
- **Cancel:** Escape, hiding her with the "–" (she finishes the current step and goes back) or `assistant.stopTour()`.
- **It isn't scraping:** she only reads this page's own DOM and sends the AI a short list (id, title, description, position). She never sends the HTML.
- **Without AI (zero tokens):** `assistant.tour()` uses the descriptions as they are, without calling `/api/chat`.

### Methods

```js
await assistant.ready;                              // avatar loaded
assistant.say("Hi", { emotion: "happy" });          // say something (bubble or voice)
await assistant.ask("what can you do?");            // ask the AI
assistant.runActions([{ name: "click_element", args: { id: "contact" } }]);
assistant.play("wave");                             // play an animation
assistant.setAudio(true);                           // turn the voice on and update the 🔇/🔊 button
assistant.busy;                                     // true if replying, performing actions or giving a tour
assistant.lang;                                     // current language: "en" or "es"
await assistant.setLanguage("es", { announce: true }); // switch language (see Languages)
assistant.history;                                  // copy of the chat history [{ role, content }]
await assistant.moveTo(300, 600);                   // walk to x, y (feet); her home doesn't change
await assistant.goHome();                           // walk back home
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

### Languages

The assistant speaks **English** (`"en"`, the default) and **Spanish** (`"es"`). Her own texts (greeting, chat bar, buttons, errors) are in `frontend/js/assistant/i18n.js`; the server replies in the language each request asks for.

**Starting language:** the `lang` option → the last one chosen (`localStorage` `"aia-lang"`) → `"en"`.

```js
const assistant = createAssistant({
  ...,
  lang: "es",                                        // optional
  strings: {                                         // optional: override any text, per language
    en: { greeting: "Welcome to my portfolio!" },
    es: { greeting: "¡Bienvenido a mi portafolio!" },
  },
  onLanguageChange: (lang) => translateMyPage(lang), // optional: your page follows her
});

assistant.lang;                                      // "en"
await assistant.setLanguage("es", { announce: true }); // she says "¡Va! Ahora te hablo en español."
```

- `setLanguage(lang, { announce })` changes the chat bar, her button labels, the voice and the microphone, and what is sent to the server, and saves the choice. It resolves to `true` if the language changed. With `announce: true` she says so, but only if she is free (not replying, not performing actions, not hidden).
- It doesn't translate your page: use `onLanguageChange` for that. It is called after every switch: from your code, from chat or from the AI.

**Asking Aiko:**

- **Quick command (in the browser, no AI, also works without a server):** "speak Spanish", "switch to English", "háblame en inglés", "en español porfa" or just "Spanish". The language has to close the message, so "how do you say hello in Spanish?" doesn't count. If she already speaks it, she says so.
- **With AI:** the server gives the model a `set_language` tool. If you ask in other words ("I'd rather read this in Spanish"), the model calls it, the reply already comes in the new language, and the browser switches before showing it.

**Translate your own page:** the library doesn't touch your HTML. The demo does it with a small pattern you can copy ([frontend/js/demo/page-strings.js](frontend/js/demo/page-strings.js)):

```html
<h2 data-i18n="skills.title">Skills</h2>
<p data-i18n-html="how.text">Marked with <code>data-ai-id</code>.</p>
<section data-ai-id="about" data-aiko="Who made this page."
         data-i18n-attr="data-ai-label:about.label; data-aiko:about.aiko">…</section>
```

```js
import { applyPageLanguage } from "./js/demo/page-strings.js"; // PAGE_STRINGS = { en: {…}, es: {…} }

applyPageLanguage(lang); // before createAssistant, so her first scan reads the right texts
createAssistant({ ..., lang, onLanguageChange: applyPageLanguage });
```

- `data-i18n` replaces the text, `data-i18n-html` the inner HTML (only your own strings, never user text) and `data-i18n-attr` the listed attributes. A missing key keeps the HTML text and warns in the console.
- **Translate what Aiko reads too:** `data-aiko` is what she says on the tour without AI, `data-ai-label` is how the AI (and the local brain) recognizes each element and how she names it, and in the demo `data-ask` is the phrase a suggestion chip sends. Left in one language, the tour and her replies come out mixed.
- Write the HTML in your default language: it reads fine without JavaScript and for search engines.

**Add a third language** (for example `"fr"`):

1. `frontend/js/assistant/i18n.js`: add it to `LANGUAGES` and a `fr` block to `STRINGS` with the same keys.
2. `frontend/js/assistant/voice.js`: its female voices in `FEMALE_VOICES`, its preferred region and the `utterance.lang` of the browser voice.
3. `frontend/js/assistant/index.js`: the words of the quick command (`LANG_WORDS`, `LANG_NAME`) and its rule in `SHOUT` (the shout bubble needs one per language).
4. `backend/src/i18n.js`: `LANGUAGES`, `LANGUAGE_NAMES` and a `fr` block in `MESSAGES`. The `set_language` tool takes its list from `LANGUAGES`.
5. `backend/src/persona.js`: `LANGUAGE_RULE`, `EXAMPLE_TOOL`, `EXAMPLE_TOUR` and the line "You can speak English and Spanish".
6. `backend/src/providers/openai.js` (`VOICE_STYLE`) and `mock.js` (`REPLIES`, `TEXTS`).
7. Your page: its dictionary, and in the demo also `local-brain.js` and the EN / ES button.

## 7. Switch AI provider

The frontend doesn't know which AI is used: it only talks to `/api/chat`, `/api/tts` and `/api/stt`, and the reply is always `{ text, emotion, actions }`.

| Route | Body | Reply |
| --- | --- | --- |
| `POST /api/chat` | `{ messages, pageElements, pageSections, lang }` | `{ text, emotion, actions }` |
| `POST /api/tts` | `{ text, lang }` | `audio/wav` |
| `POST /api/stt?lang=en` | the recorded audio itself (`audio/webm`, `audio/ogg`, `audio/mp4`…), not multipart | `{ text }` |
| `GET /api/health` | — | `{ ok, provider, hasKey }` |

`lang` (`"en"` or `"es"`; anything else is treated as `"en"`) decides the reply language, the voice style, the transcription language and the language of the error messages. `pageSections` is the short list of sections (`id`, `title`, `description`, `top` in %, `visible`). When the AI calls `tour_page`, the server responds with `{ name: "tour_section", args: { id, text } }` actions (maximum 8), which the browser runs one by one. When it calls `set_language`, the action `{ name: "set_language", args: { lang } }` goes first.

To add another provider (Anthropic, Gemini, a local model…):

1. Create `backend/src/providers/<name>.js` with three functions:

   ```js
   // Returns { text, emotion, calls: [{ name, args }] }; reply in `lang`
   export async function chat({ system, messages, tools, elements, sections, lang }) { … }
   // Returns { audio: Buffer, contentType } (any type the browser can play; OpenAI's is audio/wav)
   export async function speak({ text, lang }) { … }
   // Returns { text }
   export async function transcribe({ audio, contentType, lang }) { … }
   ```

   `system` already includes the language rules and the page's elements and sections; `elements` and `sections` arrive cleaned, in case your provider needs them.

   If your provider has no voice or microphone, throw an error with `code: "not_implemented"`: the browser uses its own voice or explains it to you in a bubble.
2. Register it in `backend/src/providers/index.js`.
3. Set `AI_PROVIDER=<name>` in `backend/.env`.

`backend/src/providers/mock.js` is a simple example of a provider (fixed replies and keyword actions). The tools the AI can ask for are in `backend/src/tools.js`. In the OpenAI provider, `speak()` delegates to `openai-realtime-tts.js`: it opens a Realtime session, tells the model to read the text word for word (sent as JSON data, so a question is read, not answered), collects the 24 kHz PCM audio and wraps it in a WAV header.

## 8. Project structure

```
ai-3d-assistant/
  package.json               workspaces and scripts (npm run dev, check-frames)
  scripts/dev.js             starts backend and frontend; warns if dependencies are missing
  scripts/check-frames.js    checks the avatar frames
  docs/SPEC.md               specification by phases
  backend/                   Node.js + Express API
    src/index.js             CORS, /api routes and friendly errors
    src/rateLimit.js         in-memory rate limit per IP
    src/i18n.js              API languages and messages (en, es)
    src/routes/chat.js       POST /api/chat
    src/routes/voice.js      POST /api/tts and POST /api/stt
    src/persona.js           personality (system prompt)
    src/tools.js             actions for function calling
    src/providers/           openai.js, openai-realtime-tts.js (voice), mock.js, index.js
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
    js/demo/page-strings.js  the landing's texts in English and Spanish
    js/assistant/
      index.js               createAssistant (public API)
      i18n.js                her texts in English and Spanish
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
| "Demo mode (server off)" or `ERR_CONNECTION_REFUSED` | The backend isn't running; Aiko replies with scripted phrases. Check the `npm run dev` terminal. |
| `Cannot find package 'openai'` or "Missing backend dependencies" | Run `npm install` in the root (after every `git pull` that adds packages). |
| `EADDRINUSE` on 3000 or 5173 | You already have another `npm run dev` open. Close it or use that window. |
| "I don't have my AI key yet. Put it in backend/.env (OPENAI_API_KEY) and restart the backend." | Set `OPENAI_API_KEY` in `backend/.env` and restart. (Setup messages are always in English.) |
| "My AI key doesn't work. Check OPENAI_API_KEY in backend/.env." | The key is invalid or was revoked. |
| She speaks the wrong language | Use the EN / ES button or tell her "speak English". The choice is saved in `localStorage` `"aia-lang"`; on the demo, `?lang=` in the URL wins. |
| The voice sounds robotic | You are using the browser voice: check `TTS_MODEL` and your key. |
| The microphone doesn't work | Allow it from the padlock in the address bar. It works on `localhost` or HTTPS. |
| The assistant doesn't appear | She is hidden: tap the bubble in the corner, or delete `aia-hidden` from `localStorage`. |
| She doesn't explain a section | Check that it has `data-aiko` (or is a `<section>` with a title), doesn't have `data-aiko-skip` and isn't hidden. |
| Frame 404s in the console | Normal while there are no real frames: the placeholder is used. |

## 10. Publish as a static site (later)

**It isn't published yet.** The `frontend/` folder is ready: it needs no build, its paths are relative (it works under a subfolder such as `/ai-3d-assistant/`) and it contains no keys.

What changes when you publish it without a backend:

- `apiBase` is `null` and the header says "Demo mode (no server)".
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
