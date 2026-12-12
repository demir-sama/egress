# Egress: before you hold it, know if you can leave

**Live app: https://egress-exit.vercel.app** (demo wallet: https://egress-exit.vercel.app/?demo=1)

Egress is an exit check for Solana wallets. Paste an address, connect a wallet, or try the demo wallet: every token becomes a door.

- **Walk out** (open door): you could sell the whole position for under 2% estimated price impact, and nothing locks the door.
- **Squeeze through** (narrow door): you'd have to leave in pieces, or there is a warning worth reading.
- **Stuck** (jammed door): selling would cost over 10%, liquidity is under $1,000, the token is an impostor of a well-known ticker, it is flagged as a honeypot, or the issuer can freeze it.

Built for Long Tail, the Coingecko API x Superteam hackathon on Solana (Consumer Apps track). Built from 13 Dec 2026, new project.

![Egress landing: three door states explained above the fold](docs/screenshot-landing.svg)

## Problem
Wallets show what a token is *worth*, not whether you can *sell* it. Long-tail tokens, thin pools and lookalike tickers ("USDT" that isn't USDT) trap people who are new to crypto.

## Solution
One question, one screen: can you leave? Each holding gets a plain-language verdict with the reason, and a detail panel with the numbers behind it.

## How Coingecko API is used
All data is server-side from the Coingecko Pro API (Analyst plan):
- `GET /onchain/wallets/{address}/balances?networks=solana`: holdings, USD value and each token's total reserve in USD.
- `GET /onchain/networks/solana/tokens/{address}/info`: mint and freeze authority, honeypot flag, holder distribution, GT verification.
- `GET /onchain/networks/solana/tokens/{address}/pools`: top pools, DEX, liquidity and pool age.
- `GET /onchain/networks/solana/tokens/{address}/trades`: recent trades, used to compare your position with the largest and typical recent sell.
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

## Screens
| Demo wallet: every token is a door | Evidence panel for an impostor "USDT" |
|---|---|
| ![Demo wallet results](docs/screenshot-demo.svg) | ![Evidence panel](docs/screenshot-evidence.svg) |

Mobile: [docs/screenshot-mobile.svg](docs/screenshot-mobile.svg). Screens are captured from the running app with live Coingecko data.

## Architecture
```mermaid
flowchart LR
  subgraph Browser
    P[app/page.js<br/>input, connect, state] --> R[components/<br/>Results, HoldingCard, Door]
    WAL[Phantom / Solflare / Backpack] -. public key only .-> P
  end
  P -->|GET /api/wallet| AW[app/api/wallet]
  R -->|GET /api/token| AT[app/api/token]
  OG[app/api/card<br/>next/og share image] --> D
  subgraph Server on Vercel
    AW --> RL[lib/rate-limit.js<br/>30 req/min per IP]
    AW --> D[lib/coingecko.js<br/>data layer]
    AT --> D
    D --> CL[lib/cg-client.js<br/>cache, dedupe, retry, timeout]
    D --> E[lib/egress.js<br/>pure exit engine]
    D -. demo fallback .-> S[(data/seed.json<br/>recorded snapshot)]
  end
  CL -->|x-cg-pro-api-key, server only| CG[Coingecko Pro API<br/>GeckoTerminal onchain]
```

| Layer | File | Responsibility |
|---|---|---|
| Engine | `lib/egress.js` | Pure functions, no I/O: `estimateExit`, `buildFlags`, `classify`, `analyzeHolding`, `analyzeWallet`, `summarizeTrades`. JSDoc-typed, clock injected for tests. |
| HTTP client | `lib/cg-client.js` | Only file that knows the API key. 60 s TTL cache (500 entries), in-flight de-duplication, max 6 concurrent calls, 8 s timeout, one retry on 429/5xx/timeout. |
| Data layer | `lib/coingecko.js` | Composes endpoints into a wallet analysis; snapshot fallback for the demo wallet only. |
| Routes | `app/api/*` | Validate input, apply the per-IP limit, map upstream errors to friendly messages (503 when Coingecko is rate-limited, 502 otherwise). |
| Presentation | `app/page.js`, `components/` | Rendering only; no business rules in the UI. |

### Why it is built this way
- **Engine as pure functions** so every verdict is unit-tested without the network (`npm test`, 13 tests, including a check that the "sellable at up to 2%" figure really costs 2% under the same model, and that the recorded demo produces all three verdicts and an impostor).
- **Credit budget**: one wallet check costs 1 balances call plus 2 calls (info + pools) for each of the 12 largest tokens. Smaller holdings are judged on liquidity alone and labelled as such, which keeps a 100-token whale under ~25 calls. Recent trades are fetched only when a user opens a door.
- **Caching**: identical calls within 60 s are served from memory, and concurrent identical calls share one request, so a shared link going round doesn't multiply API usage. Responses carry `cache-control: private, max-age=30`.
- **Rate limits**: our own 30 requests/min per IP protects the key; on a Coingecko 429 the client waits 1.2 s and retries once, then the UI says so plainly instead of showing a blank screen. The demo wallet always renders, falling back to the recorded snapshot.
- **Thresholds** (`THRESHOLDS` in the engine): walk out under 2% impact, stuck over 10% or under $1,000 liquidity. Freeze/mint authority and holder concentration are shown as info, not blockers, for established assets (≥ $5M liquidity and verified or listed on Coingecko) so real USDC is not called stuck.
- **Secrets**: the key lives only in a Vercel environment variable and `.env` (gitignored); `.env.example` ships empty.

## Tests
```bash
npm test
```

## Credits
Built by Demir ([demir-sama](https://github.com/demir-sama)). MIT licence. Not financial advice.
