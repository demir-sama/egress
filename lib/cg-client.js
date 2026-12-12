/**
 * Coingecko API client (server only). The single place that knows the API keys.
 *
 * Tiers
 * - "pro":  COINGECKO_API_KEY on pro-api.coingecko.com (Analyst plan; hackathon key ends 31 Dec 2026).
 * - "demo": COINGECKO_DEMO_API_KEY on api.coingecko.com (free Demo plan, 100 calls/min, fewer endpoints).
 * - "none": no usable key. Callers fall back to the recorded snapshot where they can.
 * COINGECKO_TIER=demo forces Demo mode (for testing). If the pro key starts returning 401/403
 * (expired or revoked), the client switches this instance to Demo for 10 minutes and logs it.
 *
 * Reliability
 * - 60 s TTL cache (500 entries) + in-flight de-duplication, keyed per tier.
 * - Max 6 concurrent upstream calls, 8 s timeout, one retry on 429 / 5xx / timeout.
 */
import { log } from "./log";

const HOSTS = { pro: "https://pro-api.coingecko.com/api/v3", demo: "https://api.coingecko.com/api/v3" };
const HEADERS = { pro: "x-cg-pro-api-key", demo: "x-cg-demo-api-key" };
const TTL_MS = 60_000;
const MAX_ENTRIES = 500;
const MAX_CONCURRENT = 6;
const TIMEOUT_MS = 8_000;
const PRO_COOLDOWN_MS = 10 * 60_000;

/** @type {Map<string, {at:number, value:any}>} */
const cache = new Map();
/** @type {Map<string, Promise<any>>} */
const inflight = new Map();
let active = 0;
/** @type {Array<() => void>} */
const queue = [];
let proDisabledUntil = 0;

export class CoingeckoError extends Error {
  /** @param {string} message @param {number} status */
  constructor(message, status) { super(message); this.status = status; }
}

/** @typedef {"pro"|"demo"|"none"} Tier */

/** Which tier this instance will use right now. @returns {Tier} */
export function currentTier() {
  const forced = process.env.COINGECKO_TIER;
  const hasPro = Boolean(process.env.COINGECKO_API_KEY);
  const hasDemo = Boolean(process.env.COINGECKO_DEMO_API_KEY);
  if (forced === "demo") return hasDemo ? "demo" : "none";
  if (forced === "demo-sim") return hasPro ? "pro" : "none"; // local test switch: Demo code path, pro transport
  if (hasPro && Date.now() >= proDisabledUntil) return "pro";
  return hasDemo ? "demo" : "none";
}

async function slot() {
  if (active < MAX_CONCURRENT) { active++; return; }
  await new Promise((resolve) => queue.push(resolve));
  active++;
}
function release() { active--; const next = queue.shift(); if (next) next(); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** @param {"pro"|"demo"} tier @param {string} path */
async function fetchOnce(tier, path) {
  const key = tier === "pro" ? process.env.COINGECKO_API_KEY : process.env.COINGECKO_DEMO_API_KEY;
  if (!key) throw new CoingeckoError("missing_key", 0);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(HOSTS[tier] + path, { headers: { [HEADERS[tier]]: key, accept: "application/json" }, signal: ctrl.signal, cache: "no-store" });
    if (!r.ok) throw new CoingeckoError("cg_" + r.status, r.status);
    return await r.json();
  } catch (e) {
    if (e instanceof CoingeckoError) throw e;
    throw new CoingeckoError(e?.name === "AbortError" ? "timeout" : "network", 0);
  } finally { clearTimeout(timer); }
}

/** @param {"pro"|"demo"} tier @param {string} path */
async function fetchWithRetry(tier, path) {
  await slot();
  try {
    try { return await fetchOnce(tier, path); }
    catch (e) {
      if (e.status === 429 || e.status >= 500 || e.message === "timeout") {
        log("warn", "cg.retry", { tier, status: e.status, reason: e.message, path: path.split("?")[0].replace(/[1-9A-HJ-NP-Za-km-z]{32,44}/g, ":addr") });
        await sleep(e.status === 429 ? 1200 : 400);
        return await fetchOnce(tier, path);
      }
      throw e;
    }
  } finally { release(); }
}

/**
 * GET a Coingecko path on the current tier, with caching, de-duplication and one retry.
 * @param {string} path e.g. "/onchain/networks/solana/tokens/{mint}/info"
 * @returns {Promise<any>}
 */
export async function cgGet(path) {
  const tier = currentTier();
  if (tier === "none") throw new CoingeckoError("missing_key", 0);
  const ck = tier + path;
  const hit = cache.get(ck);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
  if (inflight.has(ck)) return inflight.get(ck);
  const p = fetchWithRetry(tier, path).catch((e) => {
    if (tier === "pro" && (e.status === 401 || e.status === 403) && process.env.COINGECKO_DEMO_API_KEY) {
      proDisabledUntil = Date.now() + PRO_COOLDOWN_MS;
      log("error", "cg.pro_key_rejected", { status: e.status, switchedTo: "demo" });
    }
    throw e;
  });
  inflight.set(ck, p);
  try {
    const value = await p;
    if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value);
    cache.set(ck, { at: Date.now(), value });
    return value;
  } finally { inflight.delete(ck); }
}

/** Which code path the data layer should follow (Demo path also under the demo-sim test switch). */
export function dataPath() { return process.env.COINGECKO_TIER === "demo-sim" ? "demo" : currentTier(); }

/** Test hook. */
export function _resetCache() { cache.clear(); inflight.clear(); proDisabledUntil = 0; }
