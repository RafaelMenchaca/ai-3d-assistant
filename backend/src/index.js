import "dotenv/config";
import express from "express";
import cors from "cors";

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
  res.json({ ok: true, provider: PROVIDER });
});

// Ruta desconocida dentro de /api
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "not_found", message: "Esa ruta de la API no existe." });
});

// Errores en JSON
app.use((err, _req, res, _next) => {
  const status = err.status || (err.message?.startsWith("Origen no permitido") ? 403 : 500);
  res.status(status).json({ error: "server_error", message: err.message || "Error inesperado." });
});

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
