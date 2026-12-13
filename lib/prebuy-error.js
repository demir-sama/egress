import { NotFoundError } from "./prebuy-data.js";
/** Friendly message for any failure. Shared by the API, the page, the Blink and the share card. @param {any} e */
export function prebuyError(e) {
  if (e instanceof NotFoundError) return { status: 404, error: e.message };
  if (e?.status === 404) return { status: 404, error: "CoinGecko has no Solana token at that address." };
  if (e?.status === 429) return { status: 503, error: "Our data provider is busy. Try again in a minute, or try the demo token." };
  if (e?.message === "needs_key") return { status: 503, error: "Live token checks need a CoinGecko API key (a free Demo key works: coingecko.com/en/api). The demo token and demo wallet work without one." };
  if (e?.message === "missing_key") return { status: 503, error: "Live token checks need a CoinGecko API key (a free Demo key works: coingecko.com/en/api). The demo token and demo wallet work without one." };
  return { status: 502, error: "We couldn't check that token just now. Try again, or try the demo token." };
}
