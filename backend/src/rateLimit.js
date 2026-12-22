// Very simple in-memory rate limit: N requests per minute per IP.
import { msg, requestLang } from "./i18n.js";

export function rateLimit({ max = 20, windowMs = 60_000 } = {}) {
  const hits = new Map();
  setInterval(() => hits.clear(), windowMs).unref();
  return (req, res, next) => {
    const key = req.ip || "local";
    const count = (hits.get(key) || 0) + 1;
    hits.set(key, count);
    if (count > max) {
      return res.status(429).json({
        error: "rate_limited",
        message: msg(requestLang(req), "rateLimited"),
      });
    }
    next();
  };
}
