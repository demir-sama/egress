# Egress demo script (about 2 min 30 s)

Record from the live app: https://egress-exit.vercel.app/ (the button opens the demo wallet, a public Solana wallet shown as 9rSG…AwF).
The numbers below were read from the live site on 13 Dec 2026 (about 03:10 WAT) on the Analyst plan. Live data moves, so read whatever is on screen when you record, and say the label that is shown (Live quote, Estimate or Sample).

| Time | Screen | Voice-over |
|---|---|---|
| 0:00–0:15 | Landing page, headline and the one big button | "Your wallet tells you what a token looks worth. It never tells you whether you can sell it. That gap is where people get stuck. Egress closes it." |
| 0:15–0:40 | Click **See a trapped token**. The reveal appears: "Looks like $66,522. You'd get about $37,952." Point at the label | "One click, one real public wallet. The biggest gap in it: this token, CBUCKS, looks like sixty-six and a half thousand dollars. If you sold all of it today you'd get about thirty-eight thousand. The label says Live quote with the time: Jupiter was asked just now. If live data is slow or down, you see a labelled Sample instead, never a blank page." |
| 0:40–1:00 | Scroll to the wallet total and the three counts | "The whole wallet: about eighty-one thousand dollars on paper, and about fifty-two thousand if you sold today. Three doors are easy to sell, two are sell in pieces, three can't be sold, or not all at once. Data by CoinGecko API." |
| 1:00–1:25 | The door cards: verdict, one reason, one next step. Show **CBUCKS** (jammed) and **TROLL** (open) | "Every token is a door with three lines: the verdict, one plain reason, and one next step. CBUCKS: a live Jupiter quote says selling all of it costs about forty-three percent. Next step: sell at most about nine hundred dollars at a time. TROLL: you can sell it all in one go." |
| 1:25–1:55 | Press **Why?** on **CBUCKS**. Point at **Estimate vs live quote** and **Crowd check** | "Want proof? Press Why. For the biggest tokens Egress asks Jupiter, read-only, what selling the whole balance would return, and shows it next to the pool estimate. Crowd check counts the wallets behind the volume, one dot per wallet: three hundred trades from about a hundred and forty-seven wallets." |
| 1:55–2:15 | Below the big button: **Thinking of buying a token?**, paste JUP and $2,000, **Check this token** | "Thinking of buying? Paste a token and an amount, and see if you could get back out, before you buy." |
| 2:15–2:30 | Open **Watchlist and alerts** at the bottom | "Watching wallets and alerts are there when you want them, saved only in your browser. Egress never asks you to sign anything. Data by CoinGecko API." |

Notes
- This demo wallet has no impostor-ticker doors, so the earlier "fake USDT" moment is not in this script. The impostor check is still in the app and covered by unit tests; paste a wallet that holds one to show it.
- Egress never builds or signs a transaction; wallet connect only reads the public address.
- The share card (Share card button) never shows the wallet address.
- Until 22 Dec 2026 the live site runs on the CoinGecko Analyst plan; from 23 Dec it switches to the free Demo plan, which prices only the tokens recorded in the sample (see README). If the reveal shows a different token on screen, read that one: it is always the holding with the biggest real gap in the data you see.
- The sample (data/seed.json) was recorded on 13 Dec 2026 02:09 UTC (03:09 WAT) from the real API for wallet 9rSGNdVZTyHMJNRccbJqQrJedpdhTbaTf2j7dQ8FzAwF; nothing in it is edited by hand. Re-record with `node scripts/record-seed.mjs <wallet>` then `node scripts/record-crowd.mjs`.
