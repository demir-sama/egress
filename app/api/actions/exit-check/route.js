import { NextResponse } from "next/server";
import { actionGet, actionPost, ACTION_HEADERS, ActionInputError } from "../../../../lib/actions";
import { checkRate } from "../../../../lib/rate-limit";
import { log } from "../../../../lib/log";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** GET /api/actions/exit-check : Solana Action metadata (Blink). */
export async function GET(req) {
  return NextResponse.json(actionGet(new URL(req.url).searchParams), { headers: ACTION_HEADERS });
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: ACTION_HEADERS });
}

/** POST: read-only answer of type "post" (never a transaction). */
export async function POST(req) {
  const q = new URL(req.url).searchParams;
  const rate = checkRate(req);
  if (!rate.ok) return NextResponse.json({ message: "Too many checks. Try again in " + rate.retryAfter + " seconds." }, { status: 429, headers: ACTION_HEADERS });
  const body = await req.json().catch(() => ({}));
  try {
    const out = await actionPost(q, body);
    log("info", "action.ok", { kind: q.get("open") ? "open" : q.get("mint") ? "token" : "wallet" });
    return NextResponse.json(out, { headers: ACTION_HEADERS });
  } catch (e) {
    const message = e instanceof ActionInputError ? e.message : e?.status === 404 ? "CoinGecko has no Solana token or wallet data at that address." : "Egress couldn't check that just now. Try again.";
    log("warn", "action.failed", { reason: String(e?.message || e).slice(0, 60) });
    return NextResponse.json({ message }, { status: e instanceof ActionInputError || e?.status === 404 ? 400 : 502, headers: ACTION_HEADERS });
  }
}
