# Build log

Taken from `git log` on `main`. The project was started for the Long Tail hackathon; the first commit (`f1d87e2`, "Initial commit") is 13 Dec 2026 00:06 WAT. No code predates 1 December 2026.

| Date (WAT) | Commit | What changed |
|---|---|---|
| 13 Dec 00:06 | f1d87e2 | Initial commit |
| 13 Dec | cc51ba2, 5484986 | Exit-check core, CoinGecko onchain data, live Jupiter quotes, Crowd check, Unknown verdict, share card |
| 13 Dec | 7ef8434, a3495f4 | Simplest first look (biggest-gap reveal), demo wallet with a real public gap, restyle |
| 13 Dec | 866f1f3, 21a4429 | Solana Action + Blink (read-only), .sol names, OHLCV trend, come-back strip, Was this useful? |
| 13 Dec | eb9f12b | Check before you buy: home leads with token + amount, round trip, green/amber/red light, share pages, Blink buy button |
| 13 Dec | 639e0bd | Judge fixes: biggest easy buy from live sell quotes, on-chain freeze/mint for SPL Token + Token-2022, honest no-key setup |
| 13 Dec | b73514c, a9dd174 | Price on screen vs real exit, data freshness, one safe-sell amount from live quotes (pool estimate only as labelled fallback) |
| 14 Dec 00:15 | 751bbed | Post-judge: disputed price is not shown as the price on screen; wallet summary says Price quote. 194 tests |
| 14 Dec 10:12 | e9a38a4 | Disputed-price checks hide the sell simulator, safe sell, value and shortfall. 196 tests |
| 14 Dec 10:18 | 5d4ddf1 | Also hide sell size, pool estimate and every shortfall % from Why?, proof evidence and top summary |
| 14 Dec 10:35 | c3c7c8c | README matches the live app (196 tests, disputed-price checks) |
| 14 Dec | e028006 | README cleanup: drop earlier-version sections, move architecture and methodology to docs/ |
| 14 Dec | 3b19d35 | Final polish: wording only ("Jammed · hard to sell", "less than screen price"); build log moved to docs/ |

See also the [README](../README.md), [Architecture](architecture.md) and [Methodology](methodology.md).
