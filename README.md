# Solana Narrative Rotation

**Which Solana narratives is money rotating into, and out of?**

A live rotation map of Solana token narratives (memes, AI agents, DeFi, DePIN, liquid staking, launchpads, Pump.fun and more), each measured against SOL over 7 and 30 days, with Solana DEX liquidity and volume for every narrative. Built for the Long Tail hackathon, Analytics, Data & Media track. Data by CoinGecko API.

- Live app: https://solana-narrative-rotation.onrender.com (free hosting: the first visit after a quiet spell takes about a minute to wake up)
- JSON API: `/api/rotation` (CORS open) · embeddable chart: `/chart.svg`
- Built from Dec 6, 2026 for this hackathon (new project, new repo).

![Home: findings and rotation map](docs/screenshot-home.jpg)

## What it shows
- **This week**: plain-English findings written from the data, such as which narratives are rotating in or out, where Solana DEX trading is concentrated, and where onchain liquidity is thin.
- **Rotation map**: x = 30-day return vs SOL, y = 7-day return vs SOL (square-root scale), bubble size = market cap.
  - **Improving**: lagged SOL over 30 days, beat it this week (money may be rotating in)
  - **Leading**: beat SOL on both windows
  - **Weakening**: beat SOL over 30 days, behind this week (money may be rotating out)
  - **Lagging**: behind on both
- **Table**: per narrative, phase, 7d and 30d return vs SOL, 24h return, breadth (share of tokens up this week), token count, market cap, Solana DEX liquidity, 24h Solana DEX volume, top-token share and top movers.

![Table](docs/screenshot-table.jpg)

## How CoinGecko API is used
CoinGecko data drives every number on the page:
1. `/coins/categories/list`: the narratives (CoinGecko categories, a curated list plus any category whose id names Solana).
2. `/coins/list?include_platform=true`: which coins are Solana-native, and their Solana mint addresses.
3. `/coins/markets?category=...&price_change_percentage=24h,7d,30d`: market cap and 24h / 7d / 30d returns for each narrative's coins, plus SOL itself.
4. `/onchain/networks/solana/tokens/multi/{mints}`: Solana onchain data (DEX pool liquidity and 24h DEX volume) for each narrative's top 10 tokens.

About 40 calls build one snapshot, refreshed hourly and cached. The key stays on the server and never reaches the page. Every screen, the chart and the JSON carry "Data by CoinGecko API".

## How Solana is used
- **Solana-native universe**: a token counts only if Solana is its only or first listed platform. Ethereum tokens that merely have a bridged copy on Solana (LINK, AAVE, STRK and about 1,800 others) are left out, so each narrative reflects the Solana ecosystem itself.
- **Solana onchain data**: for every narrative, the app reads its top tokens by Solana mint address from CoinGecko's onchain API (Solana network) and reports total Solana DEX pool liquidity and 24h Solana DEX volume, the share of tracked Solana DEX volume, and a liquidity-to-market-cap ratio that flags narratives whose prices rest on thin onchain liquidity.
- **SOL as the benchmark**: every return is measured against SOL, so the map shows rotation inside the Solana economy rather than the market's overall direction.

## Method
1. Narratives are CoinGecko categories. Whole-ecosystem lists are skipped.
2. Only Solana-native tokens count (see above). SOL itself, stablecoins, wrapped and bridged tokens, and stable-like tokens (moved under 1% in 7 days and under 3% in 30 days) are excluded.
3. For each narrative, the top 250 coins by market cap are read.
4. Basket return = sum(cap now) / sum(cap now / (1 + r)) - 1: weighted by market cap at the **start** of the window (constant-supply assumption).
5. Return vs SOL = (1 + basket) / (1 + SOL) - 1.
6. A narrative is low confidence if it has fewer than 5 tokens, under $5M market cap, or one token above 70% of the basket. Low-confidence narratives are faded on the chart, listed last, and never headline the findings.

## Setup
Requires Node 20+. No dependencies.
```
git clone https://github.com/kake4ever/solana-narrative-rotation
cd solana-narrative-rotation
cp .env.example .env      # add your CoinGecko API key
npm test                  # 11 unit tests
set -a; . ./.env; set +a; npm start   # http://localhost:4030
```
Without a key it falls back to the public CoinGecko API with a slow refresh. The onchain data needs a key.

## Files
- `src/loader.js`: pulls one snapshot from CoinGecko (markets and Solana onchain data)
- `src/engine.js`: basket maths, phases, onchain aggregation, findings
- `src/render.js`: HTML page and SVG chart (no client-side JavaScript)
- `src/server.js`: HTTP server, hourly refresh
- `docs/`: screenshots, demo script, submission notes

## License
MIT. Not financial advice. The site never asks for a wallet.
