// Narratives we track, as Coingecko category ids. Ids missing from Coingecko's live
// category list are skipped, and any category whose id names Solana is added.
export const CURATED = [
  "ai-agents",
  "artificial-intelligence",
  "meme-token",
  "dog-themed-coins",
  "cat-themed-coins",
  "political-meme",
  "pump-fun",
  "decentralized-finance-defi",
  "decentralized-exchange",
  "lending-borrowing",
  "perpetuals",
  "liquid-staking-tokens",
  "yield-aggregator",
  "real-world-assets-rwa",
  "depin",
  "gaming",
  "nft",
  "oracle",
  "infrastructure",
  "social-money",
  "prediction-markets",
  "desci",
  "music",
  "sports",
  "launchpad",
  "privacy-coins",
  "zero-knowledge-zk",
];

// Categories that are not narratives: whole-ecosystem lists, stablecoins, wrapped and bridged copies.
export const NOT_A_NARRATIVE = new Set([
  "solana-ecosystem",
  "stablecoins",
  "usd-stablecoin",
  "wrapped-tokens",
  "bridged-tokens",
  "tokenized-gold",
]);

export const EXCLUDE_COIN_CATEGORIES = ["stablecoins", "wrapped-tokens", "bridged-tokens"];

export function pickNarratives(categoriesList, curated = CURATED) {
  const byId = new Map((categoriesList ?? []).map((c) => [c.category_id, c.name]));
  const out = [];
  for (const id of curated) if (byId.has(id)) out.push({ id, name: byId.get(id) });
  for (const [id, name] of byId) {
    if (/solana/i.test(id) && !NOT_A_NARRATIVE.has(id) && !out.some((o) => o.id === id)) out.push({ id, name });
  }
  return out;
}
