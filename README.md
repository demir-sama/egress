# Egress: before you hold it, know if you can leave

**Live app: https://egress-exit.vercel.app** (demo wallet: https://egress-exit.vercel.app/?demo=1)

Egress is an exit check for Solana wallets. Paste an address, connect a wallet, or try the demo wallet: every token becomes a door.

- **Open · walk out**: you could sell the whole position for under 2% price impact (live Jupiter quote when available, else an estimate), and nothing locks the door.
- **Narrow · squeeze through**: you'd have to leave in pieces, or there is a warning worth reading (including a thin crowd).
- **Jammed · stuck**: selling would cost over 10%, liquidity is under $1,000, the token is an impostor of a well-known ticker, it is flagged as a honeypot, or the issuer can freeze it.
- **Unknown**: CoinGecko has no liquidity figure and no live quote came back. Missing data is never shown as Walk out.

Built for Long Tail, the CoinGecko API x Superteam hackathon on Solana (Consumer Apps track). New project, built from 1 December (first commit 13 Dec 2026; see Build log).

![Egress landing: three door states explained above the fold](docs/screenshot-landing.svg)

## Problem
Wallets show what a token is *worth*, not whether you can *sell* it. Long-tail tokens, thin pools and lookalike tickers ("USDT" that isn't USDT) trap people who are new to crypto.

## Solution
One question, one screen: can you leave? Each holding gets a plain-language verdict with the reason, and a detail panel with the numbers behind it.

## How CoinGecko API is used
All data is server-side from the CoinGecko API. Endpoints below work on the free Demo plan except where marked Analyst-only (used for the backup path):
- (Analyst-only) `GET /onchain/wallets/{address}/balances?networks=solana`: holdings, USD value and each token's total reserve in USD.
- `GET /onchain/networks/solana/tokens/{address}/info`: mint and freeze authority, honeypot flag, holder distribution, GT verification.
- `GET /onchain/networks/solana/tokens/{address}/pools`: top pools, DEX, liquidity and pool age.
- `GET /onchain/networks/solana/pools/{pool}/trades?token={mint}`: **Crowd check**. The newest trades (up to 300, last 24 h) on the token's main pool (the listed pool with the most 24 h volume; reported reserve is not used because spoof pools report billions). Counted in code: trades vs unique wallets, top-5 wallets' share of volume, wallets that both bought and sold, and a dance floor of one dot per wallet sized by volume (each links to Solscan).
- `GET /onchain/networks/solana/tokens/{address}`: price, decimals and total reserve for the **token check before buying**.
- `GET /onchain/networks/solana/tokens/{address}/trades`: recent trades, used to compare your position with the largest and typical recent sell.
Exit cost is an estimate: selling value V into a token side of T = reserve/2 costs about V / (T + V) (constant-product approximation over total liquidity). Data is attributed in the app, on the share card and here as "Data by CoinGecko API", alongside "Data provided by CoinGecko" and "On-chain data provided by GeckoTerminal". Jupiter quotes are labelled separately ("Sell quotes by Jupiter", "Live quote (Jupiter → USDC)").

### Crowd check thresholds (`CROWD` in lib/egress.js, shown on screen)
| Verdict | Rule (main pool, last 24 h) |
|---|---|
| Empty Room | under 10 trades, or under 5 wallets |
| Private Party | under 25 wallets, or the top 5 wallets made 70%+ of volume |
| Packed | everything else |

An Empty Room or Private Party adds an amber flag that can narrow an open door, never jam it; for deep, listed assets (over $5M liquidity and listed or GT-verified) it is an info note only. A small crowd is not proof of anything; the UI says "wallets", never "people", and makes no wash-trading claim.

### Live quote check (Jupiter, read-only)
For the 10 largest holdings the server asks Jupiter's keyless quote API (`GET https://api.jup.ag/swap/v1/quote`, input = the token, output = USDC, `restrictIntermediateTokens=true`) what selling the whole balance would return. The quote's shortfall against CoinGecko's value becomes the door's cost, so the verdict uses the quote when one exists; other doors say **Estimate only**. A Jupiter "no route" jams the door. Egress never builds or signs a transaction. Keyless access is limited to about 0.5 requests/second per IP; an optional free-tier `JUPITER_API_KEY` raises that. CoinGecko stays the core data source (holdings, prices, liquidity, locks, pools, trades).

### Summary math
"$X on paper" is CoinGecko's value of every holding over $1. "About $Y if you sell today" adds the live quote where there is one, else the estimated proceeds for open and narrow doors; jammed doors without a quote and unknown doors count as $0.

## How Solana is used
- Solana onchain data: SPL token balances, pools on Solana DEXes, token mint and freeze authorities.
- Live sell quotes from Jupiter, Solana's swap aggregator, to USDC (read-only).
- Solscan links for every wallet on the crowd dance floor.
- Wallet connect: Phantom, Solflare or Backpack (injected Solana provider) to read your public key. Egress never asks you to sign.

## Run it
```bash
cp .env.example .env   # add COINGECKO_API_KEY (Analyst key) and CG_DEMO_KEY (free Demo key); the schedule below picks which is primary
npm install
npm run dev            # http://localhost:3000, or /?demo=1 for the demo wallet
```
With no key or if the API fails, the demo wallet falls back to a **recorded snapshot** of real API responses (`data/seed.json`, captured 13 Dec 2026), labelled in the UI. Nothing in it is hand-edited.

## Product features
- **Exit check** for any Solana wallet: paste, connect (read-only) or open the demo. Summary first: "$X on paper, about $Y if you sell today", then open, narrow and jammed counts.
- **Next step on each door**: the largest amount sellable under 2% price impact, plus the main reason for the verdict.
- **Estimate vs live quote** on each of the 10 largest doors.
- **Crowd check**: "300 trades. Only 19 wallets." on each checked door, with the dance floor in the detail panel.
- **Token check before buying**: paste any token address and a dollar amount.
- **Plain English**: one line each for price impact, impostor ticker, freeze authority, mint authority and the crowd check.
- **Share card** with door counts and paper vs sell-today value (never the wallet address).
- **Watchlist without accounts**: press Watch on any wallet; the list lives in your browser (localStorage) and can be shared as a link (`/?watch=addr1,addr2`).
- **Changes since your last check**: every check saves a compact snapshot in your browser; the next check shows which doors moved (for example *walk out → stuck*), which tokens are new and which are gone.
- **Alerts**: with alerts on, the open app (tab or installed PWA) re-checks watched wallets every 30 minutes and shows a browser notification when a door moves. There is no push server or email (see *Not included* below).
- **Installable app** (PWA manifest, icons, offline page), About, Method and FAQ, Privacy, Terms, custom 404 and error pages, sitemap, robots, Open Graph cards, JSON-LD.
- **Ops**: structured JSON logs for every request (wallet addresses shortened), `/api/health` for uptime checks, Vercel Speed Insights (Web Analytics ready behind `NEXT_PUBLIC_VERCEL_ANALYTICS=1`), strict security headers (CSP, HSTS, frame-ancestors none, nosniff, referrer and permissions policies), per-IP and per-instance rate limits.

## Which CoinGecko plan the live site uses
**Schedule (automatic, no action needed):** the live site uses the hackathon **Analyst plan as primary until judging ends, 22 Dec 2026 23:59:59 WAT**, and switches by itself to the **free Demo plan as primary from 23 Dec 2026 00:00 WAT**. Until 31 Dec the other plan is the automatic backup; after 31 Dec the Analyst key ends and Egress runs on Demo alone (the demo wallet falls back to its recorded snapshot if Demo is out of credits).

- The cutoff lives in `lib/cg-client.js` (`primaryPlan()`). `COINGECKO_DEMO_FROM` moves it (default `2026-12-22T23:59:59+01:00`); an unreadable value keeps the default.
- `COINGECKO_PLAN=auto` (or unset) follows the schedule. `COINGECKO_PLAN=demo` or `COINGECKO_PLAN=analyst` fixes the plan by hand. `COINGECKO_TIER=demo` forces Demo only (tests).
- The free Demo plan (api.coingecko.com, header `x-cg-demo-api-key`) allows about 10,000 credits a month and 100 calls a minute, 1 credit per call.

While Analyst is primary, if the Analyst key is rejected (401/403) the Demo plan answers that call. While Demo is primary, any Demo call that fails, is rate limited or runs out of credits goes to Analyst (until 31 Dec).

`GET /api/health` shows the plan in use now and per-instance counters (never any key): `"plan":"analyst"` or `"demo (free)"`, plus `cg.planSetting` and `cg.demoFrom`, `cg.demo` and `cg.pro` call counts, cooldowns. Wallet and token responses carry an `x-egress-data-plan` header (`demo`, `analyst`, `demo+analyst-backup`, `cache` or `snapshot`), and server logs record the same per request.

| | Free Demo plan (primary from 23 Dec) | Analyst plan (primary until 22 Dec, backup until 31 Dec) |
|---|---|---|
| Holdings | Solana RPC token accounts, priced with CoinGecko onchain simple price + multi-token metadata. Tokens CoinGecko can't price are not listed; wallets with over 90 token accounts are priced partially (common tokens first) | CoinGecko wallet balances endpoint: every holding with value and reserve in one call |
| Freeze, mint, holder and Crowd checks | 8 largest tokens plus SOL | 12 largest tokens plus SOL |
| Recent sells | From the main pool's trades (the per-token trades endpoint is Analyst-only) | Per-token trades endpoint |
| Cache | Info and pools 30 min, trades 10 min, prices 5 min, plus CDN cache (demo wallet 30 min, other wallets 5 min, token checks 10 min) | 60 s |
| Jupiter quotes, share card, watchlist, token check | Same | Same |

### Credits per check on the Demo plan (measured, 1 credit per CoinGecko call)
| Action | Cold cost | Repeat within the cache window |
|---|---|---|
| Wallet check, small wallet (6 holdings) | about 17 credits | 0 |
| Wallet check, busy wallet (34 holdings, 8 tokens checked) | about 30 credits | 0 |
| Demo wallet | about 17 credits, then served from the CDN for 30 min | 0 |
| Token check before buying | 4 credits (token, info, pools, pool trades); 1 to 3 when the token was recently seen | 0 |
Roughly 10,000 credits cover 330 to 590 cold wallet checks, or about 2,500 cold token checks, a month, and far more with caching. Per wallet: 1 call per 30 mints priced, 1 per 30 for metadata, and 3 per checked token (info, pools, pool trades). When Demo hits its limit, the Analyst backup answers; when both are out, the demo wallet shows its recorded snapshot and other wallets show a clear message. A Demo 429 pauses the Demo plan for 60 s (1 hour if the message says the monthly credits are gone) so traffic goes to the backup instead of hammering it.

Set `CG_DEMO_KEY` (free Demo key) and `COINGECKO_API_KEY` (Analyst key). The schedule above decides which is primary.

## Not included (and why)
- **Email alerts**: free senders (for example Resend's free tier) need a verified sender domain to email arbitrary users, and Egress has no domain yet. Browser notifications are used instead.
- **Background push** while the app is closed: needs a push subscription store and a scheduler; Vercel Hobby cron runs once a day. Planned once there is a domain and a database.
- **Solana Action / Blink**: not shipped, because it could not be verified end to end in a Blink client.

## Screens
| Demo wallet: summary first, every token is a door | Token check before buying (JUP, $2,000): estimate vs live quote, Crowd check dance floor |
|---|---|
| ![Demo wallet results](docs/screenshot-demo.svg) | ![Evidence panel](docs/screenshot-evidence.svg) |

Mobile (390 px): [docs/screenshot-mobile.svg](docs/screenshot-mobile.svg). Screens are captured from the running app with live CoinGecko data.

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
```

| Layer | File | Responsibility |
|---|---|---|
| Engine | `lib/egress.js` | Pure functions, no I/O: `estimateExit`, `buildFlags`, `classify`, `analyzeHolding`, `analyzeWallet`, `summarizeTrades`. JSDoc-typed, clock injected for tests. |
| HTTP client | `lib/cg-client.js` | Only file that knows the API keys. Per-path TTL cache (30 min info/pools on Demo, 60 s on Analyst-primary; 1,500 entries), in-flight de-duplication, automatic Demo→Analyst backup, max 6 concurrent calls, 8 s timeout, one retry on 429/5xx/timeout. |
| Data layer | `lib/coingecko.js`, `lib/solana-rpc.js` | Composes endpoints into a wallet analysis (Analyst path or Demo path); snapshot fallback for the demo wallet only. |
| Watch logic | `lib/watch.js` | Pure snapshot and diff functions for the watchlist; storage in `components/watch-store.js`. |
| Logs | `lib/log.js` | One JSON line per event, no secrets, shortened addresses. |
| Routes | `app/api/*` | Validate input, apply the per-IP limit, map upstream errors to friendly messages (503 when CoinGecko is rate-limited, 502 otherwise). |
| Presentation | `app/page.js`, `components/` | Rendering only; no business rules in the UI. |

### Why it is built this way
- **Engine as pure functions** so every verdict is unit-tested without the network (`npm test`, 52 tests, including a check that the "sellable at up to 2%" figure really costs 2% under the same model, and that the recorded demo produces all three verdicts and an impostor).
- **Credit budget** (Analyst path): one wallet check costs 1 balances call plus 2 calls (info + pools) for each of the 12 largest tokens. Smaller holdings are judged on liquidity alone and labelled as such, which keeps a 100-token whale under ~25 calls. Recent trades are fetched only when a user opens a door.
- **Caching**: identical calls are served from memory within 60 s while the Analyst plan is primary, and for 5 to 30 minutes per endpoint while the free Demo plan is primary (see the plan table above). Concurrent identical calls share one request, and concurrent identical calls share one request, so a shared link going round doesn't multiply API usage. Live responses are also cached by Vercel's CDN: the demo wallet for 30 min, other wallets for 5 min, token checks and recent sells for 10 min. Non-live responses (snapshot, errors) are `private`.
- **Rate limits**: our own 30 requests/min per IP protects the key; on a CoinGecko 429 the client waits 1.2 s and retries once, then the UI says so plainly instead of showing a blank screen. The demo wallet always renders, falling back to the recorded snapshot.
- **Thresholds** (`THRESHOLDS` in the engine): walk out under 2% impact, stuck over 10% or under $1,000 liquidity. Freeze/mint authority and holder concentration are shown as info, not blockers, for established assets (≥ $5M liquidity and verified or listed on CoinGecko) so real USDC is not called stuck.
- **Secrets**: the keys live only in a Vercel environment variable and `.env` (gitignored); `.env.example` ships empty.

## Tests
```bash
npm test   # 52 tests: exit math, verdict thresholds, quotes, Unknown, crowd math and thresholds, snapshot, plan switching, cooldowns, cache
```

## Build log (from 1 December, real git history)
Taken from `git log` on `main`; times are commit times in WAT. Every commit in this repo is dated 13 December 2026. No code predates 1 December 2026: the first commit (`f1d87e2`, "Initial commit") is from 13 Dec 2026 00:06 WAT, and the project was started for this hackathon.

| Time (WAT), 13 Dec 2026 | Commit | Commit message |
|---|---|---|
| 00:06 | f1d87e2 | Initial commit |
| 00:06 | cc51ba2 | Egress M1: exit check core flow, CoinGecko onchain data, seeded demo |
| 00:07 | d34b26a | Add progress notes; trigger first production deploy |
| 00:09 | 828fd8d | Upgrade Next.js to 15.5.29 (security patch); load fonts via stylesheet |
| 00:10 | 486324e | README: live link |
| 00:10 | 4547536 | Mobile: summary grid without empty cell |
| 00:12 | f8b4286 | Shareable result links: URL reflects wallet, Copy link button |
| 00:18 | d140dc9 | M2: holder breakdown, recent-sell check, share card + OG image, empty-wallet state, design polish |
| 00:20 | 54e13c9 | Group share actions; open= accepts a mint prefix; hide share on empty wallets |
| 00:26 | b43e35b | Architecture refactor (pure engine, cached client, rate limit, tests), premium UI pass, README screenshots and rationale |
| 00:29 | 143c497 | Engine: freeze authority on listed-but-shallow tokens is a warning, not a jam (EURC, JLP); test added |
| 00:53 | bd92967 | Real product: watchlist + changes since last check, alerts, About/Privacy/Terms/Method pages, PWA, SEO, security headers, structured logs, health check, Demo-plan fallback |
| 00:55 | c069d29 | README: product features, Demo-plan longevity, not-included list; FAQ and Watch button styles |
| 01:10 | 5484986 | Live Jupiter quotes, summary first, next step per door, Crowd check (pool trades), token check before buying, plain English, Unknown verdict, share card without wallet address; 32 tests |
| 01:18 | 0cb91a5 | README: Jupiter quotes, Crowd check thresholds, summary math, build log; new screenshots |
| 01:20 | 725157f | Method page: Open/Narrow/Jammed wording, Unknown, live quote and crowd rules |
| 01:52 | 718fe7f | Run on free CoinGecko Demo plan with Analyst backup, long caching, credit estimates |
| 01:59 | bea79e0 | Schedule: Analyst plan primary until end of 22 Dec WAT, then free Demo plan |
| later | this release | Final submission polish: attribution spelling, README accuracy, real screenshots, demo script |

## Credits per check on the Demo plan (measured, 1 credit per CoinGecko call)
| Action | Cold cost | Repeat within the cache window |
|---|---|---|
| Wallet check, small wallet (6 holdings) | about 17 credits | 0 |
| Wallet check, busy wallet (34 holdings, 8 tokens checked) | about 30 credits | 0 |
| Demo wallet | about 17 credits, then served from the CDN for 30 min | 0 |
| Token check before buying | 4 credits (token, info, pools, pool trades); 1 to 3 when the token was recently seen | 0 |
Roughly 10,000 credits cover 330 to 590 cold wallet checks, or about 2,500 cold token checks, a month, and far more with caching. Per wallet: 1 call per 30 mints priced, 1 per 30 for metadata, and 3 per checked token (info, pools, pool trades). When Demo hits its limit, the Analyst backup answers; when both are out, the demo wallet shows its recorded snapshot and other wallets show a clear message. A Demo 429 pauses the Demo plan for 60 s (1 hour if the message says the monthly credits are gone) so traffic goes to the backup instead of hammering it.

Set `CG_DEMO_KEY` (free Demo key) and `COINGECKO_API_KEY` (Analyst key). The schedule above decides which is primary.

## Not included (and why)
- **Email alerts**: free senders (for example Resend's free tier) need a verified sender domain to email arbitrary users, and Egress has no domain yet. Browser notifications are used instead.
- **Background push** while the app is closed: needs a push subscription store and a scheduler; Vercel Hobby cron runs once a day. Planned once there is a domain and a database.
- **Solana Action / Blink**: not shipped, because it could not be verified end to end in a Blink client.

## Screens
| Demo wallet: summary first, every token is a door | Token check before buying (JUP, $2,000): estimate vs live quote, Crowd check dance floor |
|---|---|
| ![Demo wallet results](docs/screenshot-demo.svg) | ![Evidence panel](docs/screenshot-evidence.svg) |

Mobile (390 px): [docs/screenshot-mobile.svg](docs/screenshot-mobile.svg). Screens are captured from the running app with live CoinGecko data.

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
```

| Layer | File | Responsibility |
|---|---|---|
| Engine | `lib/egress.js` | Pure functions, no I/O: `estimateExit`, `buildFlags`, `classify`, `analyzeHolding`, `analyzeWallet`, `summarizeTrades`. JSDoc-typed, clock injected for tests. |
| HTTP client | `lib/cg-client.js` | Only file that knows the API keys. Per-path TTL cache (30 min info/pools on Demo, 60 s on Analyst-primary; 1,500 entries), in-flight de-duplication, automatic Demo→Analyst backup, max 6 concurrent calls, 8 s timeout, one retry on 429/5xx/timeout. |
| Data layer | `lib/coingecko.js`, `lib/solana-rpc.js` | Composes endpoints into a wallet analysis (Analyst path or Demo path); snapshot fallback for the demo wallet only. |
| Watch logic | `lib/watch.js` | Pure snapshot and diff functions for the watchlist; storage in `components/watch-store.js`. |
| Logs | `lib/log.js` | One JSON line per event, no secrets, shortened addresses. |
| Routes | `app/api/*` | Validate input, apply the per-IP limit, map upstream errors to friendly messages (503 when CoinGecko is rate-limited, 502 otherwise). |
| Presentation | `app/page.js`, `components/` | Rendering only; no business rules in the UI. |

### Why it is built this way
- **Engine as pure functions** so every verdict is unit-tested without the network (`npm test`, 52 tests, including a check that the "sellable at up to 2%" figure really costs 2% under the same model, and that the recorded demo produces all three verdicts and an impostor).
- **Credit budget** (Analyst path): one wallet check costs 1 balances call plus 2 calls (info + pools) for each of the 12 largest tokens. Smaller holdings are judged on liquidity alone and labelled as such, which keeps a 100-token whale under ~25 calls. Recent trades are fetched only when a user opens a door.
- **Caching**: identical calls are served from memory within 60 s while the Analyst plan is primary, and for 5 to 30 minutes per endpoint while the free Demo plan is primary (see the plan table above). Concurrent identical calls share one request, and concurrent identical calls share one request, so a shared link going round doesn't multiply API usage. Live responses are also cached by Vercel's CDN: the demo wallet for 30 min, other wallets for 5 min, token checks and recent sells for 10 min. Non-live responses (snapshot, errors) are `private`.
- **Rate limits**: our own 30 requests/min per IP protects the key; on a CoinGecko 429 the client waits 1.2 s and retries once, then the UI says so plainly instead of showing a blank screen. The demo wallet always renders, falling back to the recorded snapshot.
- **Thresholds** (`THRESHOLDS` in the engine): walk out under 2% impact, stuck over 10% or under $1,000 liquidity. Freeze/mint authority and holder concentration are shown as info, not blockers, for established assets (≥ $5M liquidity and verified or listed on CoinGecko) so real USDC is not called stuck.
- **Secrets**: the keys live only in a Vercel environment variable and `.env` (gitignored); `.env.example` ships empty.

## Tests
```bash
npm test   # 52 tests: exit math, verdict thresholds, quotes, Unknown, crowd math and thresholds, snapshot, plan switching, cooldowns, cache
```

## Build log (from 1 December, real commit dates)
All work happened on 13 Dec 2026 (WAT), in this repo's history:
| Time (WAT) | Commit | What |
|---|---|---|
| 00:06 | f1d87e2, cc51ba2 | Initial commit; M1 exit check core flow, CoinGecko onchain data, seeded demo |
| 00:07–00:12 | d34b26a – f8b4286 | First deploy, Next.js security upgrade, mobile summary, shareable links |
| 00:18–00:20 | d140dc9, 54e13c9 | Holder breakdown, recent-sell check, share card + OG image, empty state |
| 00:26–00:29 | b43e35b, 143c497 | Architecture refactor (pure engine, cached client, rate limit, tests), engine fix |
| 00:53–00:55 | bd92967, c069d29 | Watchlist, alerts, About/Privacy/Terms/Method, PWA, Demo-plan fallback |
| earlier today | (see git log) | Live Jupiter quotes, summary first, next step per door, Crowd check, token check, plain English, Unknown verdict, share card without address |
| earlier | 718fe7f | Free Demo plan primary with Analyst backup, long cache, credit estimates |
| latest | this release | Date schedule: Analyst primary until end of 22 Dec WAT, then free Demo plan, automatic |

## Credits
Built by Demir ([demir-sama](https://github.com/demir-sama)). MIT licence. Not financial advice.

Data by CoinGecko API. Data provided by CoinGecko. On-chain data provided by GeckoTerminal. Sell quotes by Jupiter.
