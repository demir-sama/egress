# Methodology

How the numbers are measured and judged. Thresholds and labels match the live app.

### Three measurements, kept apart
| Name | Definition | Drives the verdict? |
|---|---|---|
| **Execution shortfall** | Reference value (**CoinGecko price × balance**, or × amount in the sell simulator) minus a live Jupiter quote's USDC proceeds, in $ and % | **Yes, whenever a live quote exists.** It is what the sale pays against what the wallet shows. |
| **Jupiter price impact** | `priceImpactPct` exactly as Jupiter reports it for that swap (a fraction, capped at 1 = 100%) | **No.** Shown next to the shortfall for comparison. Jupiter measures it against its own reference price, which can differ from CoinGecko's. |
| **Estimated pool impact** | Constant-product model V ÷ (T + V), T = CoinGecko's token liquidity total (the token's side only, not halved) | **Only when no live quote exists.** |

Red flags (no route, impostor, honeypot, freeze on an unlisted token, under $1,000 liquidity) override all three. `measuresOf()` in `lib/egress.js` returns them as separate fields, and tests keep them apart.

### Exit Gap (summary math)
Exit Gap = shown value (CoinGecko price × balance, every holding over $1) − estimated recoverable value − price uncertain. Recoverable counts a live quote's proceeds, else the estimate for Open and Narrow doors; Jammed doors without a quote, blocked doors and Unknown doors count $0 (`lib/recoverable.js`). The gap splits exactly into execution shortfall + estimated pool impact + no way out + can't verify.

**Price uncertain.** When a token's reference price is disputed (see below), Egress doesn't show a firm dollar shortfall for it. A live quote's USDC proceeds still count as recoverable; the rest of its shown value goes into a separate **price uncertain** amount, hatched in the bar and kept out of the Exit Gap headline. So shown = recoverable + Exit Gap + price uncertain, exactly (unit-tested).

**Which row decides.** Most severe first, then most explanatory: a red flag (no route, impostor, honeypot, freeze on an unlisted token, under $1,000 in pools), then the sale cost if over 2%, then the first amber signal in this order: reference price uncertain, freeze, mint, young pool, almost no trading, holder concentration, few traders. Reference-price uncertainty comes before concentration because it changes how every dollar on the card should be read (`AMBER_ORDER` in `lib/egress.js`; the same order picks the plain reason).

### Sell simulator
`GET /api/ladder?token=&custom=` prices $100, $500, $1k, $5k, $10k and a custom amount with read-only Jupiter sell quotes (two at a time, 60 s cache per token and size (`lib/ladder-quotes.js`), no more quotes after a 429. Individual Jupiter quotes (`lib/jupiter.js`) use a separate 30 s cache). Each size shows its execution shortfall and Jupiter price impact, or the estimated pool impact when no quote came back, with a recovery-vs-size chart. Pool-drop scenarios and an entry price are labelled hypothetical.

### Evidence for every verdict
Each card lists every signal with its value, threshold, source and result (Blocks / Warns / Context / Pass / Missing) and marks the row that decided the verdict (`lib/evidence.js`). Missing data shows **Missing** and never counts as a pass. Under $1,000 in pools jams the door but is never called malicious. Solscan links for the token, its pools and the crowd's wallets (CoinGecko doesn't return top-holder addresses, so holders are shown as shares only).

- **Deep and widely traded** (listed or verified, ≥ $1M in pools, ≥ $1M traded in 24 h across its pools, 30+ days): top-10 holders under 90% and a "few traders" crowd are context, not warnings. This fixes JUP showing amber; 90%+ concentration, "almost no trading", mint authority below $5M and all red signals still count.
- **Reference price uncertain** (amber, so never Open): CoinGecko's token price and its deepest pool's price differ by more than 25%, a real Jupiter buy pays more than 25% less per token than the reference, or a live sell quote pays under half while the pool model says under 10%.
- **One engine:** `/api/check`, the Blink token check and "Check before you buy" all run `prebuyCheck` (`checkToken` delegates to it), so they can't disagree.

### Exit health history (daily snapshots)
- **Watch a token, no account:** "Watch this token" on any token check or wallet card. Your list stays in the browser; `POST /api/watch {mint}` adds the mint to a shared daily list in Neon (`watched_tokens`, capped at 150; only the token address is stored) and records a first snapshot straight away.
- **Daily job:** four Vercel Cron entries in `vercel.json` call `/api/cron/snapshot?shard=0..3` once a day (01:00–04:00 UTC, about ±1 h on Hobby). The route requires `Authorization: Bearer $CRON_SECRET` (Vercel sends it). Each check stores price, liquidity, 24 h volume, the verdict for a $1,000 sale and the cost of selling $100/$1k/$10k in `exit_snapshots`, each under its own name (execution shortfall + Jupiter price impact, or estimated pool impact, or no route). Jupiter quotes are paced about one a second.
- **History page** `/history/<mint>` (`GET /api/history`): "Is the exit getting easier or harder?" charts the recorded cost per size and lists verdict changes. Trends compare the latest check with the earliest one that used the same measurement (`lib/history.js`, unit-tested).
- **Backfill:** past daily volume and price from CoinGecko onchain OHLCV (`/pools/{pool}/ohlcv/day`), labelled backfill and trading activity, never drawn as Egress snapshots.
- **Alerts:** in the app only (token watch panel on the home page). The app says plainly that checks run about once a day.

See also [Architecture](architecture.md) and the [README](../README.md).
