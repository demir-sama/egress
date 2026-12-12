/**
 * Coingecko Pro API client (server only).
 *
 * - The key is read from process.env.COINGECKO_API_KEY and never leaves the server.
 * - In-memory TTL cache + in-flight de-duplication: repeat views of the same wallet within
 *   the TTL cost zero credits, and parallel requests for the same path share one call.
 * - Concurrency cap keeps one wallet scan well under the 500 requests/minute plan limit.
 * - A 429 or 5xx is retried once after a short back-off; after that the caller falls back.
 */

const BASE = "https://pro-api.coingecko.com/api/v3";
const TTL_MS = 60_000;
const MAX_ENTRIES = 500;
const MAX_CONCURRENT = 6;
const TIMEOUT_MS = 8_000;

/** @type {Map<string, {at:number, value:any}>} */
const cache = new Map();
/** @type {Map<string, Promise<any>>} */
const inflight = new Map();
let active = 0;
/** @type {Array<() => void>} */
const queue = [];

export class CoingeckoError extends Error {
  /** @param {string} message @param {number} status */
  constructor(message, status) { super(message); this.status = status; }
}

async function slot() {
  if (active < MAX_CONCURRENT) { active++; return; }
  await new Promise((resolve) => queue.push(resolve));
  active++;
}
function release() { active--; const next = queue.shift(); if (next) next(); }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchOnce(path) {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) throw new CoingeckoError("missing_key", 0);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(BASE + path, { headers: { "x-cg-pro-api-key": key, accept: "application/json" }, signal: ctrl.signal, cache: "no-store" });
    if (!r.ok) throw new CoingeckoError("cg_" + r.status, r.status);
    return await r.json();
  } catch (e) {
    if (e instanceof CoingeckoError) throw e;
    throw new CoingeckoError(e?.name === "AbortError" ? "timeout" : "network", 0);
  } finally { clearTimeout(timer); }
}

/**
 * GET a Coingecko path with caching, de-duplication, concurrency limit and one retry.
 * @param {string} path e.g. "/onchain/networks/solana/tokens/{mint}/info"
 * @returns {Promise<any>}
 */
export async function cgGet(path) {
  const hit = cache.get(path);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
  if (inflight.has(path)) return inflight.get(path);
  const p = (async () => {
    await slot();
    try {
      try { return await fetchOnce(path); }
      catch (e) {
        if (e.status === 429 || e.status >= 500 || e.message === "timeout") { await sleep(e.status === 429 ? 1200 : 400); return await fetchOnce(path); }
        throw e;
      }
    } finally { release(); }
  })();
  inflight.set(path, p);
  try {
    const value = await p;
    if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value);
    cache.set(path, { at: Date.now(), value });
    return value;
  } finally { inflight.delete(path); }
}

/** Test hook. */
export function _resetCache() { cache.clear(); inflight.clear(); }
