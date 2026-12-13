import { NextResponse } from "next/server";
import { snapshotsFor, watchRows, backfillRaw } from "../../../lib/history-data";
import { exitTrend, verdictChanges, backfillSeries, isWatchableMint, SNAP_SIZES } from "../../../lib/history";

export const dynamic = "force-dynamic";

/** GET /api/history?mint= : Egress snapshots (recorded daily), trends per size, verdict changes, and CoinGecko OHLCV backfill. */
export async function GET(req) {
  const mint = (new URL(req.url).searchParams.get("mint") || "").trim();
  if (!isWatchableMint(mint)) return NextResponse.json({ error: "That isn't a Solana token address." }, { status: 400 });
  const [snapsR, rowsR, bf] = await Promise.allSettled([snapshotsFor([mint]), watchRows([mint]), backfillRaw(mint)]);
  const snaps = snapsR.status === "fulfilled" ? snapsR.value[mint] || [] : null;
  const row = rowsR.status === "fulfilled" ? rowsR.value[mint] || null : null;
  const raw = bf.status === "fulfilled" ? bf.value : null;
  return NextResponse.json({
    mint, tracked: Boolean(row), lastChecked: row?.lastChecked || snaps?.at(-1)?.at || null, symbol: snaps?.at(-1)?.symbol || row?.symbol || null,
    snapshots: snaps, storage: snaps === null ? "unavailable" : "ok",
    trends: snaps ? Object.fromEntries(SNAP_SIZES.map((u) => [u, exitTrend(snaps, u)])) : null,
    changes: snaps ? verdictChanges(snaps) : [],
    backfill: raw ? { source: "CoinGecko onchain OHLCV (day)", pool: raw.pool, days: backfillSeries(raw.list) } : null,
  }, { headers: { "cache-control": "no-store" } });
}
