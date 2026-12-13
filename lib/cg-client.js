/**
 * Coingecko API client (server only). The single place that knows the API keys.
 *
 * Plans
 * - "demo": free Demo plan, CG_DEMO_KEY (or COINGECKO_DEMO_API_KEY) on api.coingecko.com,
 *   header x-cg-demo-api-key. About 10,000 credits a month and 100 calls a minute.
 *   PRIMARY after the schedule cutoff (see below).
 * - "pro": Analyst plan, COINGECKO_API_KEY on pro-api.coingecko.com, header x-cg-pro-api-key.
 *   PRIMARY until the schedule cutoff, and BACKUP after it: used per call when a Demo call
 *   fails, is rate limited or the credits run out. The hackathon Analyst key ends 31 Dec 2026.
 *
 * Schedule (no action needed at judging time)
 * - Analyst primary until the end of 22 Dec 2026 WAT (judging), then Demo primary.
 * - COINGECKO_DEMO_FROM moves the cutoff (any date Date.parse accepts); default 2026-12-22T23:59:59+01:00.
 * - COINGECKO_PLAN=demo or =analyst fixes the plan by hand; unset or "auto" follows the schedule.
 * - "none": no key set (a fresh clone). Checked 13 Dec 2026: CoinGecko's onchain endpoints answer 401 "Requests without
 *   API key are not allowed" (an earlier 200 was a CDN-cached copy), so live token checks need a free Demo key. The demo
 *   token and demo wallet fall back to the recorded snapshot. COINGECKO_KEYLESS=1 opts in to trying the keyless public
 *   API anyway (one call at a time, long cache, one retry on 429); a 401 there is reported as "needs_key".
 * COINGECKO_TIER=demo forces Demo only (tests); COINGECKO_PLAN fixes the plan when set to demo or analyst.
 *
 * Credit saving (Demo)
 * - Long per-path TTL cache (token info and pools 30 min, trades 10 min, prices 5 min) so repeat
 *   checks cost nothing; in-flight de-duplication; routes also set CDN cache headers.
 * - On Analyst-primary the TTL stays 60 s.
 *
 * Reliability: max 6 concurrent calls, 8 s timeout, one retry on 5xx/timeout (and on 429 when
 * there is no backup plan to switch to). A 429 puts the Demo plan on a short cooldown, a bad
 * key a longer one, so traffic goes to the backup instead of hammering a plan that is out.
 */
import { log } from "./log.js";

const HOSTS = { pro: "https://pro-api.coingecko.com/api/v3", demo: "https://api.coingecko.com/api/v3" };
const HEADERS = { pro: "x-cg-pro-api-key", demo: "x-cg-demo-api-key" };
const MAX_ENTRIES = 1500;
const MAX_CONCURRENT = 6;
const TIMEOUT_MS = 8_000;
/** Keyless public API: low, shared rate limit, so one call at a time, a long cache and one polite retry on 429. */
export const KEYLESS = Object.freeze({ host: "https://api.coingecko.com/api/v3", retryMs: 1500, ttlMs: 10 * 60_000 });
export const COOLDOWN = Object.freeze({ rateLimitMs: 60_000, creditsMs: 60 * 60_000, badKeyMs: 10 * 60_000 });

/** @type {Map<string, {at:number, ttl:number, value:any}>} */
const cache = new Map();
/** @type {Map<string, Promise<any>>} */
const inflight = new Map();
let active = 0;
/** @type {Array<() => void>} */
const queue = [];
const disabledUntil = { demo: 0, pro: 0 };
const stats = { demo: 0, pro: 0, keyless: 0, cacheHits: 0, fallbacks: 0 };
let keylessBusy = Promise.resolve();

export class CoingeckoError extends Error {
  /** @param {string} message @param {number} status @param {string} [detail] */
  constructor(message, status, detail = "") { super(message); this.status = status; this.detail = detail; }
}

/** @typedef {"pro"|"demo"|"none"} Tier */

/** @returns {{demo: string, pro: string}} */
function keys() {
  return { demo: process.env.CG_DEMO_KEY || process.env.COINGECKO_DEMO_API_KEY || "", pro: process.env.COINGECKO_API_KEY || "" };
}
const has = (/** @type {"demo"|"pro"} */ t) => Boolean(keys()[t]);
const usable = (/** @type {"demo"|"pro"} */ t) => has(t) && Date.now() >= disabledUntil[t];

/** Default moment the free Demo plan becomes primary: end of 22 Dec 2026, WAT (UTC+1). */
export const DEMO_FROM_DEFAULT = "2026-12-22T23:59:59+01:00";

/** The configured cutoff in ms. An unreadable COINGECKO_DEMO_FROM falls back to the default. */
export function demoFrom() {
  const t = Date.parse(process.env.COINGECKO_DEMO_FROM || DEMO_FROM_DEFAULT);
  return Number.isNaN(t) ? Date.parse(DEMO_FROM_DEFAULT) : t;
}

/** The plan that should be primary now: a fixed COINGECKO_PLAN wins, otherwise the date schedule. @returns {"demo"|"analyst"} */
export function primaryPlan(now = Date.now()) {
  const fixed = (process.env.COINGECKO_PLAN || "").trim().toLowerCase();
  if (fixed === "demo" || fixed === "analyst") return fixed;
  if (!has("demo")) return "analyst";
  return now > demoFrom() ? "demo" : "analyst";
}

/** Which tier a call uses right now. @returns {Tier} */
export function currentTier() {
  const forced = process.env.COINGECKO_TIER;
  if (forced === "demo") return has("demo") ? "demo" : "none";
  if (forced === "demo-sim") return has("pro") ? "pro" : "none"; // local test switch: Demo code path, pro transport
  const plan = primaryPlan();
  const order = plan === "demo" ? ["demo", "pro"] : ["pro", "demo"];
  for (const t of order) if (usable(/** @type {"demo"|"pro"} */ (t))) return /** @type {Tier} */ (t);
  return has(/** @type {"demo"|"pro"} */ (order[0])) ? /** @type {Tier} */ (order[0]) : has(/** @type {"demo"|"pro"} */ (order[1])) ? /** @type {Tier} */ (order[1]) : "none";
}

/** True when the Analyst plan can still serve calls (backup for Demo). */
export function backupAvailable() { return process.env.COINGECKO_TIER !== "demo" && usable("pro"); }

/** True while Demo is the primary plan (drives the long cache). */
function demoPrimary() { return currentTier() === "demo" || (has("demo") && primaryPlan() === "demo"); }

/** True when a fresh clone with no key may still call CoinGecko's keyless public API. */
export function keylessAllowed() { return !has("demo") && !has("pro") && process.env.COINGECKO_KEYLESS === "1" && !process.env.COINGECKO_TIER; }

/**
 * One keyless call, serialised (one at a time), with one retry after 1.5 s on a 429.
 * A 401 means this endpoint needs a key: thrown as "needs_key" so callers can say so plainly.
 * @param {string} path
 */
async function fetchKeyless(path) {
  const run = async () => {
    for (let attempt = 0; attempt < 2; attempt++) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
      try {
        const r = await fetch(KEYLESS.host + path, { headers: { accept: "application/json" }, signal: ctrl.signal, cache: "no-store" });
        if (r.ok) { stats.keyless++; return await r.json(); }
        if (r.status === 401 || r.status === 403) throw new CoingeckoError("needs_key", 401, "endpoint needs a CoinGecko API key");
        if (r.status === 429 && attempt === 0) { await sleep(KEYLESS.retryMs); continue; }
        throw new CoingeckoError("cg_" + r.status, r.status);
      } catch (e) {
        if (e instanceof CoingeckoError) throw e;
        throw new CoingeckoError(e?.name === "AbortError" ? "timeout" : "network", 0);
      } finally { clearTimeout(timer); }
    }
    throw new CoingeckoError("cg_429", 429);
  };
  const p = keylessBusy.then(run, run);
  keylessBusy = p.catch(() => undefined);
  return p;
}

/** Cache lifetime per path. Long on the Demo plan because credits are scarce. @param {string} path */
export function ttlFor(path) {
  if (!demoPrimary()) return 60_000;
  const p = path.split("?")[0];
  if (/\/(info|pools)$/.test(p)) return 30 * 60_000;
  if (/\/trades$/.test(p)) return 10 * 60_000;
  return 5 * 60_000;
}

/** Debug-safe counters: how many upstream calls each plan served. Never contains key material. */
export function cgStats() {
  const now = Date.now();
  return { ...stats, tier: currentTier(), plan: primaryPlan(), planSetting: process.env.COINGECKO_PLAN || "auto", demoFrom: new Date(demoFrom()).toISOString(), demoKey: has("demo"), backupKey: has("pro"), keyless: keylessAllowed(), demoCooldownSec: Math.max(0, Math.round((disabledUntil.demo - now) / 1000)), proCooldownSec: Math.max(0, Math.round((disabledUntil.pro - now) / 1000)) };
}
/** Which plan served the calls made since a snapshot of cgStats(). @param {{demo:number,pro:number}} before */
export function planSince(before) {
  const d = stats.demo - before.demo, p = stats.pro - before.pro;
  if (d > 0 && p > 0) return "demo+analyst-backup";
  if (d > 0) return "demo";
  if (p > 0) return "analyst";
  return "cache";
}

async function slot() {
  if (active < MAX_CONCURRENT) { active++; return; }
  await new Promise((resolve) => queue.push(resolve));
  active++;
}
function release() { active--; const next = queue.shift(); if (next) next(); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const redact = (/** @type {string} */ p) => p.split("?")[0].replace(/[1-9A-HJ-NP-Za-km-z]{32,44}/g, ":addr");

/** @param {"pro"|"demo"} tier @param {string} path */
async function fetchOnce(tier, path) {
  const key = keys()[tier];
  if (!key) throw new CoingeckoError("missing_key", 0);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(HOSTS[tier] + path, { headers: { [HEADERS[tier]]: key, accept: "application/json" }, signal: ctrl.signal, cache: "no-store" });
    if (!r.ok) {
      const j = await r.json().catch(() => null);
      const detail = String(j?.status?.error_message || j?.error?.message || j?.error || "").slice(0, 200);
      throw new CoingeckoError("cg_" + r.status, r.status, detail);
    }
    return await r.json();
  } catch (e) {
    if (e instanceof CoingeckoError) throw e;
    throw new CoingeckoError(e?.name === "AbortError" ? "timeout" : "network", 0);
  } finally { clearTimeout(timer); }
}

/** @param {"pro"|"demo"} tier @param {string} path @param {boolean} retry429 */
async function fetchWithRetry(tier, path, retry429) {
  await slot();
  try {
    try { return await fetchOnce(tier, path); }
    catch (e) {
      if ((e.status === 429 && retry429) || e.status >= 500 || e.message === "timeout") {
        log("warn", "cg.retry", { tier, status: e.status, reason: e.message, path: redact(path) });
        await sleep(e.status === 429 ? 1200 : 400);
        return await fetchOnce(tier, path);
      }
      throw e;
    }
  } finally { release(); }
}

/** Put a plan on cooldown when the failure says it is out or rejected, not when one endpoint is gated. @param {"pro"|"demo"} tier @param {CoingeckoError} e */
function noteFailure(tier, e) {
  const d = (e.detail || "").toLowerCase();
  const gated = /exclusive to|limited to pro|upgrade/.test(d); // endpoint needs a higher plan; the key itself is fine
  let ms = 0;
  if (e.status === 429) ms = /month|credit|quota/.test(d) ? COOLDOWN.creditsMs : COOLDOWN.rateLimitMs;
  else if ((e.status === 400 || e.status === 401 || e.status === 403) && !gated) ms = COOLDOWN.badKeyMs;
  if (ms && keys()[tier]) {
    disabledUntil[tier] = Date.now() + ms;
    log("error", "cg.plan_cooldown", { tier, status: e.status, seconds: Math.round(ms / 1000), backup: tier === "demo" ? has("pro") : has("demo") });
  }
}

/** One call on the chosen tier, then on the other plan if that one is configured and the failure is plan-related. */
async function fetchTiered(/** @type {"pro"|"demo"} */ tier, /** @type {string} */ path, /** @type {boolean} */ pinned) {
  const alt = tier === "demo" ? "pro" : "demo";
  const canAlt = !pinned && has(alt) && process.env.COINGECKO_TIER !== "demo";
  try {
    const v = await fetchWithRetry(tier, path, !canAlt);
    stats[tier]++;
    return v;
  } catch (e) {
    if (!(e instanceof CoingeckoError)) throw e;
    noteFailure(tier, e);
    const planFailure = e.status === 429 || e.status === 400 || e.status === 401 || e.status === 403 || e.status >= 500 || e.status === 0;
    // Analyst-primary only switches to Demo when the Analyst key itself was rejected.
    const allowed = tier === "demo" ? planFailure : e.status === 401 || e.status === 403;
    if (!canAlt || !allowed || !(tier === "demo" ? usable("pro") : usable("demo"))) throw e;
    log("warn", "cg.fallback", { from: tier, to: alt, status: e.status, path: redact(path) });
    const v = await fetchWithRetry(alt, path, true);
    stats[alt]++; stats.fallbacks++;
    return v;
  }
}

/**
 * GET a Coingecko path with caching, de-duplication, one retry and automatic backup plan.
 * @param {string} path e.g. "/onchain/networks/solana/tokens/{mint}/info"
 * @param {{ tier?: "pro"|"demo" }} [opts] pin the plan for endpoints only one plan has (wallet balances)
 * @returns {Promise<any>}
 */
export async function cgGet(path, opts = {}) {
  let tier = opts.tier || currentTier();
  if (opts.tier && !has(opts.tier)) throw new CoingeckoError("missing_key", 0);
  const keyless = tier === "none";
  if (keyless && !keylessAllowed()) throw new CoingeckoError("missing_key", 0);
  const ck = (opts.tier ? opts.tier + ":" : keyless ? "keyless:" : "") + path;
  const hit = cache.get(ck);
  if (hit && Date.now() - hit.at < hit.ttl) { stats.cacheHits++; return hit.value; }
  if (inflight.has(ck)) return inflight.get(ck);
  const p = keyless ? fetchKeyless(path) : fetchTiered(/** @type {"pro"|"demo"} */ (tier), path, Boolean(opts.tier));
  inflight.set(ck, p);
  try {
    const value = await p;
    if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value);
    cache.set(ck, { at: Date.now(), ttl: keyless ? KEYLESS.ttlMs : ttlFor(path), value });
    return value;
  } finally { inflight.delete(ck); }
}

/** When the cached copy of a path was fetched from CoinGecko (ISO), or null. Drives the data-freshness line. @param {string} path */
export function cachedAt(path) {
  const hit = cache.get(path) || cache.get("keyless:" + path);
  return hit ? new Date(hit.at).toISOString() : null;
}

/** Which code path the data layer should follow (Demo path also under the demo-sim test switch). */
export function dataPath() { return process.env.COINGECKO_TIER === "demo-sim" ? "demo" : currentTier(); }

/** Test hook. */
export function _resetCache() { cache.clear(); inflight.clear(); disabledUntil.demo = 0; disabledUntil.pro = 0; stats.demo = stats.pro = stats.keyless = stats.cacheHits = stats.fallbacks = 0; keylessBusy = Promise.resolve(); }
