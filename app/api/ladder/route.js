import { NextResponse } from "next/server";
import { ladderCheck } from "../../../lib/ladder-data";
import { prebuyError } from "../../../lib/prebuy-error";
import { parseAmount, cleanQuery } from "../../../lib/prebuy";
import { checkRate } from "../../../lib/rate-limit";
import { log } from "../../../lib/log";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** GET /api/ladder?token=<name|symbol|mint|demo>&custom=<usd> : sell simulator at $100 to $10,000 plus a custom size. Read-only. */
export async function GET(req) {
  const t0 = Date.now();
  const sp = new URL(req.url).searchParams;
  const q = cleanQuery(sp.get("token"));
  const rawCustom = sp.get("custom");
  const custom = rawCustom ? parseAmount(rawCustom) : null;
  if (!q) return NextResponse.json({ error: "Type a token name, symbol or address." }, { status: 400 });
  if (rawCustom && custom == null) return NextResponse.json({ error: "Enter an amount between $1 and $10,000,000." }, { status: 400 });
  const rate = checkRate(req);
  if (!rate.ok) return NextResponse.json({ error: "Too many checks from this connection. Try again in " + rate.retryAfter + " seconds." }, { status: 429, headers: { "retry-after": String(rate.retryAfter) } });
  try {
    const r = await ladderCheck(q, custom);
    log("info", "ladder.ok", { quoted: r.rows.filter((x) => x.basis === "quote").length, sizes: r.rows.length, limited: r.rateLimited, ms: Date.now() - t0 });
    return NextResponse.json(r, { headers: { "cache-control": "public, s-maxage=60, stale-while-revalidate=120" } });
  } catch (e) {
    const { status, error } = prebuyError(e);
    log("warn", "ladder.failed", { status, ms: Date.now() - t0 });
    return NextResponse.json({ error }, { status });
  }
}
