"use client";
/**
 * localStorage persistence for the watchlist and per-wallet snapshots. No accounts, nothing
 * leaves the browser. Every access is guarded so private mode or full storage never crashes.
 */
const LIST = "egress:watch:v1";
const SNAP = "egress:snap:v1:";
const PREFS = "egress:prefs:v1";

/** @template T @param {string} k @param {T} fallback @returns {T} */
function get(k, fallback) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fallback; } catch { return fallback; } }
/** @param {string} k @param {unknown} v */
function set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }

/** @typedef {{ address: string, addedAt: string }} WatchItem */
/** @returns {WatchItem[]} */
export const readWatch = () => get(LIST, []);
/** @param {WatchItem[]} list */
export const writeWatch = (list) => { set(LIST, list.slice(0, 20)); window.dispatchEvent(new Event("egress:watch")); };
/** @param {string} address */
export const isWatched = (address) => readWatch().some((w) => w.address === address);
/** @param {string} address */
export function toggleWatch(address) {
  const list = readWatch();
  writeWatch(list.some((w) => w.address === address) ? list.filter((w) => w.address !== address) : [{ address, addedAt: new Date().toISOString() }, ...list]);
}
/** @param {string[]} addresses */
export function addMany(addresses) {
  const list = readWatch(); const have = new Set(list.map((w) => w.address));
  writeWatch([...addresses.filter((a) => !have.has(a)).map((address) => ({ address, addedAt: new Date().toISOString() })), ...list]);
}
/** @param {string} address */
export const readSnap = (address) => get(SNAP + address, null);
/** @param {string} address @param {any} snap */
export const writeSnap = (address, snap) => set(SNAP + address, snap);
export const readPrefs = () => get(PREFS, { notify: false });
/** @param {{notify:boolean}} p */
export const writePrefs = (p) => set(PREFS, p);
