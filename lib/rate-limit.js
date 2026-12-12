/**
 * Best-effort per-IP limiter for our own API routes (in-memory, per serverless instance).
 * Protects the shared Coingecko credit budget from a single client hammering the app.
 */
const WINDOW_MS = 60_000;
const LIMIT = 30;
/** @type {Map<string, {start:number, n:number}>} */
const hits = new Map();

/** @param {Request} req @returns {{ok: boolean, retryAfter: number}} */
export function checkRate(req) {
  const ip = (req.headers.get("x-forwarded-for") || "local").split(",")[0].trim();
  const now = Date.now();
  const rec = hits.get(ip);
  if (!rec || now - rec.start > WINDOW_MS) { hits.set(ip, { start: now, n: 1 }); if (hits.size > 5000) hits.clear(); return { ok: true, retryAfter: 0 }; }
  rec.n++;
  return rec.n > LIMIT ? { ok: false, retryAfter: Math.ceil((rec.start + WINDOW_MS - now) / 1000) } : { ok: true, retryAfter: 0 };
}
