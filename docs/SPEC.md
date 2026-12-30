# Specification: Animated AI assistant

Original source: the document "Prompt para Claude Code: Asistente IA animada" (Claude Docs). This copy is **adapted to the repo structure**: separate `backend/` (API) and `frontend/` (static), instead of a single server that serves `/public`.

## How we work

- Work is done in phases; only the requested phase is implemented.
- Every change is tested locally (Windows) before moving on. Small commits per phase.
- No push, PR or deployment without Rafael's confirmation. No deployment until there is a domain or GitHub Pages.
- Code comments, docs, commits and PRs in English; file, variable and function names in English. Texts the user sees are in English and Spanish (see [Languages](#11-languages)); `README.es.md` is the Spanish copy of the README.

## 1. What we are building

A 2D anime/cartoon-style assistant that looks 3D: frame sequences drawn on a `<canvas>` (like Apple's product pages), animated by state or by scroll.

1. She animates according to what is happening: idle, think, talk, wave, point, tap, happy.
2. She chats through a language model API (OpenAI at first, decoupled).
3. She interacts with the page: if you ask "haz click en contacto" (click on contact), she goes to the button, points at it, taps it and the button really gets clicked.
4. Optional voice with a switch (TTS, and microphone with STT). Without audio, comic/manga-style speech bubbles.
5. Priority: it should look good and smooth, and be simple and reusable.

Out of scope for now: packaged floating widget, frontend frameworks, databases, login, deployment.

## 2. Stack

- **Frontend** (`frontend/`): plain HTML + CSS + JS with ES modules, no build. Avatar on a 2D `<canvas>`. Served with `frontend/dev-server.js` (port 5173) or Live Server. The API URL is in `frontend/js/config.js`.
- **Backend** (`backend/`): Node.js 22+ with Express. It only exposes `/api/*` as a proxy to the AI (the key never reaches the browser). CORS accepts any `http://localhost:<port>` (or `127.0.0.1`) plus the origins in `CORS_ORIGINS`.
- Configuration in `backend/.env` (dotenv). `backend/.env.example` is versioned, `.env` is ignored.
- Official `openai` SDK for Node (from Phase 3 on). Models are configurable in `.env`; confirm the current ones at https://developers.openai.com/api/docs/models before setting defaults.
- `npm run dev` in the root starts both (`scripts/dev.js`).

## 3. Decoupled AI layer

```
POST /api/chat          { messages, pageElements, pageSections, lang } -> { text, emotion, actions: [{ name, args }] }
POST /api/tts           { text, lang }                                 -> audio/wav
POST /api/stt?lang=..   the recorded audio as the raw body (not multipart) -> { text }
GET  /api/health                                                       -> { ok: true, provider, hasKey }
```

- `backend/src/providers/openai.js`: `chat({ system, messages, tools, elements, sections, lang })`, `speak({ text, lang })`, `transcribe({ audio, contentType, lang })`.
- Voice: `speak()` uses a Realtime voice model (`TTS_MODEL`, default `gpt-realtime-2.1-mini`) through `backend/src/providers/openai-realtime-tts.js`, over a WebSocket (`OpenAIRealtimeWS` from the `openai` SDK, with the `ws` package). One connection per phrase, audio only, no turn detection and no tools; the text goes in as JSON data with instructions to read it word for word; the 24 kHz PCM reply is wrapped in a WAV header. 20-second timeout.
- `backend/src/providers/index.js` picks one based on `AI_PROVIDER`. Another provider = another file with the same three functions.
- The chat reply is always normalized to `{ text, emotion, actions }`.
- `backend/src/persona.js`: editable system prompt (name, personality, language rules for `lang`, replies of 2 or 3 sentences).
- Safeguards: body limit, low max tokens, history trimmed to 12 messages, in-memory rate limit (`rateLimit.js`, separate counters for chat and for voice/microphone), errors as JSON.

## 4. Target structure

```
backend/
  src/index.js, persona.js, tools.js, i18n.js, rateLimit.js
  src/routes/chat.js, voice.js
  src/providers/index.js, openai.js, openai-realtime-tts.js, mock.js
scripts/check-frames.js         (validates frames against the manifest; npm run check-frames)
frontend/
  index.html, css/assistant.css, css/demo.css
  js/config.js, js/main.js, js/demo/local-brain.js, js/demo/page-strings.js
  js/assistant/ index.js avatar.js frames.js placeholder.js depth.js debug.js scroll.js drag.js
                chat.js actions.js sections.js pointer.js bubbles.js voice.js ui.js i18n.js
  avatar/manifest.json
  avatar/frames/<animation>/<animation>_<NNNN>.webp
```

## 5. Avatar frames

- Path: `frontend/avatar/frames/<animation>/<animation>_<NNNN>.webp` (4 digits from 0001). Transparent WebP preferred; PNG accepted depending on the manifest.
- All the same size (768 x 1024 by default) and anchored at the same point (feet centered at the bottom).

| Animation | Mode | Frames | Description |
| --- | --- | --- | --- |
| idle | loop | ~24 | breathes, blinks |
| think | loop | ~16 | hand on chin, looks up |
| talk | loop | ~16 | talks with gentle gestures |
| wave | once | ~20 | initial greeting |
| point | once (hold) | ~16 | points right; holds the last frame |
| tap | once | ~10 | from point, taps with her finger |
| happy | once | ~16 | happy reaction |
| turn | scrub | ~60 | 360° turn tied to the scroll |

```json
{
  "basePath": "frames",
  "format": "webp",
  "frameSize": { "width": 768, "height": 1024 },
  "fps": 24,
  "handAnchor": { "animation": "point", "x": 700, "y": 420 },
  "animations": {
    "idle":  { "frames": 24, "mode": "loop" },
    "think": { "frames": 16, "mode": "loop" },
    "talk":  { "frames": 16, "mode": "loop" },
    "wave":  { "frames": 20, "mode": "once", "next": "idle" },
    "point": { "frames": 16, "mode": "once", "hold": true },
    "tap":   { "frames": 10, "mode": "once", "next": "idle" },
    "happy": { "frames": 16, "mode": "once", "next": "idle" },
    "turn":  { "frames": 60, "mode": "scrub" }
  }
}
```

- `basePath` is relative to the manifest (`"frames"`), so it also works on GitHub Pages under a subpath.
- `tap.contactFrame`: frame (from 0) where the finger touches the button; the real click will happen there in Phase 4.
- `handAnchor`: fingertip in the last frame of point. To point left, the canvas is flipped and the anchor is mirrored.
- Each animation can have its own `fps`.
- **Placeholders**: if a frame or folder is missing, `frames.js` draws a simple cartoon character on canvas whose pose depends on the animation and the frame, with the name and number in a corner.
- `npm run check-frames` reports missing frames, extra frames and frames with a different size.

## 6. Avatar engine and 3D effect

- requestAnimationFrame, fps per animation, scaling with devicePixelRatio.
- Preloading with createImageBitmap and a cache; idle and wave first. Discreet loading indicator.
- State machine with crossfade (~150 ms).
- API: `avatar.play(name, { loop, onEnd })`, `avatar.setState(name)`, `avatar.moveTo(x, y, { duration })`, `avatar.face("left" | "right")`.
- `depth.js`: perspective tilt that follows the mouse (max. 6°), elliptical shadow on the floor, slight scaling and parallax, movement with easing.
- Respects prefers-reduced-motion.
- `scroll.js`: ~300vh section with a sticky canvas; scroll progress (0 to 1) → turn frame, with lerp; draws only if the frame changes.

## 7. Chat and bubbles

- Fixed bar at the bottom: text, send, microphone, audio switch (🔊/🔇, accessible).
- On send: think + thought bubble with dots; on reply, talk.
- History in memory and sessionStorage.
- `emotion` (neutral, happy, thinking, surprised) triggers reactions.
- Bubbles (no audio): white, thick black border, SVG tail toward the head that follows the avatar; "Bangers" and "Comic Neue" fonts; typewriter effect; normal, thought and shout variants; on the side with more space, never off screen, maximum 2; text also in `aria-live="polite"`.

## 8. Interaction with the page

Tappable elements: `data-ai-id` and `data-ai-label`.

1. `actions.js` scans the DOM and sends `pageElements = [{ id, label, tag, visible }]`. `sections.js` scans the sections (`[data-aiko]`, and `<section>`s with a title as a fallback) and sends `pageSections = [{ id, title, description, top, visible }]` (up to 10).
2. Tools (`backend/src/tools.js`): `click_element({ id })`, `point_at({ id })`, `scroll_to({ id })`, `tour_page({ steps: [{ id, text }] })`, `set_emotion({ emotion })`, `set_language({ lang })`. The model only uses ids from the lists and adds a short phrase. `tour_page` becomes `tour_section` actions (at most 8), one per section, from top to bottom.
3. The server runs nothing; the browser validates the id before running anything.
4. Animated click (`pointer.js`): scroll if needed → flip and move with easing until the handAnchor is over the element → point + highlight → tap with ripple and a real `element.click()` → happy and return.
5. Multiple actions run in a queue. A tour can be cancelled (Escape, the "–" button or `stopTour()`); `assistant.tour()` runs one without AI from the `data-aiko` descriptions.
6. `drag.js`: she can be dragged with the mouse, a finger or the keyboard; where she is dropped becomes her home.
7. The demo includes: Cambiar tema (Change theme), Mostrar sorpresa (Show surprise), Contacto (Contact, modal) and 2 or 3 sections for scroll_to. Everything also works with a normal click.

## 9. Voice

- Switch off by default, saved in localStorage.
- With audio: `/api/tts`, talk while it plays, approximate lip-sync with AnalyserNode, small subtitles.
- Without audio: bubbles only, no TTS calls.
- Microphone with MediaRecorder → `/api/stt` → message. Listening animation (think).
- If the permission or the audio fails, an explanatory bubble and text mode.

## 10. Reusable

```js
import { createAssistant } from "./js/assistant/index.js";
const assistant = createAssistant({
  container: document.querySelector("#assistant"),
  manifestUrl: "/avatar/manifest.json",
  apiBase: "http://localhost:3000/api",
  audioDefault: false,
  scrollSection: document.querySelector("#scroll-story"), // optional
});
assistant.say("Hola"); assistant.ask("texto"); assistant.destroy();
```

No globals, CSS prefixed with `aia-`. For another project: copy `frontend/js/assistant`, `frontend/css/assistant.css`, `frontend/avatar` and `backend/`.

## 11. Languages

- **Languages:** English (`"en"`, default) and Spanish (`"es"`). The assistant's texts live in `frontend/js/assistant/i18n.js`, the API's in `backend/src/i18n.js`; a page can override texts with `createAssistant({ strings })`.
- **Starting language:** `createAssistant({ lang })` → `localStorage["aia-lang"]` → `"en"`. The demo also reads `?lang=` first.
- **Three ways to switch**, all ending in `setLanguage()`, which saves the choice and calls `onLanguageChange(lang)` so the page can translate itself:
  1. Code: `assistant.setLanguage(lang, { announce })` (the demo's EN / ES button; Aiko can tap it too).
  2. Quick command in the browser, before any AI call: "speak Spanish", "háblame en inglés"… (the language must close the message).
  3. The AI: the `set_language({ lang })` tool. The server puts that action first and writes the reply in the new language; the browser switches before showing it.
- **What travels to the backend:** `lang` in the body of `/api/chat` and `/api/tts`, and as `?lang=` in `/api/stt`. It picks the language rules of the system prompt, the TTS voice style (unless `TTS_INSTRUCTIONS` is set), the STT language and the language of user-facing errors. Setup errors (missing or invalid key, unknown model) stay in English. Unknown values count as `"en"`.
- **The page's own content** is not translated by the library. The demo uses `data-i18n`, `data-i18n-html` and `data-i18n-attr` with `frontend/js/demo/page-strings.js`, and also translates `data-aiko`, `data-ai-label` and `data-ask`, because Aiko reads them.

## 12. Phases

- **Phase 0. Foundation**: package.json, Express with `/api/health`, CORS, `.env.example`, `.gitignore`, README, this SPEC; demo page with marked buttons and sections (no assistant). *Done when*: `npm install && npm run dev` opens http://localhost:5173 and http://localhost:3000/api/health responds.
- **Phase 1. Avatar engine with placeholders**: manifest, frames.js, avatar.js, depth.js, `?debug` panel, check-frames. *Done when*: she breathes in idle, waves on load, each debug button plays its animation without flicker and she tilts with the mouse.
- **Phase 2. Apple-style scroll**: scroll.js, 300vh sticky section, turn tied to the scroll. *Done when*: she turns smoothly at 60 fps, and in reverse when scrolling up.
- **Phase 3. Chat and bubbles**: OpenAI provider, `/api/chat`, persona, chat.js, ui.js, bubbles.js. *Done when*: "hola" → thinks → bubble with typewriter effect → idle; without a key, a friendly error bubble.
- **Phase 4. Interaction**: tools.js, function calling, actions.js, pointer.js, queue. *Done when*: "cambia el tema" (change the theme) does the animated click, "llévame a proyectos" (take me to projects) scrolls, a button that doesn't exist gets a polite reply.
- **Phase 5. Voice**: `/api/tts`, `/api/stt`, voice.js, switch, lip-sync, subtitles.
- **Phase 6. Polish and portability**: createAssistant, complete README, performance, reduced-motion. *Done when*: it can be copied to another page by following only the README.
