import { NextResponse } from "next/server";
import { checkRate } from "../../../lib/rate-limit";
import { log } from "../../../lib/log";

export const dynamic = "force-dynamic";

const ANSWERS = new Set(["yes", "no"]);
const WHERE = new Set(["prebuy", "demo", "wallet", "token"]);

/**
 * Neon's HTTP SQL endpoint (no driver needed). Stores only the answer, where it was given and the time.
 * No IP, no wallet, no cookie. @param {string} query @param {unknown[]} params
 */
async function sql(query, params) {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  const host = new URL(url).hostname;
  const r = await fetch("https://" + host + "/sql", { method: "POST", headers: { "Neon-Connection-String": url, "content-type": "application/json" }, body: JSON.stringify({ query, params }), cache: "no-store" });
  if (!r.ok) throw new Error("db_" + r.status);
  return r.json();
}

/** POST /api/feedback {answer: "yes"|"no", where: "demo"|"wallet"|"token"} : counts "Was this useful?" answers. */
export async function POST(req) {
  const rate = checkRate(req);
  if (!rate.ok) return NextResponse.json({ error: "Too many answers. Try again shortly." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const answer = String(b?.answer || ""), where = String(b?.where || "");
  if (!ANSWERS.has(answer) || !WHERE.has(where)) return NextResponse.json({ error: "Invalid answer." }, { status: 400 });
  log("info", "feedback", { answer, where });
  try {
    await sql("CREATE TABLE IF NOT EXISTS feedback (id bigserial primary key, answer text not null, place text not null, at timestamptz not null default now())", []);
    await sql("INSERT INTO feedback (answer, place) VALUES ($1, $2)", [answer, where]);
  } catch (e) { log("warn", "feedback.store_failed", { reason: String(e?.message || e).slice(0, 40) }); }
  return NextResponse.json({ ok: true });
}

/** GET /api/feedback : the honest running totals (counts only). */
export async function GET() {
  try {
    const r = await sql("SELECT answer, count(*)::int AS n FROM feedback GROUP BY answer", []);
    const counts = { yes: 0, no: 0 };
    for (const row of r?.rows || []) counts[row.answer] = row.n;
    return NextResponse.json({ stored: Boolean(r), counts }, { headers: { "cache-control": "no-store" } });
  } catch { return NextResponse.json({ stored: false, counts: null }); }
}
