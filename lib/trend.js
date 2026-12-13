/** Pure trend maths for CoinGecko onchain OHLCV (no I/O). */
/**
 * Two weeks of the main pool's daily candles from CoinGecko onchain OHLCV (Demo plan allows it).
 * Today's unfinished day is dropped; the last 7 full days are compared with the 7 before.
 * @param {any[]} list ohlcv_list rows [time, open, high, low, close, volumeUsd], newest first
 */
export function summarizeTrend(list) {
  const rows = (list || []).filter((r) => Array.isArray(r) && r.length >= 6).map((r) => ({ t: Number(r[0]), close: Number(r[4]), vol: Number(r[5]) }));
  const full = rows.slice(1, 15); // newest first; index 0 is today so far
  if (full.length < 8) return null;
  const last = full.slice(0, 7), prev = full.slice(7, 14);
  const avg = (a) => a.reduce((s, r) => s + (Number.isFinite(r.vol) ? r.vol : 0), 0) / a.length;
  const lastVol = avg(last), prevVol = prev.length ? avg(prev) : null;
  const priceNow = last[0].close, priceWeekAgo = full[Math.min(7, full.length - 1)].close;
  return {
    days: [...full].reverse().map((r) => ({ t: r.t, vol: r.vol })),
    lastVol, prevVol,
    volChange: prevVol ? lastVol / prevVol - 1 : null,
    priceChange: priceWeekAgo > 0 ? priceNow / priceWeekAgo - 1 : null,
  };
}

