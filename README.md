# Solana Narrative Rotation

**Which Solana narratives is money rotating into, and out of?**

A live relative-rotation view of Solana token narratives (AI agents, memes, DeFi, DePIN, RWA, liquid staking and more), each measured against SOL over 7 and 30 days. Built for the Long Tail hackathon (Analytics, Data & Media track). Data by CoinGecko API.

![Solana Narrative Rotation](docs/screenshot-home.jpg)

Live: https://solana-narrative-rotation.onrender.com

## What it shows
- **Rotation chart**: x = 30-day return vs SOL, y = 7-day return vs SOL. Bubble size = market cap.
  - **Improving**: lagged SOL over 30 days, beat it this week (money may be rotating in)
  - **Leading**: beat SOL on both windows
  - **Weakening**: beat SOL over 30 days, behind this week (money may be rotating out)
  - **Lagging**: behind on both
- **Table**: per narrative 7d and 30d return vs SOL, 24h return, breadth (share of tokens up this week), token count, market cap, top-token share, top movers.
- **This week**: plain-English findings generated from the table.
- **JSON API**: `/api/rotation` (CORS open) and an embeddable `/chart.svg`.

## Method
1. Narratives are CoinGecko categories (curated list plus any category whose id names Solana). Whole-ecosystem lists are skipped.
2. A token counts only if Solana is its only or first listed platform in `/coins/list?include_platform=true` (so Ethereum tokens with a bridged copy on Solana, like LINK or AAVE, are left out). SOL itself, stablecoins, wrapped and bridged tokens, and stable-like tokens (moved under 1% in 7 days and under 3% in 30 days) are excluded.
3. For each narrative, the top 250 coins by market cap come from `/coins/markets?category=...&price_change_percentage=24h,7d,30d`.
4. Basket return = sum(cap now) / sum(cap now / (1 + r)) - 1, i.e. weighted by market cap at the **start** of the window (constant-supply assumption).
5. Return vs SOL = (1 + basket) / (1 + SOL) - 1.
6. A narrative is marked low confidence if it has fewer than 5 tokens, under $5M market cap, or one token above 70% of the basket.

## CoinGecko endpoints used
`/coins/categories/list`, `/coins/list?include_platform=true`, `/coins/markets` (by category and by id). One snapshot takes about 30 calls and is cached (default hourly with a key).

## Run
```
npm test
COINGECKO_API_KEY=... COINGECKO_PLAN=pro npm start   # or demo; without a key it uses the public API slowly
```
Env: `COINGECKO_API_KEY`, `COINGECKO_PLAN` (pro | demo | public), `REFRESH_MINUTES`, `CALL_GAP_MS`, `MIN_MEMBERS`, `PORT`.
The key stays on the server; pages never contain it. No wallet connection, no transactions.

## License
MIT. Not financial advice.
