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
// In development, any localhost / 127.0.0.1 port is accepted (Live Server, 5173, etc.).
const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

const app = express();

app.use(
  cors({
    origin(origin, callback) {
      // Allows tools without an origin (curl, Postman) and the configured origins.
      if (!origin || LOCAL_ORIGIN.test(origin) || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      console.warn(`CORS blocked the origin ${origin}. Add it to CORS_ORIGINS in backend/.env`);
      return callback(new Error(`Origen no permitido por CORS: ${origin}`));
    },
  })
);
app.use(express.json({ limit: "100kb" }));

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, provider: PROVIDER, hasKey: Boolean(process.env.OPENAI_API_KEY) });
});

// Separate counters: chat gets RATE_LIMIT_PER_MINUTE, voice and microphone get twice that.
const chatLimit = Number(process.env.RATE_LIMIT_PER_MINUTE) || 20;
app.use("/api/chat", rateLimit({ max: chatLimit }));
app.use(["/api/tts", "/api/stt"], rateLimit({ max: chatLimit * 2 }));
app.use("/api", chatRouter);
app.use("/api", voiceRouter);

// Unknown route inside /api
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "not_found", message: "Esa ruta de la API no existe." });
});

// Errors as JSON, with friendly messages to show in the bubble.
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
  // OpenAI SDK errors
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
  console.log(`API ready at http://localhost:${PORT}  (try /api/health)`);
  console.log(`CORS: any localhost${allowedOrigins.length ? ` + ${allowedOrigins.join(", ")}` : ""}`);
});
server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    console.error(`Port ${PORT} is already in use. Close the other app or change PORT in backend/.env (and apiBase in frontend/js/config.js).`);
  } else {
    console.error(err);
  }
  process.exit(1);
});
