// Frontend configuration: where the API lives.
//
// apiBase is decided like this, in this order:
//   1. ?offline in the URL            → null (to test the serverless mode locally).
//   2. localhost or 127.0.0.1         → the local backend (npm run dev).
//   3. <meta name="aia-api-base" …>   → that URL, when the backend lives on a domain:
//        <meta name="aia-api-base" content="https://api.your-domain.com/api" />
//      (also add the page's domain to CORS_ORIGINS in backend/.env).
//   4. Any other site                 → null: static site, js/demo/local-brain.js replies.
const LOCAL_API = "http://localhost:3000/api";

function resolveApiBase() {
  if (new URLSearchParams(location.search).has("offline")) return null;
  if (location.hostname === "localhost" || location.hostname === "127.0.0.1") {
    // If the page itself is served on the backend's port (for example with `npx serve`),
    // the API can't be there: it is treated as a static site.
    return location.port === new URL(LOCAL_API).port ? null : LOCAL_API;
  }
  const meta = document.querySelector('meta[name="aia-api-base"]')?.content.trim();
  return meta ? meta.replace(/\/+$/, "") : null;
}

export const config = {
  apiBase: resolveApiBase(),
};
