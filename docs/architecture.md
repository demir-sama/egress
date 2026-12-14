# Architecture

How Egress is put together. The engine is pure functions; only the data layer talks to the network.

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
    D --> JP[lib/jupiter.js<br/>keyless sell quotes, 30 s cache]
    D --> E[lib/egress.js<br/>pure exit engine]
    D -. demo fallback .-> S[(data/seed.json<br/>recorded snapshot)]
  end
  CL -->|Analyst: x-cg-pro-api-key on pro-api<br/>Demo: x-cg-demo-api-key on api<br/>server only| CG[CoinGecko API<br/>Analyst or free Demo plan<br/>GeckoTerminal onchain]
  RPC[Solana RPC<br/>Demo plan holdings only] -.-> D
  JP -->|read-only quote| JUP[Jupiter api.jup.ag]
  P -->|GET /api/check| AC[app/api/check] --> D
  CK[app/check/token page<br/>share link, server-rendered] --> PB[lib/prebuy-data.js<br/>resolve token, round trip]
  BL[app/api/actions/exit-check<br/>Blink: buy, wallet, token] --> PB
  PB --> D
  PB --> PE[lib/prebuy.js<br/>pure: round trip, light, reasons]
  PE --> E
  E --> EV[lib/evidence.js<br/>signals, thresholds, deciding row, Solscan links]
  E --> RC[lib/recoverable.js<br/>recoverable, Exit Gap parts, price uncertain]
  R -->|GET /api/ladder| LD[app/api/ladder<br/>sell simulator] --> JP
  R -->|POST /api/watch, GET /api/history| HI[app/api/watch, app/api/history<br/>lib/history.js trends]
  CRON[Vercel Cron, 4 shards daily<br/>Bearer CRON_SECRET] --> SN[app/api/cron/snapshot] --> PB
  SN --> NEON[(Neon Postgres<br/>watched_tokens, exit_snapshots)]
  HI --> NEON
```

| Layer | File | Responsibility |
|---|---|---|
| Pre-buy | `lib/prebuy.js`, `lib/prebuy-data.js` | Pure round-trip maths, light and reasons; the data layer resolves names with CoinGecko search and asks Jupiter for buy and sell quotes. |
| Evidence and totals | `lib/evidence.js`, `lib/recoverable.js` | Evidence rows, the deciding-row rule and Solscan links; one recoverable rule and the exact Exit Gap split, with the price-uncertain bucket. |
| History | `lib/history.js`, `lib/db.js`, `app/api/cron/snapshot` | Daily snapshots in Neon over HTTP SQL, like-for-like trends, sharded cron behind a constant-time secret check. |
| Engine | `lib/egress.js` | Pure functions, no I/O: `estimateExit`, `buildFlags`, `classify`, `analyzeHolding`, `analyzeWallet`, `summarizeTrades`. JSDoc-typed, clock injected for tests. |
| HTTP client | `lib/cg-client.js` | Only file that knows the API keys. Per-path TTL cache (30 min info/pools on Demo, 60 s on Analyst-primary; 1,500 entries), in-flight de-duplication, automatic Demo→Analyst backup, max 6 concurrent calls, 8 s timeout, one retry on 429/5xx/timeout. |
| Data layer | `lib/coingecko.js`, `lib/solana-rpc.js` | Composes endpoints into a wallet analysis (Analyst path or Demo path); snapshot fallback for the demo wallet only. |
| Watch logic | `lib/watch.js` | Pure snapshot and diff functions for the watchlist; storage in `components/watch-store.js`. |
| Logs | `lib/log.js` | One JSON line per event, no secrets, shortened addresses. |
| Routes | `app/api/*` | Validate input, apply the per-IP limit, map upstream errors to friendly messages (503 when CoinGecko is rate-limited, 502 otherwise). |
| Presentation | `app/page.js`, `components/` | Rendering only; no business rules in the UI. |

### Why it is built this way
- **Engine as pure functions** so every verdict is unit-tested without the network (`npm test`, 196 tests, including the reveal (biggest real gap, no-gap case, Live quote / Estimate / Sample label) and the snapshot fallback, and including a check that the "sellable at up to 2%" figure really costs 2% under the same model, and that the recorded demo produces all three verdicts and an impostor).
- **Credit budget** (Analyst path): one wallet check costs 1 balances call plus 2 calls (info + pools) for each of the 12 largest tokens. Smaller holdings are judged on liquidity alone and labelled as such, which keeps a 100-token whale under ~25 calls. Recent trades are fetched only when a user opens a door.
- **Caching**: identical calls are served from memory within 60 s while the Analyst plan is primary, and for 5 to 30 minutes per endpoint while the free Demo plan is primary (see the plan table above). Concurrent identical calls share one request, so a shared link going round doesn't multiply API usage. Live responses are also cached by Vercel's CDN: the demo wallet for 30 min, other wallets for 5 min, token checks and recent sells for 10 min. Non-live responses (snapshot, errors) are `private`.
- **Rate limits**: our own 30 requests/min per IP protects the key; on a CoinGecko 429 the client waits 1.2 s and retries once, then the UI says so plainly instead of showing a blank screen. The demo wallet always renders, falling back to the recorded snapshot.
- **Thresholds** (`THRESHOLDS` in the engine): open under 2%, jammed over 10% (execution shortfall with a quote, estimated pool impact without) or under $1,000 liquidity. Freeze/mint authority and holder concentration are shown as info, not blockers, for established assets (≥ $5M liquidity and verified or listed on CoinGecko) so real USDC is not called stuck.
- **Secrets**: the keys live only in a Vercel environment variable and `.env` (gitignored); `.env.example` ships empty.

See also [Methodology](methodology.md) and the [README](../README.md).
