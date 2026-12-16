// Configuración del frontend: dónde vive la API.
//
// apiBase se decide así, en este orden:
//   1. ?offline en la URL             → null (para probar en local el modo sin servidor).
//   2. localhost o 127.0.0.1          → el backend local (npm run dev).
//   3. <meta name="aia-api-base" …>   → esa URL, cuando el backend viva en un dominio:
//        <meta name="aia-api-base" content="https://api.tu-dominio.com/api" />
//      (agrega también el dominio de la página a CORS_ORIGINS en backend/.env).
//   4. Cualquier otro sitio           → null: sitio estático, responde js/demo/local-brain.js.
const LOCAL_API = "http://localhost:3000/api";

function resolveApiBase() {
  if (new URLSearchParams(location.search).has("offline")) return null;
  if (location.hostname === "localhost" || location.hostname === "127.0.0.1") {
    // Si la página misma se sirve en el puerto del backend (por ejemplo con `npx serve`),
    // ahí no puede estar la API: se trata como sitio estático.
    return location.port === new URL(LOCAL_API).port ? null : LOCAL_API;
  }
  const meta = document.querySelector('meta[name="aia-api-base"]')?.content.trim();
  return meta ? meta.replace(/\/+$/, "") : null;
}

export const config = {
  apiBase: resolveApiBase(),
};
