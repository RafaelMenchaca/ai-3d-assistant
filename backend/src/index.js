import "dotenv/config";
import express from "express";
import cors from "cors";
import { chatRouter } from "./routes/chat.js";
import { voiceRouter } from "./routes/voice.js";
import { rateLimit } from "./rateLimit.js";
import { msg, requestLang } from "./i18n.js";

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
      // A code of its own, so describeError doesn't depend on the text of the message.
      return callback(Object.assign(new Error(`Origin not allowed by CORS: ${origin}`), { code: "cors", origin }));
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
app.use("/api", (req, res) => {
  res.status(404).json({ error: "not_found", message: msg(requestLang(req), "notFound") });
});

// Errors as JSON, with friendly messages to show in the bubble.
app.use((err, req, res, _next) => {
  const { status, code, message } = describeError(err, requestLang(req));
  if (status >= 500) console.error(`[api] ${code}:`, err.message);
  res.status(status).json({ error: code, message });
});

// Setup problems (key, model) are for the developer: English only.
function describeError(err, lang) {
  if (err.code === "cors") {
    return { status: 403, code: "cors", message: msg(lang, "cors", { origin: err.origin }) };
  }
  if (err.code === "missing_api_key") {
    return {
      status: 503,
      code: "missing_api_key",
      message: "I don't have my AI key yet. Put it in backend/.env (OPENAI_API_KEY) and restart the backend.",
    };
  }
  // The body was too large to read, so it may not have a lang (then it's English).
  if (err.type === "entity.too.large") {
    return { status: 413, code: "too_large", message: msg(lang, "tooLarge") };
  }
  // OpenAI SDK errors
  if (err.status === 401) {
    return { status: 502, code: "invalid_api_key", message: "My AI key doesn't work. Check OPENAI_API_KEY in backend/.env." };
  }
  if (err.status === 429) {
    return { status: 429, code: "provider_rate_limited", message: msg(lang, "providerBusy") };
  }
  if (err.status === 404 || err.code === "model_not_found") {
    return { status: 502, code: "model_not_found", message: "I can't find the AI model. Check CHAT_MODEL, TTS_MODEL or STT_MODEL in backend/.env." };
  }
  if (err.code === "timeout") {
    return { status: 504, code: "timeout", message: msg(lang, "serverError") };
  }
  if (err.code === "not_implemented") {
    return { status: 501, code: "not_implemented", message: err.message };
  }
  if (err.status && err.status < 500) {
    return { status: err.status, code: err.code || "bad_request", message: err.message };
  }
  return { status: 500, code: "server_error", message: msg(lang, "serverError") };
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
