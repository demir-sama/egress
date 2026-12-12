/**
 * Best-effort limiter for our own API routes (in-memory, per serverless instance).
 * - Per IP: 30 requests per rolling minute (sliding window of timestamps).
 * - Per instance: 240 requests per minute in total, so a burst from many IPs cannot drain
 *   the shared Coingecko budget (500/min on Analyst, 100/min on Demo).
 * Serverless instances do not share memory; this bounds abuse per instance, and the
 * upstream client's cache and concurrency cap bound it further. Documented in the README.
 */
const WINDOW_MS = 60_000;
const PER_IP = 30;
const GLOBAL = 240;
const MAX_IPS = 5000;
/** @type {Map<string, number[]>} */
const hits = new Map();
/** @type {number[]} */
let all = [];

/** @param {Request} req */
export function clientIp(req) {
  return (req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for") || "local").split(",")[0].trim().slice(0, 64);
}

/** @param {Request} req @param {{cost?: number}} [opts] @returns {{ok: boolean, retryAfter: number, scope?: string}} */
export function checkRate(req, opts = {}) {
  const now = Date.now();
  const cost = opts.cost || 1;
  all = all.filter((t) => now - t < WINDOW_MS);
  if (all.length + cost > GLOBAL) return { ok: false, retryAfter: Math.ceil((all[0] + WINDOW_MS - now) / 1000) || 5, scope: "global" };
  const ip = clientIp(req);
  const list = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  if (list.length + cost > PER_IP) { hits.set(ip, list); return { ok: false, retryAfter: Math.ceil((list[0] + WINDOW_MS - now) / 1000) || 5, scope: "ip" }; }
  for (let i = 0; i < cost; i++) { list.push(now); all.push(now); }
  if (!hits.has(ip) && hits.size >= MAX_IPS) hits.delete(hits.keys().next().value);
  hits.set(ip, list);
  return { ok: true, retryAfter: 0 };
}

/** Test hook. */
export function _resetRate() { hits.clear(); all = []; }
