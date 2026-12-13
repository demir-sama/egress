/**
 * Minimal Solana JSON-RPC reader used in Demo mode, where Coingecko's wallet balances
 * endpoint (Analyst plan) is not available. Reads token accounts for both SPL token programs
 * with a 72-byte data slice (mint + owner + amount), so even wallets with thousands of
 * accounts stay small. SOLANA_RPC_URL overrides the public endpoint.
 */
const RPC = () => process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";
const PROGRAMS = ["TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"];
const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

/** @param {Uint8Array} bytes */
export function base58(bytes) {
  let n = 0n;
  for (const b of bytes) n = n * 256n + BigInt(b);
  let s = "";
  while (n > 0n) { s = ALPHABET[Number(n % 58n)] + s; n /= 58n; }
  for (const b of bytes) { if (b === 0) s = "1" + s; else break; }
  return s;
}

/** @param {string} method @param {unknown[]} params */
async function rpc(method, params) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 9000);
  try {
    const r = await fetch(RPC(), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }), signal: ctrl.signal, cache: "no-store" });
    if (!r.ok) throw Object.assign(new Error("rpc_" + r.status), { status: r.status });
    const j = await r.json();
    if (j.error) throw Object.assign(new Error("rpc_error"), { status: 502 });
    return j.result;
  } finally { clearTimeout(timer); }
}

/**
 * Raw token holdings of a wallet, summed per mint, plus native SOL lamports.
 * @param {string} owner
 * @returns {Promise<{lamports:number, mints: Array<{mint:string, raw:bigint}>}>}
 */
export async function walletTokenAccounts(owner) {
  const [lamports, ...lists] = await Promise.all([
    rpc("getBalance", [owner]).then((r) => Number(r?.value || 0)),
    ...PROGRAMS.map((programId) => rpc("getTokenAccountsByOwner", [owner, { programId }, { encoding: "base64", dataSlice: { offset: 0, length: 72 } }]).then((r) => r?.value || [])),
  ]);
  /** @type {Map<string, bigint>} */
  const sums = new Map();
  for (const acc of lists.flat()) {
    const bytes = Uint8Array.from(atob(acc.account.data[0]), (c) => c.charCodeAt(0));
    if (bytes.length < 72) continue;
    let raw = 0n;
    for (let i = 71; i >= 64; i--) raw = raw * 256n + BigInt(bytes[i]);
    if (raw === 0n) continue;
    const mint = base58(bytes.slice(0, 32));
    sums.set(mint, (sums.get(mint) || 0n) + raw);
  }
  return { lamports, mints: [...sums].map(([mint, raw]) => ({ mint, raw })) };
}

/**
 * Decimals for up to 100 mints in one call (mint account layout: decimals byte at offset 44).
 * @param {string[]} mints @returns {Promise<Record<string, number>>}
 */
export async function mintDecimals(mints) {
  /** @type {Record<string, number>} */
  const out = {};
  for (let i = 0; i < mints.length; i += 100) {
    const batch = mints.slice(i, i + 100);
    const res = await rpc("getMultipleAccounts", [batch, { encoding: "base64", dataSlice: { offset: 44, length: 1 } }]).catch(() => null);
    (res?.value || []).forEach((acc, j) => { if (acc?.data?.[0]) out[batch[j]] = atob(acc.data[0]).charCodeAt(0); });
  }
  return out;
}

/**
 * Full mint accounts (owner + data) for up to 100 mints in one call. Both token programs. Missing or failed reads are
 * simply absent from the result, never guessed. @param {string[]} mints
 * @returns {Promise<Record<string, {owner:string, data:string}>>}
 */
export async function mintAccounts(mints) {
  /** @type {Record<string, {owner:string, data:string}>} */
  const out = {};
  for (let i = 0; i < mints.length; i += 100) {
    const batch = mints.slice(i, i + 100);
    const res = await rpc("getMultipleAccounts", [batch, { encoding: "base64" }]).catch(() => null);
    (res?.value || []).forEach((acc, j) => { if (acc?.data?.[0] && acc.owner) out[batch[j]] = { owner: acc.owner, data: acc.data[0] }; });
  }
  return out;
}

/**
 * The 20 largest token accounts and the total supply of a mint (raw units), for the on-chain holder split.
 * @param {string} mint @returns {Promise<{largest: {amount:string}[], supply: string}|null>}
 */
export async function largestHolders(mint) {
  try {
    const [l, s] = await Promise.all([rpc("getTokenLargestAccounts", [mint]), rpc("getTokenSupply", [mint])]);
    const largest = (l?.value || []).map((a) => ({ amount: String(a.amount) }));
    const supply = s?.value?.amount;
    return largest.length && supply ? { largest, supply: String(supply) } : null;
  } catch { return null; }
}
