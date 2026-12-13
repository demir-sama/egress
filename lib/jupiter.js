/**
 * Jupiter sell quotes (server only, read-only). Keyless https://api.jup.ag/swap/v1/quote
 * (free, 0.5 req/s per IP; an optional JUPITER_API_KEY from the free tier raises that).
 * We only ever ask "what would I receive in USDC?"; Egress never builds or signs a swap.
 * 30 s cache, 3 concurrent, 5 s timeout. Failures return {ok:false} so the door falls back
 * to "Estimate only".
 */
export const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const WSOL = "So11111111111111111111111111111111111111112";
const NATIVE = "11111111111111111111111111111111";
const TTL = 30_000, MAX = 5, TIMEOUT = 5_000;
const cache = new Map();
let active = 0; const queue = [];
const slot = async () => { if (active < MAX) { active++; return; } await new Promise((r) => queue.push(r)); active++; };
const release = () => { active--; const n = queue.shift(); if (n) n(); };

/** Decimal amount -> atomic integer string without float overflow. @param {number|string} amount @param {number} decimals */
export function toRaw(amount, decimals) {
  const d = Math.max(0, Math.min(18, Number(decimals) || 0));
  const n = Number(amount);
  if (!Number.isFinite(n) || n <= 0) return "0";
  const [i, f = ""] = n.toFixed(d).split(".");
  return (BigInt(i) * 10n ** BigInt(d) + BigInt((f + "0".repeat(d)).slice(0, d) || "0")).toString();
}

/**
 * @param {string} mint token mint (native SOL address is mapped to wrapped SOL)
 * @param {string} raw atomic amount
 * @returns {Promise<{ok:true,outUsd:number,priceImpactPct:number|null,route:string|null,self?:boolean}|{ok:false,reason:"no_route"|"rate_limited"|"error"}>}
 */
export async function quoteToUsdc(mint, raw) {
  const input = mint === NATIVE ? WSOL : mint;
  if (!raw || raw === "0") return { ok: false, reason: "error" };
  if (input === USDC) return { ok: true, outUsd: Number(raw) / 1e6, priceImpactPct: 0, route: "Already USDC", self: true };
  const key = input + ":" + raw;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.v;
  await slot();
  const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), TIMEOUT);
  let v;
  try {
    const url = "https://api.jup.ag/swap/v1/quote?inputMint=" + input + "&outputMint=" + USDC + "&amount=" + raw + "&slippageBps=100&restrictIntermediateTokens=true";
    const headers = { accept: "application/json" };
    if (process.env.JUPITER_API_KEY) headers["x-api-key"] = process.env.JUPITER_API_KEY;
    const r = await fetch(url, { headers, signal: ctrl.signal, cache: "no-store" });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.outAmount) {
      const labels = [...new Set((j.routePlan || []).map((s) => s.swapInfo?.label).filter(Boolean))];
      v = { ok: true, outUsd: Number(j.outAmount) / 1e6, priceImpactPct: j.priceImpactPct != null ? Number(j.priceImpactPct) : null, route: labels.slice(0, 3).join(" → ") || null, at: new Date().toISOString() };
    } else if (r.status === 429) v = { ok: false, reason: "rate_limited" };
    else if (/ROUTE|NOT_TRADABLE|TRADABLE/i.test(String(j.errorCode || j.error || ""))) v = { ok: false, reason: "no_route", at: new Date().toISOString() };
    else v = { ok: false, reason: "error" };
  } catch { v = { ok: false, reason: "error" }; }
  finally { clearTimeout(timer); release(); }
  if (v.ok || v.reason === "no_route") { if (cache.size > 400) cache.delete(cache.keys().next().value); cache.set(key, { at: Date.now(), v }); }
  return v;
}

/**
 * Buy-side quote: how many atomic token units would $usd of USDC buy right now? Read-only, never a swap.
 * @param {string} mint @param {number} usdAmount
 * @returns {Promise<{ok:true,outRaw:string}|{ok:false,reason:"no_route"|"rate_limited"|"error"}>}
 */
export async function quoteFromUsdc(mint, usdAmount) {
  const output = mint === NATIVE ? WSOL : mint;
  const raw = toRaw(usdAmount, 6);
  if (raw === "0") return { ok: false, reason: "error" };
  if (output === USDC) return { ok: true, outRaw: raw };
  const key = "buy:" + output + ":" + raw;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.v;
  await slot();
  const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), TIMEOUT);
  let v;
  try {
    const url = "https://api.jup.ag/swap/v1/quote?inputMint=" + USDC + "&outputMint=" + output + "&amount=" + raw + "&slippageBps=100&restrictIntermediateTokens=true";
    const headers = { accept: "application/json" };
    if (process.env.JUPITER_API_KEY) headers["x-api-key"] = process.env.JUPITER_API_KEY;
    const r = await fetch(url, { headers, signal: ctrl.signal, cache: "no-store" });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.outAmount) v = { ok: true, outRaw: String(j.outAmount) };
    else if (r.status === 429) v = { ok: false, reason: "rate_limited" };
    else if (/ROUTE|NOT_TRADABLE|TRADABLE/i.test(String(j.errorCode || j.error || ""))) v = { ok: false, reason: "no_route" };
    else v = { ok: false, reason: "error" };
  } catch { v = { ok: false, reason: "error" }; }
  finally { clearTimeout(timer); release(); }
  if (v.ok || v.reason === "no_route") { if (cache.size > 400) cache.delete(cache.keys().next().value); cache.set(key, { at: Date.now(), v }); }
  return v;
}
