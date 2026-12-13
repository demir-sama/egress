/**
 * Exit health history: pure helpers (no I/O). Egress snapshots are recorded by the server about once a day
 * (Vercel Cron); CoinGecko OHLCV backfill is past trading activity only and is never mixed with Egress snapshots.
 * Every cost keeps its measurement name: execution shortfall (live Jupiter quote vs CoinGecko price x amount),
 * Jupiter price impact (as reported, comparison only) or estimated pool impact (model, used without a quote).
 */

/** Sizes recorded in each snapshot. */
export const SNAP_SIZES = [100, 1000, 10000];
/** Most mints the shared watch list holds. */
export const WATCH_CAP = 150;
/** Cron shards (one Vercel Cron entry each, once a day on Hobby). */
export const SHARDS = 4;
/** A token checked within this window is skipped by the daily job. */
export const RECHECK_MS = 20 * 3600_000;
/** Cost change below this (fraction, 0.0025 = 0.25 points) counts as steady. */
export const STEADY = 0.0025;
/** Tokens watched from day one: the demo token, BONK, JUP, wrapped SOL and the demo wallet's tokens. */
export const SEED_MINTS = [
  "DtcicPCKTKeAh7TDEzTym3hXeoHAoMiBdYJhMYxZpump", // CBUCKS (demo token)
  "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", // BONK
  "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", // JUP
  "So11111111111111111111111111111111111111112", // wrapped SOL
  "7JA5eZdCzztSfQbJvS8aVVxMFfd81Rs9VvwnocV1mKHu", // GEOD
  "5UUH9RTDiSpq6HKS6bp4NdU9PNJpXRXuiw6ShBTBhgH2", // TROLL
  "cpdTa5F3Trz2h5vvFfHT7jSM7F5CGvzxfQQRnaQpump", // DOCTORDOOM
  "Gci6mHTkjFLoUcJSptmAEu4fRCC9XUpChCatLPYBDfux", // BODO
  "HgKjC2bdRuLKmNBiwZXYFJLyUoZAqb8reUXFLEjdbonk", // Stimmy
];

const MINT = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
/** A watchable token mint (native SOL's system address is not a token). @param {unknown} m */
export function isWatchableMint(m) { return typeof m === "string" && MINT.test(m) && m !== "11111111111111111111111111111111"; }

/** Stable shard for a mint. @param {string} mint @param {number} [n] */
export function shardOf(mint, n = SHARDS) {
  let h = 0;
  for (let i = 0; i < mint.length; i++) h = (h * 31 + mint.charCodeAt(i)) >>> 0;
  return h % n;
}

/**
 * Compact rung for storage, from a lib/ladder.js rungRow. Names stay apart: es = execution shortfall (fraction),
 * jpi = Jupiter price impact as reported, epi = estimated pool impact (model).
 * @param {any} r
 */
export function compactRung(r) {
  return {
    usd: r.usd, basis: r.basis, measure: r.measure || null,
    es: r.executionShortfall ? r.executionShortfall.pct : null,
    esUsd: r.executionShortfall ? r.executionShortfall.usd : null,
    jpi: r.jupiterPriceImpact ?? null,
    epi: r.estimatedPoolImpact ?? null,
    receive: r.receive ?? null,
  };
}

/**
 * The cost that drives the verdict at one size, with its measurement name.
 * @param {any} snap @param {number} usd
 * @returns {{ kind: "executionShortfall"|"estimatedPoolImpact"|"noRoute"|null, value: number|null, jpi: number|null }}
 */
export function costAt(snap, usd) {
  const r = (snap?.rungs || []).find((x) => x.usd === usd);
  if (!r) return { kind: null, value: null, jpi: null };
  if (r.basis === "noroute") return { kind: "noRoute", value: null, jpi: null };
  if (r.basis === "quote" && r.es != null) return { kind: "executionShortfall", value: r.es, jpi: r.jpi ?? null };
  if (r.basis === "estimate" && r.epi != null) return { kind: "estimatedPoolImpact", value: r.epi, jpi: null };
  return { kind: null, value: null, jpi: null };
}

/**
 * Is the exit getting easier or harder at one size? Compares like with like only: the latest point's measurement
 * against the earliest point that used the same measurement. Losing or gaining a route is always a change.
 * @param {any[]} snaps oldest first @param {number} [usd]
 * @returns {{ direction: "easier"|"harder"|"steady"|"unknown", measure: string|null, from: number|null, to: number|null, delta: number|null, since: string|null, points: number, why: string }}
 */
export function exitTrend(snaps, usd = 1000) {
  const pts = (snaps || []).map((s) => ({ at: s.at, ...costAt(s, usd) })).filter((p) => p.kind);
  const none = (why) => ({ direction: "unknown", measure: pts.at(-1)?.kind || null, from: null, to: pts.at(-1)?.value ?? null, delta: null, since: null, points: pts.length, why });
  if (pts.length < 2) return none("Needs at least two daily checks.");
  const last = pts.at(-1);
  if (last.kind === "noRoute") {
    const hadRoute = pts.slice(0, -1).find((p) => p.kind !== "noRoute");
    return hadRoute ? { direction: "harder", measure: "noRoute", from: hadRoute.value, to: null, delta: null, since: hadRoute.at, points: pts.length, why: "Jupiter found a route before and finds none now." } : { ...none("No route at any check."), direction: "steady" };
  }
  const lostRoute = pts.slice(0, -1).find((p) => p.kind === "noRoute");
  const first = pts.find((p) => p.kind === last.kind);
  if (first === last) {
    if (lostRoute) return { direction: "easier", measure: last.kind, from: null, to: last.value, delta: null, since: lostRoute.at, points: pts.length, why: "Jupiter had no route before and finds one now." };
    return none("Earlier checks used a different measurement, so they are not compared.");
  }
  const delta = last.value - first.value;
  const direction = Math.abs(delta) < STEADY ? "steady" : delta > 0 ? "harder" : "easier";
  return { direction, measure: last.kind, from: first.value, to: last.value, delta, since: first.at, points: pts.length, why: "" };
}

/** Verdict changes between consecutive snapshots, oldest first. @param {any[]} snaps */
export function verdictChanges(snaps) {
  const out = [];
  for (let i = 1; i < (snaps || []).length; i++) {
    const a = snaps[i - 1], b = snaps[i];
    if (a.verdict && b.verdict && a.verdict !== b.verdict) out.push({ at: b.at, from: a.verdict, to: b.verdict });
  }
  return out;
}

/**
 * CoinGecko OHLCV day rows -> oldest-first backfill of trading activity. Today's unfinished day is dropped.
 * Labelled backfill everywhere: it is past price and volume, not exit cost.
 * @param {any[]} list ohlcv_list rows [time, open, high, low, close, volumeUsd], newest first
 */
export function backfillSeries(list) {
  const rows = (list || []).filter((r) => Array.isArray(r) && r.length >= 6).map((r) => ({ t: Number(r[0]) * 1000, close: Number(r[4]), vol: Number(r[5]) }))
    .filter((r) => Number.isFinite(r.t) && Number.isFinite(r.close));
  return rows.slice(1).reverse().map((r) => ({ ...r, source: "backfill" }));
}

/**
 * What to tell a returning visitor about one watched token (in-app only).
 * @param {any} latest newest snapshot @param {{ id?: number, verdict?: string, cost?: number|null, kind?: string|null }|null} seen what they last saw
 */
export function alertFor(latest, seen) {
  if (!latest || !seen || seen.id === latest.id) return null;
  const now = costAt(latest, 1000);
  if (seen.verdict && latest.verdict && seen.verdict !== latest.verdict) return { type: "verdict", from: seen.verdict, to: latest.verdict };
  if (seen.kind && now.kind === seen.kind && seen.cost != null && now.value != null && Math.abs(now.value - seen.cost) >= 0.01) return { type: "cost", measure: now.kind, from: seen.cost, to: now.value };
  return null;
}
