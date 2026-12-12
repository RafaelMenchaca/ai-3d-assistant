# AI 3D Assistant

Asistente de IA que vive en una página web: un personaje 2D estilo anime que parece 3D (secuencias de frames en `<canvas>`), conversa por API, puede hablar o usar globos de cómic, y hace click en los botones de la página con su mano.

> Estado: **Fase 5** (voz y micrófono). El plan completo está en [docs/SPEC.md](docs/SPEC.md).

## Estructura

```
ai-3d-assistant/
  package.json        scripts para correr todo desde la raíz
  scripts/dev.js      arranca backend y frontend a la vez
  scripts/check-frames.js  revisa las imágenes del avatar
  backend/            API en Node.js + Express (proxy hacia la IA, la clave nunca llega al navegador)
    src/index.js      Express, CORS, rutas /api y errores amables
    src/routes/chat.js  POST /api/chat (historial recortado a 12 mensajes)
    src/routes/voice.js POST /api/tts (texto a voz) y POST /api/stt (voz a texto)
    src/persona.js    personalidad de la asistente (edítala aquí)
    src/tools.js      acciones que la IA puede pedir (function calling)
    src/providers/    openai.js (Responses API), mock.js (pruebas sin clave), index.js
    .env.example
  frontend/           HTML + CSS + JS puro con módulos ES, sin build
    index.html        página demo
    css/              demo.css (página) y assistant.css (asistente, prefijo aia-)
    js/main.js        arranca la asistente en la página demo
    js/assistant/     index.js (createAssistant), avatar.js, frames.js, placeholder.js, depth.js,
                      scroll.js, chat.js, bubbles.js, ui.js, actions.js, pointer.js, voice.js, debug.js
    avatar/           manifest.json y frames/ (tus imágenes)
    dev-server.js     servidor estático local (sin dependencias)
  docs/SPEC.md        especificación por fases
```

Backend y frontend son independientes: el backend solo expone `/api/*` y el frontend es estático, así que más adelante el frontend puede ir a GitHub Pages y el backend a otro servicio.

## Requisitos

- Node.js 20 o superior (`node -v`)
- Git

## Correr en local (Windows, macOS o Linux)

```bash
git clone https://github.com/RafaelMenchaca/ai-3d-assistant.git
cd ai-3d-assistant
npm install                 # instala las dependencias de backend y frontend (workspaces)
copy backend\.env.example backend\.env    # en Windows con cmd o PowerShell
cp backend/.env.example backend/.env      # en Git Bash, macOS o Linux
npm run dev                 # backend en :3000 y frontend en :5173
```

Luego abre:

- Frontend: http://localhost:5173
- Salud del backend: http://localhost:3000/api/health → `{"ok":true,"provider":"openai"}`

En la cabecera de la página verás **"API: conectada (openai)"** si el frontend llega al backend.

### Correr cada parte por separado (dos terminales)

```bash
npm run dev:backend     # terminal 1, http://localhost:3000
npm run dev:frontend    # terminal 2, http://localhost:5173
```

También puedes servir `frontend/` con la extensión **Live Server** de VS Code (cualquier puerto de localhost está permitido en CORS).

## Configuración (`backend/.env`)

| Variable | Para qué |
| --- | --- |
| `OPENAI_API_KEY` | Tu clave de OpenAI. Solo aquí, nunca en el frontend. |
| `AI_PROVIDER` | `openai` para la IA real, `mock` para respuestas de prueba sin clave ni costo. |
| `CHAT_MODEL` | Modelo de chat. Por defecto `gpt-6-luna` (rápido y barato). |
| `CHAT_REASONING` | `none` (más rápido), `low` o `medium`. |
| `CHAT_MAX_TOKENS` | Tope de tokens por respuesta (300). |
| `RATE_LIMIT_PER_MINUTE` | Mensajes por minuto permitidos por IP (20). |
| `TTS_MODEL` | Voz: `gpt-4o-mini-tts` (OpenAI la apaga el 6/ene/2027) o `none` para usar siempre la voz gratis del navegador. |
| `TTS_VOICE` | Voz de OpenAI: `marin` (por defecto), `cedar`, `coral`, `nova`, `shimmer`… |
| `TTS_INSTRUCTIONS` | Estilo de la voz (opcional). |
| `STT_MODEL` | Micrófono: `gpt-transcribe`. |
| `PORT` | Puerto del backend (3000). |
| `CORS_ORIGINS` | Orígenes extra (dominios reales al desplegar). Cualquier `localhost` ya está permitido. |

**Después de editar `backend/.env`, reinicia el backend** (Ctrl+C y `npm run dev`): el modo `--watch` recarga el código, no el `.env`.

La URL del backend que usa el frontend está en `frontend/js/config.js`.

## Página demo

Elementos que la asistente podrá tocar (marcados con `data-ai-id` y `data-ai-label`):

- Botones **Cambiar tema**, **Mostrar sorpresa** y **Contacto** (abre un modal).
- Secciones **Proyectos**, **Sobre mí** y **Habilidades** para probar el scroll.

## Chat

Escribe en la barra de abajo. La asistente piensa (globo de nube con puntitos), responde en un globo de cómic con efecto máquina de escribir y vuelve a reposo. Si la respuesta es de sorpresa, sale un globo de grito.

- Para cambiar su nombre o personalidad, edita `backend/src/persona.js`.
- Sin clave en `.env`, la asistente lo explica en un globo. Para probar la interfaz sin clave, usa `AI_PROVIDER=mock`.
- El historial dura mientras la pestaña esté abierta (sessionStorage).
- Desde la consola (con `?debug`): `assistant.say("Hola", { emotion: "happy" })` o `assistant.ask("¿quién eres?")`.

## Voz

- El botón 🔇/🔊 de la barra activa la voz (apagada por defecto; se recuerda en el navegador).
- **Con voz:** la asistente habla y mueve la boca según el volumen (lip-sync aproximado), con subtítulos pequeños arriba de la barra.
- **Sin voz:** responde en globos de cómic, sin llamar a `/api/tts`.
- Si la voz de OpenAI no está disponible (sin clave, `TTS_MODEL=none` o después del 6 de enero de 2027), usa automáticamente la voz del navegador. Si tampoco hay, vuelve a los globos.
- **Micrófono:** click en 🎤 para empezar a hablar y otro click para enviar. Se transcribe con `gpt-transcribe` y se manda como mensaje. Si niegas el permiso, te lo explica en un globo.

## Interacción con la página

Pídele cosas como "cambia el tema", "abre contacto", "señala el botón de sorpresa" o "llévame a proyectos". La asistente va hasta el botón, lo señala, lo toca (con una onda) y el botón se activa de verdad; después celebra y vuelve a su esquina.

Para que pueda tocar un elemento de tu página, márcalo:

```html
<button data-ai-id="contact" data-ai-label="Botón de contacto">Contacto</button>
<section data-ai-id="projects" data-ai-label="Sección de proyectos">…</section>
```

En cada mensaje, el navegador manda la lista de elementos marcados; la IA solo puede usar esos ids (`click_element`, `point_at`, `scroll_to`, `set_emotion`) y el navegador vuelve a validar antes de ejecutar. Si pides un botón que no existe, te lo dice sin hacer nada.

## Avatar

Mientras no haya imágenes, la página dibuja un personaje placeholder en canvas. Para usar tu propio personaje:

1. Copia tus frames en `frontend/avatar/frames/<animacion>/<animacion>_0001.webp`, `_0002.webp`... (por ejemplo `frontend/avatar/frames/idle/idle_0001.webp`).
2. Animaciones: `idle`, `think`, `talk`, `wave`, `point`, `tap`, `happy`, `turn`. Puedes agregar una a la vez; las demás siguen con placeholder.
3. Todas de 768 x 1024 px, fondo transparente, pies centrados abajo.
4. Si tu cantidad de frames o el formato (PNG) es distinto, ajústalo en `frontend/avatar/manifest.json`.
5. Corre `npm run check-frames` para ver qué falta o qué tiene tamaño distinto.

Detalles en [frontend/avatar/frames/README.md](frontend/avatar/frames/README.md).

### Giro con scroll

La sección **360°** de la demo mide 300vh y tiene un escenario `position: sticky`. Al entrar, la asistente camina al escenario, crece y gira según el scroll (animación `turn`); al subir gira al revés y al salir regresa a su esquina. Para usarlo en otra página, marca la sección y su escenario:

```html
<section id="scroll-story" style="height: 300vh">
  <div style="position: sticky; top: 0; height: 100vh">
    <div data-aia-stage></div>
  </div>
</section>
```

y pasa `scrollSection: document.querySelector("#scroll-story")` a `createAssistant`.

### Panel de depuración

Abre http://localhost:5173/?debug para reproducir cada animación, girar el personaje con el control `turn`, voltearlo, moverlo a un punto o hacer que toque lo que marques con un click.

## Fases

0. Base del proyecto ✓
1. Motor del avatar con placeholders ✓
2. Efecto Apple con scroll ✓
3. Chat con IA y globos de cómic ✓
4. Interacción con la página ✓
5. Voz ← actual
6. Pulido y portabilidad
