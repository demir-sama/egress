import { NextResponse } from "next/server";
import { prebuyCheck } from "../../../lib/prebuy-data";
import { prebuyError } from "../../../lib/prebuy-error";
import { parseAmount, cleanQuery } from "../../../lib/prebuy";
import { checkRate } from "../../../lib/rate-limit";
import { log } from "../../../lib/log";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** GET /api/prebuy?token=<name|symbol|mint|demo>&usd=<amount> : check before you buy. Read-only. */
export async function GET(req) {
  const t0 = Date.now();
  const sp = new URL(req.url).searchParams;
  const q = cleanQuery(sp.get("token"));
  const V = parseAmount(sp.get("usd") ?? "500");
  if (!q) return NextResponse.json({ error: "Type a token name, symbol or address." }, { status: 400 });
  if (V == null) return NextResponse.json({ error: "Enter an amount between $1 and $10,000,000." }, { status: 400 });
  const rate = checkRate(req);
  if (!rate.ok) return NextResponse.json({ error: "Too many checks from this connection. Try again in " + rate.retryAfter + " seconds." }, { status: 429, headers: { "retry-after": String(rate.retryAfter) } });
  try {
    const r = await prebuyCheck(q, V);
    log("info", "prebuy.ok", { light: r.light, source: r.source, basis: r.roundTrip?.basis || null, ms: Date.now() - t0 });
    return NextResponse.json(r, { headers: { "cache-control": "public, s-maxage=120, stale-while-revalidate=600" } });
  } catch (e) {
    const { status, error } = prebuyError(e);
    log("warn", "prebuy.failed", { status, ms: Date.now() - t0 });
    return NextResponse.json({ error }, { status });
  }
}
