# Egress: before you hold it, know if you can leave

**Live app: https://egress-exit.vercel.app** (demo wallet: https://egress-exit.vercel.app/?demo=1)

Egress is an exit check for Solana wallets. Paste an address, connect a wallet, or try the demo wallet: every token becomes a door.

- **Walk out** (open door): you could sell the whole position for under 2% estimated price impact, and nothing locks the door.
- **Squeeze through** (narrow door): you'd have to leave in pieces, or there is a warning worth reading.
- **Stuck** (jammed door): selling would cost over 10%, liquidity is under $1,000, the token is an impostor of a well-known ticker, it is flagged as a honeypot, or the issuer can freeze it.

Built for Long Tail, the Coingecko API x Superteam hackathon on Solana (Consumer Apps track). Built from 13 Dec 2026, new project.

## Problem
Wallets show what a token is *worth*, not whether you can *sell* it. Long-tail tokens, thin pools and lookalike tickers ("USDT" that isn't USDT) trap people who are new to crypto.

## Solution
One question, one screen: can you leave? Each holding gets a plain-language verdict with the reason, and a detail panel with the numbers behind it.

## How Coingecko API is used
All data is server-side from the Coingecko Pro API (Analyst plan):
- `GET /onchain/wallets/{address}/balances?networks=solana`: holdings, USD value and each token's total reserve in USD.
- `GET /onchain/networks/solana/tokens/{address}/info`: mint and freeze authority, honeypot flag, holder distribution, GT verification.
- `GET /onchain/networks/solana/tokens/{address}/pools`: top pools, DEX, liquidity and pool age.
Exit cost is an estimate: selling value V into a token side of T = reserve/2 costs about V / (T + V) (constant-product approximation over total liquidity). Data is attributed in the UI: "Data provided by Coingecko" and "On-chain data provided by GeckoTerminal".

## How Solana is used
- Solana onchain data: SPL token balances, pools on Solana DEXes, token mint and freeze authorities.
- Wallet connect: Phantom, Solflare or Backpack (injected Solana provider) to read your public key. Egress never asks you to sign.

## Run it
```bash
cp .env.example .env   # add your COINGECKO_API_KEY (Analyst plan or above)
npm install
npm run dev            # http://localhost:3000, or /?demo=1 for the demo wallet
```
With no key or if the API fails, the demo wallet falls back to a **recorded snapshot** of real API responses (`data/seed.json`, captured 13 Dec 2026), labelled in the UI. Nothing in it is hand-edited.

## Architecture
```mermaid
flowchart LR
  U[Browser] -->|public key only| W[Solana wallet]
  U -->|/api/wallet| N[Next.js route on Vercel]
  N -->|x-cg-pro-api-key, server only| C[Coingecko API + GeckoTerminal onchain]
  N --> E[lib/egress.js: exit cost, locks, verdict]
  N -.fallback.-> S[data/seed.json recorded snapshot]
  E --> U
```

## Credits
Built by Demir ([demir-sama](https://github.com/demir-sama)). MIT licence. Not financial advice.
