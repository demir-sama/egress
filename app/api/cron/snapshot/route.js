import { NextResponse } from "next/server";
import { runShard } from "../../../../lib/history-data";
import { SHARDS } from "../../../../lib/history";
import { log } from "../../../../lib/log";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Constant-time string compare. @param {string} a @param {string} b */
function same(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/**
 * GET /api/cron/snapshot?shard=0..3 : the daily exit-health snapshot job. Vercel Cron calls it once a day per shard
 * and sends "Authorization: Bearer <CRON_SECRET>". Anyone else gets 401.
 */
export async function GET(req) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "Not configured." }, { status: 503 });
  if (!same(req.headers.get("authorization") || "", "Bearer " + secret)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  const shard = Number(new URL(req.url).searchParams.get("shard") || 0);
  if (!Number.isInteger(shard) || shard < 0 || shard >= SHARDS) return NextResponse.json({ error: "Bad shard." }, { status: 400 });
  try {
    const out = await runShard(shard);
    log("info", "cron.snapshot", out);
    return NextResponse.json(out, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    log("error", "cron.snapshot_failed", { reason: String(e?.message || e).slice(0, 60) });
    return NextResponse.json({ error: "Snapshot run failed." }, { status: 500 });
  }
}
