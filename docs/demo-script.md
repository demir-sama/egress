# Egress demo script (v2 video, 2:28)

This is the script of the posted demo video: **https://youtu.be/WOcXNv92Wbc** (2:28, under the 3-minute limit).

Built in Remotion with an ElevenLabs voice-over (voice: Eric), music, sound effects and captions. It is written so someone new to crypto can follow it: every term (token, wallet, price on paper, buyers, price drop) is explained before the app is shown.

Live app: https://egress-exit.vercel.app (the demo wallet opens at https://egress-exit.vercel.app/?demo=1).

## Numbers
The numbers were read off the live site during the screen recording on 13 Dec 2026 at 13:50 WAT, with the **Live quote** label showing:
- CBUCKS: "Looks like $70,267. You'd get about $39,531." Selling all of it costs about 43.7%. Next step: sell at most $966.93 at a time.
- Whole wallet: $84,685 on paper, about $53,702 if you sell today. 3 easy to sell, 2 sell in pieces, 3 can't sell.
- Spoken as rounded figures: "about seventy thousand", "about thirty-nine and a half thousand", "almost forty-four percent", "less than a thousand dollars at a time", "about eighty-five thousand", "about fifty-four thousand".
- The explainer scenes use shapes only, no data numbers, so nothing is invented.
- Live prices move, so the app shows different figures later in the day. Every figure on screen carries its source and time.

## Script and storyboard
| Time (approx.) | Picture | Voice-over |
|---|---|---|
| 0:00 | Hook (motion): count-up to $70,267, then a door narrows and the number drops to $39,531 in red. Source line: real public Solana wallet, CBUCKS, Jupiter live quote, 13 Dec 13:50 GMT+1 | "This token looks like it's worth about seventy thousand dollars. Sell it today, and you'd get about thirty-nine and a half thousand. Here's why." |
| 0:09 | Brand sting: EGRESS exit sign, "Can you actually sell it?" | (no voice) |
| 0:10 | Explainer: a token is a digital coin; a wallet is the app that holds them; coins slide into a wallet. Public to see, only the owner can move it | "First, the basics. A token is a digital coin you can buy and sell. A wallet is the app that holds your tokens. On Solana, anyone can see what a wallet holds, but only its owner can move it." |
| 0:22 | Explainer: price on paper = how many you hold × the last price paid; note: assumes you could sell it all at that price | "Your wallet shows a dollar value for each token. That's the price on paper: how many you hold, times the last price someone paid. It assumes you could sell all of it at that price." |
| 0:34 | Explainer: two exits. A wide green door with a big crowd of buyers, and a narrow red door with four buyers | "But every sale needs buyers. Think of it like leaving a building. A popular token has a wide exit and a big crowd of buyers, so even a large sale gets through. A small token has a narrow exit, and only a few buyers." |
| 0:49 | Explainer: buyers' offers as bars, best first; the sale eats them left to right and each next piece pays less; "Your own sale pushes the price down" | "Sell a lot at once, and you use up the best offers first. Each next piece sells for less. Your own sale pushes the price down." |
| 0:57 | Live site: homepage, highlight on **See a trapped token**, click | "Egress answers one question: how much would I really get? Paste a wallet, or press the green button, See a trapped token. It opens a real public wallet." |
| 1:07 | Live site: the reveal, zoomed; highlight on $70,267, then $39,531, then the Live quote label | "It finds the token with the biggest gap. C-Bucks looks like about seventy thousand dollars. A live quote from Jupiter, the swap service most Solana wallets use, says you'd get about thirty-nine and a half thousand. The label shows the source and the time." |
| 1:23 | Live site: the 43.7% cost line and the next step, $966.93 | "Selling it all at once would cost almost forty-four percent. So the next step is simple: sell less than a thousand dollars at a time." |
| 1:30 | Live site: wallet totals and the 3 / 2 / 3 door counts | "The whole wallet: about eighty-five thousand dollars on paper, about fifty-four thousand if you sold today. Three tokens are easy to sell, two sell in pieces, and three can't sell right now." |
| 1:42 | Live site: door cards; highlight CBUCKS (red), GEOD (amber), TROLL (green) | "Each token is a door. Green is open: easy to sell. Amber is narrow: sell in pieces, or read the warning first. Red is jammed: no good way out. Every door gives one plain reason and one next step." |
| 1:53 | Live site: **Why?** on CBUCKS; estimate vs live quote, holders, Crowd check | "Want proof? Press Why. You get the pool estimate next to the live quote, who holds the supply, and a Crowd check, with one dot for each wallet behind recent trades. Fewer wallets means fewer people to sell to." |
| 2:06 | Live site: **Check a token instead**, JUP and $2,000, result | "Thinking of buying? Open Check a token instead. Paste a token and an amount, and see if you could get back out, before you buy." |
| 2:12 | Share card (from /api/card?demo=1), then the phone recording with the read-only notes | "Share a card with your door counts. It never shows your wallet address. It works on your phone, and it's read-only: Egress never asks you to sign anything." |
| 2:24 | End card: "Know your exit before you need it", egress-exit.vercel.app, github.com/demir-sama/egress, Built by Demir, data credits | "Egress. Know your exit before you need it. Data by CoinGecko API." |

## Sound and captions
- Music: an ElevenLabs music bed under the whole cut, ducked while the voice plays, faded in and out.
- Sound effects: tick on the count-up, riser and door thud on the drop, neon hum on the sting, soft whooshes on scene changes, crowd shuffle on the wide exit, clicks synced to real clicks, a pop on the reveal, a chime on the end card.
- Captions on every voiced scene, timed from word timestamps.

## Notes
- Egress never builds or signs a transaction; wallet connect only reads the public address.
- The share card never shows the wallet address.
- Data by CoinGecko API. On-chain data provided by GeckoTerminal. Sell quotes by Jupiter (read-only).
