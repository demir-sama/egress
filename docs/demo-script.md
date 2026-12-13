# Egress demo script (about 2 min 40 s)

Record from the live app: https://egress-exit.vercel.app/?demo=1
Numbers below were read from the live site on 13 Dec 2026 while it ran on the Analyst plan. Live data moves, so read whatever is on screen when you record.

| Time | Screen | Voice-over |
|---|---|---|
| 0:00–0:15 | Landing page, the three door states | "Your wallet tells you what a token is worth. It never tells you whether you can sell it. That gap is where people get stuck. Egress closes it." |
| 0:15–0:30 | The three doors: Open, Narrow, Jammed | "Every token in your wallet becomes a door. Open: sell all of it under 2% price impact. Narrow: leave in pieces, or read the warning. Jammed: you're stuck." |
| 0:30–0:55 | Click **Try the demo wallet**. Summary appears | "A real Solana wallet, live from the CoinGecko API. About $31,200 on paper, and about the same if you sold today. Every door is counted: open, narrow, jammed." |
| 0:55–1:20 | Open the **SOL** or **USDC** door. Point at **Estimate vs live quote** | "For the biggest holdings, Egress doesn't guess. It asks Jupiter, read-only, what selling the whole balance would return right now. That's the live quote, next to the pool estimate. Here the live quote costs under 0.1%." |
| 1:20–1:45 | Open the second **USDT** card (about $3) | "This says USDT, but it isn't the real token: an impostor ticker. Jupiter can't find a route to sell it. Next step: don't count on selling this. Jammed." |
| 1:45–2:10 | Open **GRINCH**. Point at **Next step** and **Sellable at ≤2% impact** | "GRINCH can be sold, but the top 10 wallets hold most of the supply, so it's Narrow. The next step gives a safer sell amount: the most you can sell at under 2% price impact, and to leave in pieces if that's less than everything." |
| 2:10–2:25 | Same panel, **Crowd check** dance floor | "Crowd check counts the wallets behind the volume, one dot per wallet. GRINCH: 43 trades from 37 wallets. Every dot links to Solscan." |
| 2:25–2:40 | **Check a token before you buy**: paste JUP, $2,000, **Check exit** | "Thinking of buying? Paste a token and an amount, and see if you could get back out, before you buy. Data by CoinGecko API. Read-only, Egress never asks you to sign." |

Notes
- Egress never builds or signs a transaction; wallet connect only reads the public address.
- The share card (Share card button) never shows the wallet address.
- Until 22 Dec 2026 the live site runs on the CoinGecko Analyst plan; from 23 Dec it switches to the free Demo plan, where unpriced junk tokens such as the impostor USDT doors are not listed (see README).
