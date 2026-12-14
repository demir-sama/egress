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

When a token's reference price is disputed, the sell simulator, chart, size table, safe-sell amount, pool-size estimate, shortfall percentages and position value are hidden. Only the live round-trip quote and the note “Price data conflicts, so other sizes can't be estimated.” are shown. Missing or conflicting data is never turned into a firm figure or a pass.

**Screens** (desktop and phone, live app)

| Home with one-click examples | CBUCKS check: price on screen vs real exit | Demo wallet Exit Gap |
|---|---|---|
| ![Home, desktop](docs/img/home-desktop.png) | ![CBUCKS check, desktop](docs/img/check-cbucks-desktop.png) | ![Wallet Exit Gap, desktop](docs/img/wallet-exit-gap-desktop.png) |
| ![Home, phone](docs/img/home-phone.png) | | ![Wallet Exit Gap, phone](docs/img/wallet-exit-gap-phone.png) |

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

Optional, for exit history: `DATABASE_URL` (Neon) and `CRON_SECRET`. With no key or if the API fails, the demo wallet falls back to the recorded snapshot. Re-record it with `node scripts/record-seed.mjs <wallet>` then `node scripts/record-crowd.mjs`.

## How it works
1. **Resolve.** A token name, symbol or address goes through CoinGecko's onchain search; a wallet or .sol name is read through CoinGecko's wallet balances (or Solana RPC on the free plan).
2. **Ask the market.** For each token: CoinGecko token info and pools (price, liquidity, authorities, holders, verification), then read-only Jupiter quotes for the sale (and the buy, before you buy).
3. **Measure.** Less than screen price from the quote against CoinGecko's price; estimated pool impact only when no quote exists; Jupiter's own price impact shown beside it for comparison.
4. **Judge.** One pure engine (`lib/egress.js`) turns the numbers into a door (Open, Narrow, Jammed, Unknown) or a light (green, amber, red, grey), and `lib/evidence.js` lists every signal with its threshold, source and result, marking the row that decided.
5. **Add up.** `lib/recoverable.js` applies one rule per holding, so shown = recoverable + Exit Gap + price uncertain to the cent.
6. **Remember.** Watched tokens get a daily snapshot (Vercel Cron to Neon Postgres), and the history page says whether the exit is getting easier or harder.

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
For the 10 largest holdings the server asks Jupiter's keyless quote API (`GET https://api.jup.ag/swap/v1/quote`, input = the token, output = USDC, `restrictIntermediateTokens=true`) what selling the whole balance would return. The door's cost is then the **less than screen price**: CoinGecko price × balance minus the quote's USDC proceeds, in $ and %. Jupiter's own `priceImpactPct` is shown beside it as **Jupiter price impact**, exactly as reported, and is never used for the verdict. Doors without a quote say **Estimate only** and use the **estimated pool impact**. A Jupiter "no route" jams the door. Egress never builds or signs a transaction. Keyless access is limited to about 0.5 requests/second per IP; an optional free-tier `JUPITER_API_KEY` raises that. CoinGecko stays the core data source (holdings, prices, liquidity, locks, pools, trades).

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

## Limits
- **Estimates, not guarantees.** A quote is a price for that moment; the sale itself can pay differently. Egress never trades.
- **Disputed prices stay disputed.** When CoinGecko's token price and the pools disagree, Egress sets the value aside as price uncertain instead of picking a number. On those checks only the live round-trip quote and the note “Price data conflicts, so other sizes can't be estimated.” are shown.
- **Missing authority data** shows Missing and makes Safety checks read Incomplete. Egress reads the mint account on Solana directly when CoinGecko has no value. If that read fails, the field stays Missing and Safety checks stay Incomplete. CoinGecko returns "unknown" for the honeypot flag on every Solana token we checked, so that flag also shows Missing and isn't counted.
- **Holders are shares only.** CoinGecko doesn't return top-holder addresses, so they can't be linked to Solscan; pool, token and crowd wallets are linked.
- **History is young.** Daily snapshots started on 13 Dec 2026; older days are OHLCV backfill, labelled as trading activity.
- **Coverage.** Quotes for the 10 largest holdings, safety checks for the 12 largest (8 on the free plan), holdings under $1 skipped, at most 100 per wallet.
- **Keyless Jupiter.** Rate-limited; on a 429 Egress falls back to the labelled estimate.

## Not included (and why)
- **Email alerts**: free senders need a verified sender domain to email arbitrary users, and Egress has no domain yet. Browser notifications are used instead.
- **Background push** while the app is closed: needs a push subscription store and a scheduler; Vercel Hobby cron runs once a day. Planned once there is a domain and a database.

## Deeper docs
- **[Architecture](docs/architecture.md)** — layer diagram, file responsibilities, caching, rate limits and why the engine is pure functions.
- **[Methodology](docs/methodology.md)** — the three measurements, Exit Gap math, sell simulator, evidence rules and exit-health history.
- **[Build log](docs/build-log.md)** — real git history from the first commit.

## Credits
Built by Demir ([demir-sama](https://github.com/demir-sama)). MIT licence. Not financial advice.

Data by CoinGecko API. On-chain data provided by GeckoTerminal. Sell quotes by Jupiter.
