import { NextResponse } from "next/server";
import { checkRate } from "../../../lib/rate-limit";
import { watchToken, snapshotsFor, watchRows } from "../../../lib/history-data";
import { exitTrend, verdictChanges, isWatchableMint } from "../../../lib/history";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** POST /api/watch {mint} : adds a token to the shared daily check list. Anonymous: nothing about the visitor is stored. */
export async function POST(req) {
  const rate = checkRate(req, { cost: 3 });
  if (!rate.ok) return NextResponse.json({ error: "Too many requests. Try again shortly." }, { status: 429, headers: { "retry-after": String(rate.retryAfter) } });
  const b = await req.json().catch(() => ({}));
  const mint = String(b?.mint || "").trim();
  try {
    const r = await watchToken(mint);
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status || 400 });
    return NextResponse.json({ ok: true, added: r.added, firstCheck: r.snapshot ? r.snapshot.at : null });
  } catch { return NextResponse.json({ error: "Couldn't save that right now. Your browser still keeps it on your list." }, { status: 503 }); }
}

/** GET /api/watch?mints=a,b,c (up to 20) : last check, verdict changes and easier/harder trend per token. */
export async function GET(req) {
  const mints = (new URL(req.url).searchParams.get("mints") || "").split(",").map((s) => s.trim()).filter(isWatchableMint).slice(0, 20);
  if (!mints.length) return NextResponse.json({ tokens: [] });
  try {
    const [snaps, rows] = await Promise.all([snapshotsFor(mints), watchRows(mints)]);
    const tokens = mints.map((m) => {
      const list = snaps[m] || [];
      const latest = list.at(-1) || null;
      return { mint: m, symbol: latest?.symbol || rows[m]?.symbol || null, tracked: Boolean(rows[m]), lastChecked: rows[m]?.lastChecked || latest?.at || null, points: list.length, latest, changes: verdictChanges(list).slice(-5), trend: exitTrend(list, 1000) };
    });
    return NextResponse.json({ tokens }, { headers: { "cache-control": "no-store" } });
  } catch { return NextResponse.json({ error: "History is unavailable right now." }, { status: 503 }); }
}
