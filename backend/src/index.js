import "dotenv/config";
import express from "express";
import cors from "cors";
import { chatRouter } from "./routes/chat.js";
import { voiceRouter } from "./routes/voice.js";
import { rateLimit } from "./rateLimit.js";

const PORT = Number(process.env.PORT) || 3000;
const PROVIDER = process.env.AI_PROVIDER || "openai";
const allowedOrigins = (process.env.CORS_ORIGINS || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
// En desarrollo se acepta cualquier puerto de localhost / 127.0.0.1 (Live Server, 5173, etc.).
const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

const app = express();

app.use(
  cors({
    origin(origin, callback) {
      // Permite herramientas sin origen (curl, Postman) y los orígenes configurados.
      if (!origin || LOCAL_ORIGIN.test(origin) || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      console.warn(`CORS bloqueó el origen ${origin}. Agrégalo a CORS_ORIGINS en backend/.env`);
      return callback(new Error(`Origen no permitido por CORS: ${origin}`));
    },
  })
);
app.use(express.json({ limit: "100kb" }));

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, provider: PROVIDER, hasKey: Boolean(process.env.OPENAI_API_KEY) });
});

app.use("/api", rateLimit({ max: Number(process.env.RATE_LIMIT_PER_MINUTE) || 20 }), chatRouter);
app.use("/api", rateLimit({ max: (Number(process.env.RATE_LIMIT_PER_MINUTE) || 20) * 2 }), voiceRouter);

// Ruta desconocida dentro de /api
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "not_found", message: "Esa ruta de la API no existe." });
});

// Errores en JSON, con mensajes amables para mostrar en el globo.
app.use((err, _req, res, _next) => {
  const { status, code, message } = describeError(err);
  if (status >= 500) console.error(`[api] ${code}:`, err.message);
  res.status(status).json({ error: code, message });
});

function describeError(err) {
  if (err.message?.startsWith("Origen no permitido")) {
    return { status: 403, code: "cors", message: err.message };
  }
  if (err.code === "missing_api_key") {
    return {
      status: 503,
      code: "missing_api_key",
      message: "Todavía no tengo mi clave de IA. Ponla en backend/.env (OPENAI_API_KEY) y reinicia el backend.",
    };
  }
  if (err.type === "entity.too.large") {
    return { status: 413, code: "too_large", message: "Ese mensaje es demasiado largo para mí." };
  }
  // Errores del SDK de OpenAI
  if (err.status === 401) {
    return { status: 502, code: "invalid_api_key", message: "Mi clave de IA no funciona. Revisa OPENAI_API_KEY en backend/.env." };
  }
  if (err.status === 429) {
    return { status: 429, code: "provider_rate_limited", message: "La IA está saturada o se acabó el saldo. Intenta en un momento." };
  }
  if (err.status === 404 || err.code === "model_not_found") {
    return { status: 502, code: "model_not_found", message: "No encuentro el modelo de IA. Revisa CHAT_MODEL, TTS_MODEL o STT_MODEL en backend/.env." };
  }
  if (err.code === "not_implemented") {
    return { status: 501, code: "not_implemented", message: err.message };
  }
  if (err.status && err.status < 500) {
    return { status: err.status, code: err.code || "bad_request", message: err.message };
  }
  return { status: 500, code: "server_error", message: "Algo falló de mi lado. Intenta otra vez en un momento." };
}

const server = app.listen(PORT, () => {
  console.log(`API lista en http://localhost:${PORT}  (prueba /api/health)`);
  console.log(`CORS: cualquier localhost${allowedOrigins.length ? ` + ${allowedOrigins.join(", ")}` : ""}`);
});
server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    console.error(`El puerto ${PORT} ya está en uso. Cierra la otra app o cambia PORT en backend/.env (y apiBase en frontend/js/config.js).`);
  } else {
    console.error(err);
  }
  process.exit(1);
});
