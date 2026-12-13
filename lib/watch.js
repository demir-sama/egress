/**
 * Watchlist and "since last visit" logic: pure functions, no storage or DOM.
 * Storage lives in components/watch-store.js (localStorage, no accounts).
 */

/** @typedef {{ at: string, total: number, cleanExit: number, doors: Record<string, {symbol: string, verdict: string, value: number}> }} Snapshot */
/** @typedef {{ mint: string, symbol: string, from: string, to: string }} Move */

const RANK = { walk: 0, squeeze: 1, unknown: 1, stuck: 2 };

/**
 * Compact record of one wallet check, small enough for localStorage.
 * @param {{ holdings: Array<{address:string, symbol:string, verdict:string, value:number}>, total:number, cleanExit:number }} result
 * @param {string} [at] ISO time
 * @returns {Snapshot}
 */
export function snapshotOf(result, at = new Date().toISOString()) {
  /** @type {Snapshot["doors"]} */
  const doors = {};
  for (const h of result?.holdings || []) doors[h.address] = { symbol: h.symbol, verdict: h.verdict, value: Math.round((h.value || 0) * 100) / 100 };
  return { at, total: result?.total || 0, cleanExit: result?.cleanExit || 0, doors };
}

/**
 * What changed between two checks of the same wallet.
 * @param {Snapshot|null|undefined} prev
 * @param {Snapshot} next
 * @returns {{ since: string|null, moved: Move[], worse: number, better: number, added: string[], removed: string[] }}
 */
export function diffSnapshots(prev, next) {
  if (!prev || !prev.doors) return { since: null, moved: [], worse: 0, better: 0, added: [], removed: [] };
  /** @type {Move[]} */
  const moved = [];
  const added = [];
  for (const [mint, d] of Object.entries(next.doors)) {
    const p = prev.doors[mint];
    if (!p) { added.push(d.symbol); continue; }
    if (p.verdict !== d.verdict) moved.push({ mint, symbol: d.symbol, from: p.verdict, to: d.verdict });
  }
  const removed = Object.entries(prev.doors).filter(([m]) => !next.doors[m]).map(([, d]) => d.symbol);
  moved.sort((a, b) => (RANK[b.to] - RANK[b.from]) - (RANK[a.to] - RANK[a.from]));
  const worse = moved.filter((m) => RANK[m.to] > RANK[m.from]).length;
  return { since: prev.at, moved, worse, better: moved.length - worse, added, removed };
}

/**
 * Parse a shared watchlist parameter (?watch=a,b,c) into valid unique addresses.
 * @param {string|null} param
 * @param {(a: string) => boolean} isValid
 * @returns {string[]}
 */
export function parseWatchParam(param, isValid) {
  if (!param) return [];
  return [...new Set(param.split(",").map((s) => s.trim()).filter(isValid))].slice(0, 20);
}
