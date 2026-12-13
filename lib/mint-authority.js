/**
 * On-chain freeze and mint authority, read straight from the token's mint account on Solana.
 * Used only when CoinGecko's token info returns null for either one, so the Safety checks can still complete.
 * Works for both token programs: SPL Token and Token-2022 share the same first 82 bytes of the mint layout
 * (Token-2022 adds extensions after them), so one parser reads both.
 *
 * Mint layout (bytes): 0-3 mint authority option tag, 4-35 mint authority, 36-43 supply, 44 decimals,
 * 45 is_initialized, 46-49 freeze authority option tag, 50-81 freeze authority.
 */
import { base58 } from "./solana-rpc.js";

export const TOKEN_PROGRAMS = Object.freeze({
  TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA: "spl-token",
  TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb: "token-2022",
});
/** Shown wherever the value came from the chain instead of CoinGecko. */
export const ONCHAIN_SOURCE = "Solana on-chain";

/** @param {Uint8Array} b @param {number} at */
const u32 = (b, at) => b[at] | (b[at + 1] << 8) | (b[at + 2] << 16) | (b[at + 3] << 24);

/**
 * Parse a mint account. Returns null when the account isn't a token mint (wrong owner, too short, or not initialised).
 * @param {string} base64Data account data, base64 @param {string} owner owning program id
 * @returns {{program:"spl-token"|"token-2022", mintAuthority:string|null, freezeAuthority:string|null, decimals:number, supply:bigint}|null}
 */
export function parseMintAccount(base64Data, owner) {
  const program = TOKEN_PROGRAMS[owner];
  if (!program || typeof base64Data !== "string") return null;
  let b;
  try { b = Uint8Array.from(atob(base64Data), (c) => c.charCodeAt(0)); } catch { return null; }
  if (b.length < 82 || b[45] !== 1) return null;
  const opt = (tagAt) => {
    const tag = u32(b, tagAt);
    if (tag === 0) return null;
    if (tag !== 1) throw new Error("bad_option");
    return base58(b.slice(tagAt + 4, tagAt + 36));
  };
  let supply = 0n;
  for (let i = 43; i >= 36; i--) supply = supply * 256n + BigInt(b[i]);
  try { return { program: /** @type {any} */ (program), mintAuthority: opt(0), freezeAuthority: opt(46), decimals: b[44], supply }; }
  catch { return null; }
}

/**
 * Fill in what CoinGecko left null. Never overwrites a value CoinGecko gave. Never turns "unknown" into "no":
 * if the chain read fails, the field stays null and Safety checks stay Incomplete.
 * @param {any} info CoinGecko /info response ({data:{attributes}}) or null
 * @param {{program:string, mintAuthority:string|null, freezeAuthority:string|null}|null} chain parsed mint account
 * @returns {any} a new info object (or the same one when nothing changed)
 */
export function mergeAuthorities(info, chain, at = new Date().toISOString()) {
  const a = info?.data?.attributes;
  if (!a || !chain) return info;
  const needFreeze = a.freeze_authority == null, needMint = a.mint_authority == null;
  if (!needFreeze && !needMint) return info;
  const src = { ...(a.authority_source || {}) };
  const next = { ...a };
  if (needFreeze) { next.freeze_authority = chain.freezeAuthority ? "yes" : "no"; src.freeze = "solana"; }
  if (needMint) { next.mint_authority = chain.mintAuthority ? "yes" : "no"; src.mint = "solana"; }
  next.authority_source = src;
  next.token_program = chain.program;
  next.authority_read_at = at;
  return { ...info, data: { ...info.data, attributes: next } };
}

/** Which token infos need a chain read. @param {Record<string, any>} infos mint -> info */
export function needsChainRead(infos) {
  return Object.entries(infos).filter(([, i]) => i?.data?.attributes && (i.data.attributes.freeze_authority == null || i.data.attributes.mint_authority == null)).map(([m]) => m);
}
