/**
 * Solana Action metadata for "Egress exit check" (pure, no I/O). Every button is read-only: type "post"
 * (the server answers with text) or "external-link". Never a transaction. Spec: solana-developers/solana-actions.
 */
import { isSolanaAddress } from "./address.js";
import { usd } from "../components/format.js";

export const SITE = "https://egress-exit.vercel.app";
export const ACTION_PATH = "/api/actions/exit-check";

/** CORS and version headers the Actions spec asks for. */
export const ACTION_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, Content-Encoding, Accept-Encoding, X-Accept-Action-Version, X-Accept-Blockchain-Ids",
  "Access-Control-Expose-Headers": "X-Action-Version, X-Blockchain-Ids",
  "X-Action-Version": "2.4",
  "X-Blockchain-Ids": "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp",
  "Content-Type": "application/json",
};

/** Absolute PNG URL ending in .png (Blink inspectors check the extension). The old ?v= form still works. */
export const icon = (/** @type {string} */ v) => SITE + "/api/actions/icon/" + String(v).replace(/[^a-z]/gi, "") + ".png";

const TOKEN_PATTERN = "^[A-Za-z0-9 ._()$-]{1,64}$";
const MINT_PATTERN = "^[1-9A-HJ-NP-Za-km-z]{32,44}$";

/** The Action metadata (GET). With ?mint= it is a ready-made Blink for one token. @param {URLSearchParams} q */
export function actionGet(q) {
  const buy = q.get("buy");
  if (buy && isSolanaAddress(buy)) {
    return {
      type: "action", icon: icon("door"), label: "Check",
      title: "Check before you buy",
      description: "Pick how much you'd spend. Egress shows what you'd get back if you sold it again today. Data by CoinGecko API. Read-only: nothing to sign.",
      links: { actions: [
        ...[100, 500, 2000].map((n) => ({ type: "post", label: "If I put in " + usd(n), href: ACTION_PATH + "?buy=" + buy + "&usd=" + n })),
        { type: "post", label: "Check", href: ACTION_PATH + "?buy=" + buy + "&usd={usd}", parameters: [{ type: "number", name: "usd", label: "Amount in US dollars", required: true, min: 1, max: 10000000 }] },
      ] },
    };
  }
  const mint = q.get("mint");
  if (mint && isSolanaAddress(mint)) {
    return {
      type: "action", icon: icon("door"), label: "Check",
      title: "Egress exit check for this token",
      description: "Could you sell it again? Pick an amount. Egress prices the sale with CoinGecko data and a live Jupiter quote. Read-only: nothing to sign.",
      links: { actions: [100, 1000, 10000].map((n) => ({ type: "post", label: "If I buy " + usd(n), href: ACTION_PATH + "?mint=" + mint + "&usd=" + n })) },
    };
  }
  return {
    type: "action", icon: icon("door"), label: "Check",
    title: "Egress exit check",
    description: "Thinking of buying? Check the exit first. A wallet shows what a token looks worth. Egress shows what you'd actually get if you sold it today. Data by CoinGecko API. Read-only: it never asks you to sign or send anything.",
    links: {
      actions: [
        { type: "post", label: "Check before you buy", href: ACTION_PATH + "?buy={token}&usd={usd}", parameters: [
          { type: "text", name: "token", label: "Token name, symbol or address", required: true, pattern: TOKEN_PATTERN, patternDescription: "A token name like BONK, or its Solana address" },
          { type: "number", name: "usd", label: "You'd spend (US dollars)", required: true, min: 1, max: 10000000 },
        ] },
        { type: "post", label: "Check my connected wallet", href: ACTION_PATH + "?wallet=me" },
        { type: "post", label: "Check a wallet", href: ACTION_PATH + "?wallet={wallet}", parameters: [{ type: "text", name: "wallet", label: "Wallet address or name.sol", required: true }] },
        { type: "post", label: "Check a token", href: ACTION_PATH + "?mint={mint}&usd={usd}", parameters: [
          { type: "text", name: "mint", label: "Token address", required: true, pattern: MINT_PATTERN, patternDescription: "A Solana token address, 32 to 44 letters and numbers" },
          { type: "number", name: "usd", label: "Amount in US dollars", required: true, min: 1, max: 10000000 },
        ] },
        { type: "post", label: "See a trapped token (demo)", href: ACTION_PATH + "?wallet=demo" },
      ],
    },
  };
}

