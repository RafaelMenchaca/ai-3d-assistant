# Especificación: Asistente IA animada

Fuente original: documento "Prompt para Claude Code: Asistente IA animada" (Claude Docs). Esta copia está **adaptada a la estructura del repo**: `backend/` (API) y `frontend/` (estático) separados, en lugar de un solo servidor que sirve `/public`.

## Forma de trabajo

- Se trabaja por fases; solo se implementa la fase pedida.
- Cada cambio se prueba en local (Windows) antes de seguir. Commits pequeños por fase.
- Nada de push, PR ni despliegue sin confirmación de Rafael. Sin despliegue hasta tener dominio o GitHub Pages.
- Comentarios y textos en español; nombres de archivos, variables y funciones en inglés.

## 1. Qué construimos

Una asistente 2D estilo anime/cartoon que parece 3D: secuencias de frames dibujadas en `<canvas>` (como las páginas de producto de Apple), animadas por estado o por scroll.

1. Se anima según lo que pasa: idle, think, talk, wave, point, tap, happy.
2. Conversa con un modelo de lenguaje por API (OpenAI al inicio, desacoplado).
3. Interactúa con la página: si le pides "haz click en contacto", va al botón, lo señala, lo toca y el botón se activa de verdad.
4. Voz opcional con interruptor (TTS y micrófono con STT). Sin audio, globos de diálogo estilo cómic/manga.
5. Prioridad: que se vea bien y fluido, sencillo y reutilizable.

Fuera de alcance por ahora: widget flotante empaquetado, frameworks de frontend, bases de datos, login, despliegue.

## 2. Stack

- **Frontend** (`frontend/`): HTML + CSS + JS puro con módulos ES, sin build. Avatar en `<canvas>` 2D. Se sirve con `frontend/dev-server.js` (puerto 5173) o Live Server. La URL de la API está en `frontend/js/config.js`.
- **Backend** (`backend/`): Node.js 20+ con Express. Solo expone `/api/*` como proxy hacia la IA (la clave nunca llega al navegador). CORS limitado a los orígenes de `CORS_ORIGINS`.
- Configuración en `backend/.env` (dotenv). `backend/.env.example` versionado, `.env` ignorado.
- SDK oficial `openai` para Node (desde la Fase 3). Modelos configurables en `.env`; confirmar los vigentes en https://developers.openai.com/api/docs/models antes de fijar valores por defecto.
- `npm run dev` en la raíz arranca ambos (`scripts/dev.js`).

## 3. Capa de IA desacoplada

```
POST /api/chat   { messages, pageElements }  -> { text, emotion, actions: [{ name, args }] }
POST /api/tts    { text }                    -> audio/mpeg
POST /api/stt    audio (multipart)           -> { text }
GET  /api/health                             -> { ok: true, provider }
```

- `backend/src/providers/openai.js`: `chat({ messages, tools })`, `speak({ text })`, `transcribe({ audio })`.
- `backend/src/providers/index.js` elige según `AI_PROVIDER`. Otro proveedor = otro archivo con las mismas tres funciones.
- La respuesta de chat siempre se normaliza a `{ text, emotion, actions }`.
- `backend/src/persona.js`: system prompt editable (nombre, personalidad, español, respuestas de 2 o 3 frases).
- Protecciones: límite de body, max tokens bajo, historial recortado a 12 mensajes, rate limit en memoria, errores en JSON.

## 4. Estructura objetivo

```
backend/
  src/index.js, persona.js, tools.js
  src/providers/index.js, openai.js
scripts/check-frames.js         (valida frames contra el manifest; npm run check-frames)
frontend/
  index.html, css/assistant.css, css/demo.css
  js/config.js, js/main.js
  js/assistant/ index.js avatar.js frames.js placeholder.js depth.js debug.js scroll.js
                chat.js actions.js pointer.js bubbles.js voice.js ui.js
  avatar/manifest.json
  avatar/frames/<animacion>/<animacion>_<NNNN>.webp
```

## 5. Frames del avatar

- Ruta: `frontend/avatar/frames/<animacion>/<animacion>_<NNNN>.webp` (4 dígitos desde 0001). WebP transparente preferido; PNG aceptado según el manifest.
- Todos del mismo tamaño (768 x 1024 por defecto) y anclados en el mismo punto (pies centrados abajo).

| Animación | Modo | Frames | Descripción |
| --- | --- | --- | --- |
| idle | loop | ~24 | respira, parpadea |
| think | loop | ~16 | mano en la barbilla, mira arriba |
| talk | loop | ~16 | habla con gestos suaves |
| wave | once | ~20 | saludo inicial |
| point | once (hold) | ~16 | señala a la derecha; mantiene el último frame |
| tap | once | ~10 | desde point, toca con el dedo |
| happy | once | ~16 | reacción alegre |
| turn | scrub | ~60 | giro 360° ligado al scroll |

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

- `basePath` es relativo al manifest (`"frames"`), para que funcione también en GitHub Pages bajo una subruta.
- `tap.contactFrame`: frame (desde 0) en el que el dedo toca el botón; ahí se hará el click real en la Fase 4.
- `handAnchor`: punta del dedo en el último frame de point. Para señalar a la izquierda se voltea el canvas y se espeja el anchor.
- Cada animación puede tener su propio `fps`.
- **Placeholders**: si falta un frame o carpeta, `frames.js` dibuja en canvas un personaje cartoon simple cuya pose depende de la animación y el frame, con el nombre y número en una esquina.
- `npm run check-frames` reporta frames faltantes, sobrantes o de tamaño distinto.

## 6. Motor del avatar y efecto 3D

- requestAnimationFrame, fps por animación, escalado con devicePixelRatio.
- Precarga con createImageBitmap y caché; primero idle y wave. Indicador de carga discreto.
- Máquina de estados con fundido cruzado (~150 ms).
- API: `avatar.play(name, { loop, onEnd })`, `avatar.setState(name)`, `avatar.moveTo(x, y, { duration })`, `avatar.face("left" | "right")`.
- `depth.js`: inclinación con perspective siguiendo al mouse (máx. 6°), sombra elíptica en el piso, escala leve y parallax, movimiento con easing.
- Respeta prefers-reduced-motion.
- `scroll.js`: sección de ~300vh con canvas sticky; progreso del scroll (0 a 1) → frame de turn, con lerp; dibuja solo si cambia el frame.

## 7. Chat y globos

- Barra fija abajo: texto, enviar, micrófono, interruptor de audio (🔊/🔇 accesible).
- Al enviar: think + globo de pensamiento con puntos; al responder, talk.
- Historial en memoria y sessionStorage.
- `emotion` (neutral, happy, thinking, surprised) dispara reacciones.
- Globos (sin audio): blanco, borde negro grueso, cola SVG hacia la cabeza que sigue al avatar; fuentes "Bangers" y "Comic Neue"; máquina de escribir; variantes normal, pensamiento y grito; lado con más espacio, nunca fuera de pantalla, máximo 2; texto también en `aria-live="polite"`.

## 8. Interacción con la página

Elementos tocables: `data-ai-id` y `data-ai-label`.

1. `actions.js` escanea el DOM y envía `pageElements = [{ id, label, tag, visible }]`.
2. Herramientas (`backend/src/tools.js`): `click_element({ id })`, `point_at({ id })`, `scroll_to({ id })`, `set_emotion({ emotion })`. El modelo solo usa ids de la lista y acompaña con una frase corta.
3. El servidor no ejecuta nada; el navegador valida el id antes de ejecutar.
4. Click animado (`pointer.js`): scroll si hace falta → voltear y desplazarse con easing hasta que el handAnchor quede sobre el elemento → point + resaltado → tap con ripple y `element.click()` real → happy y regreso.
5. Varias acciones se ejecutan en cola.
6. La demo incluye: Cambiar tema, Mostrar sorpresa, Contacto (modal) y 2 o 3 secciones para scroll_to. Todo funciona también con click normal.

## 9. Voz

- Interruptor apagado por defecto, guardado en localStorage.
- Con audio: `/api/tts`, talk mientras suena, lip-sync aproximado con AnalyserNode, subtítulos pequeños.
- Sin audio: solo globos, sin llamadas a TTS.
- Micrófono con MediaRecorder → `/api/stt` → mensaje. Animación de escuchar (think).
- Si falla el permiso o el audio, globo explicativo y modo texto.

## 10. Reutilizable

```js
import { createAssistant } from "./js/assistant/index.js";
const assistant = createAssistant({
  container: document.querySelector("#assistant"),
  manifestUrl: "/avatar/manifest.json",
  apiBase: "http://localhost:3000/api",
  audioDefault: false,
  scrollSection: document.querySelector("#scroll-story"), // opcional
});
assistant.say("Hola"); assistant.ask("texto"); assistant.destroy();
```

Sin globales, CSS con prefijo `aia-`. Para otro proyecto: copiar `frontend/js/assistant`, `frontend/css/assistant.css`, `frontend/avatar` y `backend/`.

## 11. Fases

- **Fase 0. Base**: package.json, Express con `/api/health`, CORS, `.env.example`, `.gitignore`, README, este SPEC; página demo con botones y secciones marcados (sin asistente). *Listo cuando*: `npm install && npm run dev` abre http://localhost:5173 y http://localhost:3000/api/health responde.
- **Fase 1. Motor del avatar con placeholders**: manifest, frames.js, avatar.js, depth.js, panel `?debug`, check-frames. *Listo cuando*: respira en idle, saluda al cargar, cada botón de depuración reproduce su animación sin parpadeos y se inclina con el mouse.
- **Fase 2. Scroll estilo Apple**: scroll.js, sección sticky de 300vh, turn ligado al scroll. *Listo cuando*: gira fluido a 60 fps y al revés al subir.
- **Fase 3. Chat y globos**: proveedor OpenAI, `/api/chat`, persona, chat.js, ui.js, bubbles.js. *Listo cuando*: "hola" → piensa → globo con máquina de escribir → idle; sin clave, globo de error amable.
- **Fase 4. Interacción**: tools.js, function calling, actions.js, pointer.js, cola. *Listo cuando*: "cambia el tema" hace el click animado, "llévame a proyectos" hace scroll, un botón inexistente da respuesta educada.
- **Fase 5. Voz**: `/api/tts`, `/api/stt`, voice.js, interruptor, lip-sync, subtítulos.
- **Fase 6. Pulido y portabilidad**: createAssistant, README completo, rendimiento, reduced-motion. *Listo cuando*: se puede copiar a otra página siguiendo solo el README.
