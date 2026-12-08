# Long Tail hackathon submission (Analytics, Data & Media track)

**Project:** Solana Narrative Rotation
**One-liner:** Which Solana narratives is money rotating into, and out of? A live rotation map of Solana narratives versus SOL, built on CoinGecko data.

**Live app:** https://solana-narrative-rotation.onrender.com
**Repo:** https://github.com/kake4ever/solana-narrative-rotation
**Demo video:** https://youtu.be/iq_0Mg0EtnA
**JSON API:** /api/rotation (CORS open) · embeddable chart: /chart.svg

## What it does
Every hour it rebuilds 20+ Solana narratives (memes, AI agents, DeFi, DePIN, LSTs, RWA, launchpads, Pump.fun ecosystem and more) from CoinGecko categories, keeps only Solana-native tokens, and measures each basket against SOL over 7 and 30 days. Each narrative lands in a phase:
- Improving (lagged SOL for a month, beating it this week: money rotating in)
- Leading, Weakening (rotating out), Lagging

It then writes plain-English findings ("Rotating in: Meme +6.6% vs SOL this week after -3.4% over 30 days") and flags weak signals (few tokens, tiny market cap, or one token above 70% of the basket).

## Why it is accurate
- Basket returns are weighted by each token's market cap at the start of the window, not today's.
- Only Solana-native tokens count: Ethereum tokens with a bridged copy on Solana (LINK, AAVE, STRK...) are excluded. In the first live run this removed 1,778 bridged coins.
- Stablecoins, wrapped and bridged tokens, and stable-like yield dollars are excluded.
- Low-confidence narratives are shown faded and never drive the headline findings.

## How CoinGecko is used (core)
`/coins/categories/list`, `/coins/list?include_platform=true`, `/coins/markets` by category with 24h/7d/30d change, and `/onchain/networks/solana/tokens/multi` for DEX liquidity and volume. About 40 calls per snapshot. The key stays on the server. Every screen says "Data by CoinGecko API".

## How Solana is used
Narratives contain only tokens whose native chain is Solana, keyed by mint address. For each narrative's top tokens the app reads Solana onchain DEX data by mint: total DEX liquidity, 24h DEX volume, liquidity as a share of market cap and the share of trading on Solana DEXes. It flags narratives with thin onchain liquidity (under 1% of market cap) and names the most traded narrative on Solana DEXes. All returns are measured against SOL.

## Why people would share it
One chart answers the question traders argue about on X every week. The findings are tweet-sized, and the chart can be embedded anywhere.

## Built
New code from Dec 6, 2026. Node 20+, no dependencies, 11 unit tests (basket maths, Solana-native filter, stable filter, end-to-end with a fake CoinGecko).
