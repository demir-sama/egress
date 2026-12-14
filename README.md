# Egress: thinking of buying? Check the exit first.

**What it is.** The price your wallet shows isn't what you can sell for. Type a Solana token and how much you'd spend, and Egress answers in one sentence: *put in $1,000, and if you sold today you'd get back about $X.* Then a green, amber or red light, the biggest buy that's still easy to sell (from live sell quotes), and plain reasons. It runs on CoinGecko price and pool data, live read-only Jupiter quotes, and a direct Solana read of each token's mint account.

- **Live app:** https://egress-exit.vercel.app
- **Demo video (2:13):** https://youtu.be/BvDmHCDO4XM
- **Blink (Solana Action):** https://egress-exit.vercel.app/api/actions/exit-check

**Try it in 60 seconds**
1. Open https://egress-exit.vercel.app and press one of the examples under the token box: **JUP** (green), **CBUCKS** (amber) or **Stimmy** (red). Lights follow live data, so they can change.
2. On the CBUCKS check, read the sentence, then the sell simulator: the biggest easy buy and the simulator use the same live quotes.
3. Open **See the proof** for the evidence list (each signal with its value, threshold and source, including "Solana on-chain" for freeze and mint authority).
4. Back on the home page, press **See a trapped token** for the demo wallet: shown value vs what it would really sell for.

**Screens** (desktop and phone)

| Home with one-click examples | CBUCKS check: price on screen vs real exit | Demo wallet Exit Gap |
|---|---|---|
| ![Home, desktop](docs/img/home-desktop.png) | ![CBUCKS check, desktop](docs/img/check-cbucks-desktop.png) | ![Wallet Exit Gap, desktop](docs/img/wallet-exit-gap-desktop.png) |
| ![Home, phone](docs/img/home-phone.png) | ![CBUCKS check, phone](docs/img/check-cbucks-phone.png) ![Biggest easy buy, phone](docs/img/check-cbucks-exit-phone.png) | ![Wallet Exit Gap, phone](docs/img/wallet-exit-gap-phone.png) |

## Run it
```bash
git clone https://github.com/demir-sama/egress && cd egress
npm install
cp .env.example .env.local   # add CG_DEMO_KEY: a free CoinGecko Demo key from https://www.coingecko.com/en/api
npm run dev                  # http://localhost:3000, then try /check/demo?amount=1000 or /?demo=1
npm test                     # 196 unit tests, no network
npm run build
# optional browser smoke test:
npm i --no-save playwright && npx playwright install chromium
BASE_URL=http://localhost:3000 npm run test:e2e
```
**About the key.** Live token and wallet checks need a CoinGecko API key; a free Demo key is enough. Without one, the demo token (`/check/demo`) and the demo wallet (`/?demo=1`) still work from the recorded sample (`data/seed.json`, real API responses, labelled "Sample"), and any other check says plainly that it needs a key. We checked CoinGecko's keyless public API on 13 Dec 2026: its onchain endpoints answer 401 "Requests without API key are not allowed", so the README no longer calls the key optional. (`COINGECKO_KEYLESS=1` opts in to trying keyless calls anyway: one at a time, long cache, one retry on a 429.) Every other variable in `.env.example` is optional.

<details><summary>Earlier intro and quick-start notes (kept for reference)</summary>


Type a Solana token (name, symbol or address) and how much you'd spend. Egress answers in one sentence, for example *"Put in $2,000, and if you sold today you'd get back about $1,882.57. That's 5.9% gone just getting in and out."* (the demo token on 13 Dec). Then a green, amber or red light, the biggest buy that's still easy to sell, whether the way out is getting narrower, and plain reasons anyone new to crypto can follow. Already holding tokens? The wallet check shows what each one would really sell for.

**Live app: https://egress-exit.vercel.app** · demo token: https://egress-exit.vercel.app/check/demo?amount=2000 · demo wallet: https://egress-exit.vercel.app/?demo=1

**Demo video (2:13): https://youtu.be/BvDmHCDO4XM**

**Blink (Solana Action): https://egress-exit.vercel.app/api/actions/exit-check** (site URL mapped in [/actions.json](https://egress-exit.vercel.app/actions.json): https://egress-exit.vercel.app/check)

### Run it in 2 minutes (earlier version)
```bash
git clone https://github.com/demir-sama/egress && cd egress
cp .env.example .env.local   # add CG_DEMO_KEY (free CoinGecko Demo key): live checks need it. With no key the demo token and demo wallet run on the recorded sample
npm install
npm run dev                  # open http://localhost:3000, type BONK and $500, press "Check the exit" (or open /check/demo?amount=2000)
npm test                     # 196 unit tests, no network
npm i --no-save playwright && npx playwright install chromium
BASE_URL=http://localhost:3000 npm run test:e2e   # browser smoke test: check before you buy, share link, demo token, reveal, Why?, 390 px, Blink
```


</details>

## Check before you buy (new, 13 Dec)
- **The home page leads with it.** The token box takes a name, symbol or mint address (resolved with CoinGecko's onchain pool search: exact symbol first, then most money in pools, with "Not the one you meant?" alternatives). Amount in US dollars.
- **Biggest easy buy from live quotes.** When Jupiter quotes the simulator sizes, the biggest buy that's still easy to sell is the largest size where it and every smaller size lose under 2% (the same 2% threshold as everywhere), labelled "Backed by a live quote", so it always agrees with the simulator's "Up to $X sells for under a 2% loss". The pool-size figure stays as the fallback when quotes are missing and is shown beside it, labelled "Estimate from pool size". On token checks the top summary, the token card's Next step and the Why? panel all use this same live-quote-backed amount; the pool-size estimate is used only when there's no live quote (labelled "Estimate from pool size (no live quote)"), and in Why? it is shown only for comparison.
- **Price on screen vs real exit.** Right under the sentence: what CoinGecko's price says the tokens your buy gets are worth, next to what a live Jupiter sale of them returns, and the gap in dollars and percent. Labelled as an estimate when no live quote came back.
- **Disputed reference price.** When CoinGecko's token price and its deepest pool's price (or a live buy quote) disagree by more than 25%, or a live sell quote pays under half the reference while the pool model says the sale should cost under 10%, the reference price is disputed. On those checks Egress hides the sell simulator, chart, size table, safe-sell amount, pool-size estimate, estimated pool impact, shortfall percentages and the position value (in the page, the Why? panel, the proof card and the share card). It shows only the live round-trip quote and the note “Price data conflicts, so other sizes can't be estimated.” Missing or conflicting data is never turned into a firm figure or a pass. Other tokens are unchanged.
- **Data freshness line.** Each check says where its key figures came from and how long ago they were fetched: CoinGecko (price and pools), Jupiter quote, Solana on-chain. Only real fetch times are shown.
- **Safer sell size on wallets uses live quotes too.** For narrow or jammed holdings with a live quote, the wallet card, its next step and the Blink use the largest simulator size that sells under 2% on live Jupiter quotes, labelled "Backed by a live quote"; the pool-size estimate stays as the fallback and is shown beside it.
- **Round trip in plain words.** Two read-only Jupiter quotes: what $V of USDC buys, then what selling those tokens straight back returns. If Jupiter doesn't answer, the same pool model as the exit engine: the buy costs V / (T + V), and selling what you got costs the same formula again (T = CoinGecko's token total, not halved). Labelled "Live quotes" or "Estimate".
- **Light.** Green when the round trip loses 2% or less and nothing is flagged. Amber over 2%, or a warning (mint rights, a few wallets holding most of it, a young pool, a thin crowd). Red over 10%, or a red flag (impostor, honeypot, freeze, no route, under $1,000 in pools). Grey when CoinGecko can't price it. (`PREBUY` in `lib/prebuy.js`, unit-tested.)
- **Biggest buy that's still easy to sell**: the exit engine's under-2% size for the position you'd hold, labelled **Estimate from pool size** (it comes from the pool-size model; it reads "Backed by a live quote" only when a live quote already shows the whole position sells under 2%).
- **Two readings instead of one "Confidence".** **Price quote** (High with live quotes on CoinGecko's token price, Medium on a pool price, Low for an estimate) and **Safety checks** (Complete, Incomplete with what is missing, or Not checked). Safety checks are Complete only when freeze authority, mint authority and the holder split all came back.
- **Two liquidity figures, labelled apart.** "Token liquidity, all pools (CoinGecko total)" is CoinGecko's token-level `total_reserve_in_usd`, which counts only the token's own side of its pools; it feeds the estimates as it is (not halved) and the evidence list. "This pool's total" in the pool table is each pool's own `reserve_in_usd`, both sides. They are different measurements and don't match.
- **Is the way out getting narrower?** CoinGecko onchain OHLCV for the main pool: the last 7 days of trading vs the 7 before. Shown as a reason, not used to colour the light, because weekly volume swings a lot even on deep tokens.
- **A share link per check**: `/check/<token>?amount=500`, server-rendered, with its own title, description and share image (`/api/card?buy=<mint>&usd=500`). `/check/demo?amount=2000` is the seeded demo token (CBUCKS): live first, the recorded sample (labelled) if live data fails or takes over 9 s.
- **Blink**: "Check before you buy" is the first button of the Egress Action, in one box for the token and the dollars you'd spend (for example "BONK 1000"; no amount means $1,000), and `/api/actions/exit-check?buy=<mint>` is a ready-made Blink for one token with $100 / $500 / $2,000 buttons. Text answers only, never a transaction. Tested in the official Dialect Blinks client (@dialectlabs/blinks 0.22.5, rendered locally in headless Chromium on 13 Dec 2026, since dial.to was unreachable): all five buttons render and answer with text, nothing was ever sent for signing; a real wallet app and the dial.to site itself were not tested.
- An unknown token, no pool, no price and API errors each get a plain message and a link to the demo token. Never a blank screen.

## What's new (13 Dec, after the first submission)
<details><summary>Show</summary>

- **Solana Action and Blink.** "Egress exit check" runs inside any Blink client: check the wallet you're connected with, any wallet or **.sol name**, or a token before you buy. Every button is read-only: the Action answers with text (type `post`), never a transaction, so nobody is asked to sign.
- **.sol names** work in the wallet box too (looked up with Solana Name Service, and the address is shown next to the name).
- **"Is this door getting narrower?"** Two weeks of the main pool's daily trading from CoinGecko's onchain OHLCV, in every Why? panel, with a small bar chart.
- **Plain words in Why?**: "Many traders / Few traders / Almost no trading" instead of nicknames, stats that stack cleanly on a phone, and a "What does this mean?" note on the big reveal.
- **A reason to come back**: after the doors, one strip to watch the wallet (Egress shows which doors moved since your last check), copy the link or share the card.
- **"Was this useful? Yes / No"**: counts only (answer, where, time), stored in Postgres (Neon). No IP, wallet or cookie.

Egress is a sell check for Solana wallets. Press **See a trapped token** to open a real public wallet, or paste your own address. Every token becomes a door, and the page opens on one number: the holding with the biggest real gap, as *"Looks like $X. You'd get about $Y."*

- **Open · easy to sell**: selling the whole position costs under 2% (the **execution shortfall** of a live Jupiter quote when there is one, else the **estimated pool impact**), and nothing locks the door.
- **Narrow · sell in pieces**: you'd have to leave in pieces, or there is a warning worth reading (including a thin crowd).
- **Jammed · can't sell**: selling would cost over 10% (same measure as above), liquidity is under $1,000, the token is an impostor of a well-known ticker, it is flagged as a honeypot, or the issuer can freeze it.
- **Unknown**: CoinGecko has no liquidity figure and no live quote came back. Missing data is never shown as Open.

Built for Long Tail, the CoinGecko API x Superteam hackathon on Solana (Consumer Apps track). New project, built from 1 December (first commit 13 Dec 2026; see Build log).

![Egress homepage: large headline, the one main button "See a trapped token", and the wallet input below it](docs/screenshot-landing.png)

</details>

## Problem
People find out a token is hard to sell *after* they buy it. Wallets show what a token is *worth*, not whether you can *sell* it. Long-tail tokens, thin pools and lookalike tickers ("USDT" that isn't USDT) trap people who are new to crypto.

## Solution
Ask before you buy: put in $V, and what would you get back if you sold today? Then, for what you already hold, one question, one screen: can you leave? Each holding gets a plain-language verdict with the reason, and a detail panel with the numbers behind it.

## How it works
1. **Resolve.** A token name, symbol or address goes through CoinGecko's onchain search; a wallet or .sol name is read through CoinGecko's wallet balances (or Solana RPC on the free plan).
2. **Ask the market.** For each token: CoinGecko token info and pools (price, liquidity, authorities, holders, verification), then read-only Jupiter quotes for the sale (and the buy, before you buy).
3. **Measure.** Execution shortfall from the quote against CoinGecko's price; estimated pool impact only when no quote exists; Jupiter's own price impact shown beside it for comparison.
4. **Judge.** One pure engine (`lib/egress.js`) turns the numbers into a door (Open, Narrow, Jammed, Unknown) or a light (green, amber, red, grey), and `lib/evidence.js` lists every signal with its threshold, source and result, marking the row that decided.
5. **Add up.** `lib/recoverable.js` applies one rule per holding, so shown = recoverable + Exit Gap + price uncertain to the cent.
6. **Remember.** Watched tokens get a daily snapshot (Vercel Cron to Neon Postgres), and the history page says whether the exit is getting easier or harder.

## Where each number comes from
| Data point | Provider |
|---|---|
| Token price (the reference value) | CoinGecko onchain token price; deepest-pool price when CoinGecko has none (labelled) |
| Pool liquidity, 24 h volume, pool age, pool price | CoinGecko onchain pools |
| Mint and freeze authority, honeypot flag, holder shares, verification | CoinGecko onchain token info |
| Wallet holdings and values | CoinGecko onchain wallet balances (Analyst); Solana RPC balances priced by CoinGecko (Demo) |
| Recent trades and the crowd check | CoinGecko onchain pool trades |
| Two-week trading trend and history backfill | CoinGecko onchain OHLCV |
| Sale and buy proceeds, Jupiter price impact | Jupiter quote API, keyless, read-only |
| Estimated pool impact | Egress model, V ÷ (T + V), from CoinGecko liquidity |
| Daily exit snapshots | Egress, stored in Neon Postgres |
| .sol names | Solana Name Service |

## How CoinGecko API is used
All data is server-side from the CoinGecko API. Endpoints below work on the free Demo plan except where marked Analyst-only (used for the backup path):
- (Analyst-only) `GET /onchain/wallets/{address}/balances?networks=solana`: holdings, USD value and each token's total reserve in USD.
- `GET /onchain/networks/solana/tokens/{address}/info`: mint and freeze authority, honeypot flag, holder distribution, GT verification.
- `GET /onchain/networks/solana/tokens/{address}/pools`: top pools, DEX, liquidity and pool age.
- `GET /onchain/networks/solana/pools/{pool}/trades?token={mint}`: **Crowd check**. The newest trades (up to 300, last 24 h) on the token's main pool (the listed pool with the most 24 h volume; reported reserve is not used because spoof pools report billions). Counted in code: trades vs unique wallets, top-5 wallets' share of volume, wallets that both bought and sold, and a dance floor of one dot per wallet sized by volume (each links to Solscan).
- `GET /onchain/search/pools?query={name}&network=solana&include=base_token,quote_token`: turns a name or symbol typed into **Check before you buy** into a mint address.
- `GET /onchain/networks/solana/tokens/{address}`: price, decimals and total reserve for **Check before you buy**.
- `GET /onchain/networks/solana/tokens/{address}/trades`: recent trades, used to compare your position with the largest and typical recent sell.
- `GET /onchain/networks/solana/pools/{pool}/ohlcv/day?limit=15&token={mint}`: **"Is this door getting narrower?"** The main pool's daily volume and price for the last two weeks. Egress drops today's unfinished day and compares the average daily volume of the last 7 full days with the 7 before (`lib/trend.js`, unit-tested). Works on the free Demo plan, cached like every other call.
**Estimated pool impact** (used only when there is no live quote): selling value V into a token side of T costs about V / (T + V) (constant-product approximation), where T is CoinGecko's token-level `total_reserve_in_usd` **as is**. Checked on 13 Dec 2026 against pool composition for 14 Solana tokens: that total counts only the token's own side of its pools (total ÷ token-side sum: 0.97 to 1.03 for 12 of 14; lower for the other two), while a pool's own `reserve_in_usd` counts both sides (it equals base plus quote liquidity). So the token total is used directly and a pool-level total would be halved. An earlier version of the model halved the token total, which counted its side twice and made the estimates about twice as cautious as they should be. Data is attributed in the app, on the share card and here as "Data by CoinGecko API", alongside "On-chain data provided by GeckoTerminal" (CoinGecko's attribution guide: https://brand.coingecko.com/resources/attribution-guide). The site footer shows "Built by Demir" apart from these credits. Jupiter quotes are labelled separately ("Sell quotes by Jupiter", "Live quote (Jupiter → USDC)").

### Crowd check thresholds (`CROWD` in lib/egress.js, shown on screen)
| Verdict | Rule (main pool, last 24 h) |
|---|---|
| Almost no trading | under 10 trades, or under 5 wallets |
| Few traders | under 25 wallets, or the 5 busiest wallets made 70%+ of volume |
| Many traders | everything else |

"Almost no trading" or "Few traders" adds an amber flag that can narrow an open door, never jam it; for deep, listed assets (over $5M liquidity and listed or GT-verified) it is an info note only. A small crowd is not proof of anything; the UI says "wallets", never "people", and makes no wash-trading claim.

### Live quote check (Jupiter, read-only)
For the 10 largest holdings the server asks Jupiter's keyless quote API (`GET https://api.jup.ag/swap/v1/quote`, input = the token, output = USDC, `restrictIntermediateTokens=true`) what selling the whole balance would return. The door's cost is then the **execution shortfall**: CoinGecko price × balance minus the quote's USDC proceeds, in $ and %. Jupiter's own `priceImpactPct` is shown beside it as **Jupiter price impact**, exactly as reported, and is never used for the verdict. Doors without a quote say **Estimate only** and use the **estimated pool impact**. A Jupiter "no route" jams the door. Egress never builds or signs a transaction. Keyless access is limited to about 0.5 requests/second per IP; an optional free-tier `JUPITER_API_KEY` raises that. CoinGecko stays the core data source (holdings, prices, liquidity, locks, pools, trades).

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
`GET /api/ladder?token=&custom=` prices $100, $500, $1k, $5k, $10k and a custom amount with read-only Jupiter sell quotes (two at a time, 60 s cache, no more quotes after a 429). Each size shows its execution shortfall and Jupiter price impact, or the estimated pool impact when no quote came back, with a recovery-vs-size chart. Pool-drop scenarios and an entry price are labelled hypothetical.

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

## How Solana is used
- Solana onchain data: SPL token balances, pools on Solana DEXes, token mint and freeze authorities.
- **Holder split from Solana when CoinGecko has none** (`lib/holders-onchain.js`): `getTokenLargestAccounts` (the 20 largest token accounts) plus `getTokenSupply`, exact BigInt maths, labelled "Solana on-chain". Accounts 21 to 40 aren't returned, so they are counted in "Everyone else", never guessed. Pools and exchanges count as accounts. The public mainnet RPC rate-limits this call hard, so on a busy minute the read can fail; then the split stays missing and Safety checks stay Incomplete. A dedicated `SOLANA_RPC_URL` makes it reliable.
- **Blink icon** is an absolute PNG URL ending in .png (`/api/actions/icon/door.png`, image/png), as Blink inspectors expect.
- **Direct Solana read of the mint account** (`lib/mint-authority.js`): when CoinGecko returns null for a token's freeze or mint authority, Egress reads the mint account itself over Solana JSON-RPC (`getMultipleAccounts`, public mainnet RPC or `SOLANA_RPC_URL`) and parses the mint and freeze authority options. One parser covers both token programs: SPL Token and Token-2022 share the first 82 bytes of the mint layout (CBUCKS is Token-2022). The evidence list shows the source as "Solana on-chain". It fills only the fields CoinGecko left null and never overwrites a CoinGecko value; if the read fails the field stays missing and Safety checks stay Incomplete (missing is never counted as safe). Tested on real mainnet fixtures for BONK (SPL Token, both revoked), CBUCKS (Token-2022, both revoked) and USDC (SPL Token, both set).
- Live quotes from Jupiter, Solana's swap aggregator (read-only): USDC → token for the buy and token → USDC for the sale.
- Solscan links for every wallet on the crowd dance floor.
- Wallet connect: Phantom, Solflare or Backpack (injected Solana provider) to read your public key. Egress never asks you to sign.
- **Solana Action / Blink** (`/api/actions/exit-check`, `/actions.json`): GET returns the Action (icon, title, description, inputs for the connected wallet, a wallet or .sol name, a token before you buy (one box for the token and the dollars, like "BONK 1000"), or a token address); no button asks for two inputs, so Blink clients that draw a form show all five buttons; POST runs the same engine and answers with a `post` response whose next action is shown inline, plus an `external-link` to the full check. CORS and `X-Action-Version` / `X-Blockchain-Ids` headers per the spec. "Check my connected wallet" uses only the `account` public key the Blink client sends. No transaction is ever built.
- **.sol names** resolved through Solana Name Service (SNS SDK proxy) in the wallet box and the Blink.

## More setup options
<details><summary>Plans, exit history and re-recording the sample</summary>

```bash
cp .env.example .env.local   # add COINGECKO_API_KEY (Analyst key) and CG_DEMO_KEY (free Demo key); the schedule below picks which is primary
npm install
npm run dev            # http://localhost:3000, or /?demo=1 for the demo wallet
# optional, for exit history: DATABASE_URL (Neon) and CRON_SECRET (any long random value)
```
With no key or if the API fails, the demo wallet falls back to a **recorded snapshot** of real API responses (`data/seed.json`, captured 13 Dec 2026), labelled in the UI. Nothing in it is hand-edited. The demo wallet is a public Solana wallet (9rSG…AwF, a regular system-owned account with 8 holdings); re-record the sample with `node scripts/record-seed.mjs <wallet>` followed by `node scripts/record-crowd.mjs`.

</details>

## Product features
- **The reveal**: the page opens on one large line for the holding with the biggest real gap, "Looks like $X. You'd get about $Y.", labelled **Live quote**, **Estimate** or **Sample** with the time. A gap is real when selling costs at least $1 and at least 2% of the value (the app's own thresholds); the largest dollar gap wins, and a jammed token with $0 sellable counts. If no holding has a real gap it says so. Nothing is invented: both numbers are the holding's own value and its sell-today value from the wallet total. Unknown doors are never picked.
- **One main button**: "See a trapped token" opens the demo wallet. The recorded sample appears at once (labelled Sample) and live data replaces it when it arrives; if live data fails, the sample stays and says so. The wallet and token inputs sit below the button.
- **Exit check** for any Solana wallet: paste, connect (read-only) or open the demo. Then "$X on paper, about $Y if you sell today" and the counts (easy to sell, sell in pieces, can't sell).
- **Each door shows three things**: the verdict, one plain reason and one next step (for example the largest amount you can sell at a time to keep the price drop under 2%). Everything else (the numbers, estimate vs live quote, holders, recent sells, pools, Crowd check) is behind a **Why?** button.
- **Estimate vs live quote** on each of the 10 largest doors.
- **Crowd check**: shown as trades vs wallets, with the dance floor, inside each checked door's **Why?** panel.
- **Token check before buying** (behind the "Check a token instead" toggle under the wallet input): paste any token address and a dollar amount.
- **Plain English**: one line each for price impact, impostor ticker, freeze authority, mint authority and the crowd check.
- **Share card** with door counts and paper vs sell-today value (never the wallet address).
- **Watchlist without accounts** (collapsed under "Watchlist and alerts" below the results): press Watch on any wallet; the list lives in your browser (localStorage) and can be shared as a link (`/?watch=addr1,addr2`).
- **Changes since your last check**: every check saves a compact snapshot in your browser; the next check shows which doors moved (for example *open → jammed*), which tokens are new and which are gone.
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

## Limits
- **Estimates, not guarantees.** A quote is a price for that moment; the sale itself can pay differently. Egress never trades.
- **Disputed prices stay disputed.** When CoinGecko's token price and the pools disagree (Stimmy on 13 Dec: deepest pool $0.000287, a real buy implies about $0.0000047), Egress sets the value aside as price uncertain instead of picking a number.
- **Missing authority data** shows Missing and makes Safety checks read Incomplete (CBUCKS: CoinGecko and GeckoTerminal return no value for freeze and mint authority, 13 Dec; the mint is a Token-2022 token. Egress now reads the mint account on Solana directly when CoinGecko has no value, and that read shows both authorities revoked, so CBUCKS shows Safety checks: Complete when the read succeeds. If a read fails, the field stays Missing and Safety checks stay Incomplete). CoinGecko returns "unknown" for the honeypot flag on every Solana token we checked, so that flag also shows Missing and isn't counted.
- **Holders are shares only.** CoinGecko doesn't return top-holder addresses, so they can't be linked to Solscan; pool, token and crowd wallets are linked.
- **History is young.** Daily snapshots started on 13 Dec 2026 (about one point per token so far); older days are OHLCV backfill, labelled as trading activity.
- **Coverage.** Quotes for the 10 largest holdings, safety checks for the 12 largest (8 on the free plan), holdings under $1 skipped, at most 100 per wallet.
- **Keyless Jupiter.** Rate-limited; on a 429 Egress falls back to the labelled estimate.

## Not included (and why)
- **Email alerts**: free senders (for example Resend's free tier) need a verified sender domain to email arbitrary users, and Egress has no domain yet. Browser notifications are used instead.
- **Background push** while the app is closed: needs a push subscription store and a scheduler; Vercel Hobby cron runs once a day. Planned once there is a domain and a database.

## Screens
All screens were captured from the live app (https://egress-exit.vercel.app) with live CoinGecko data on 13 Dec 2026, about 15:00 WAT, in the current dark design.

| Homepage: one headline, one main button "See a trapped token", wallet input below | Demo wallet: the reveal, "Looks like $X. You'd get about $Y.", labelled Live quote |
|---|---|
| ![Homepage with the headline and the See a trapped token button](docs/screenshot-landing.png) | ![Demo wallet reveal: Looks like $X. You'd get about $Y., labelled Live quote](docs/screenshot-demo.png) |

| CBUCKS door with Why? open: estimate vs live quote, Crowd check, holders | Token check before buying (JUP, $2,000): result card |
|---|---|
| ![CBUCKS evidence panel with Why? open](docs/screenshot-evidence.png) | ![Token check before buying (JUP, $2,000)](docs/screenshot-token-check.png) |

Mobile (390 px), the demo reveal: ![Mobile view of the demo reveal (390 px)](docs/screenshot-mobile.png)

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

## Tests
```bash
npm test   # 196 tests: price-uncertain bucket (shown = recoverable + gap + uncertain), deciding-row order, evidence rows (missing never passes, thin never malicious, one deciding row), deep-and-widely-traded rule, reference-price disputes, one token-check engine, exit health history (trends compare like with like, alerts, backfill, shards, cron schedule), the three measurements, sell simulator, recoverable rule, check before you buy (round trip, lights, reasons, search ranking, inputs, Blink), Action metadata and read-only buttons, OHLCV trend maths, .sol names, exit math, verdict thresholds, quotes, Unknown, crowd math and thresholds, reveal and labels, snapshot fallback, plan switching, cooldowns, cache
```

## Build log (from 1 December, real git history)
<details><summary>Show</summary>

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
| 02:06 | 120dd50 | Final submission polish: CoinGecko spelling and attribution, README accuracy, build log from git history, demo script |
| 02:08 | 6cf4d8d | README: remove duplicated sections introduced by the previous edit |
| 02:21 | bcf1980 | Add real PNG screenshots of the live app |
| 02:22 | 8b6a470 | README: use real PNG screenshots |
| 02:49 | 7ef8434 | Simplest first look: reveal of the biggest real gap, one main button, plain doors with Why?, sample-first demo with labelled fallback |
| 03:14 | a3495f4 | Demo wallet swap: a public wallet whose biggest real gap is about $28.6K (CBUCKS); re-recorded sample, tests and demo script updated |
| 03:19 | cadb1a1 | Fix Connect wallet: provider order, already-connected wallets, honest errors, mobile deep links into Phantom/Solflare; read-only, with unit tests |
| 03:30 | 182f695 | Restyle for clarity: dark wall, exit-sign green / amber / red with text labels, one font, big headline, one main button with the wallet input under it, token check behind a quiet toggle, simpler door cards. CSS and markup only |
| 14:40 | 00f0403 | README: add demo video link |
| 15:30 | 866f1f3 | Solana Action + Blink (read-only), .sol names, CoinGecko OHLCV trend in Why?, plain-language Why?, reveal help; 78 tests |

</details>

## Credits
Built by Demir ([demir-sama](https://github.com/demir-sama)). MIT licence. Not financial advice.

Data by CoinGecko API. On-chain data provided by GeckoTerminal. Sell quotes by Jupiter.
