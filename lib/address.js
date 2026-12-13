const SOLANA_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
/** @param {unknown} a */
export function isSolanaAddress(a) { return typeof a === "string" && SOLANA_ADDRESS.test(a); }
