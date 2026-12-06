// Pulls everything needed for one rotation snapshot from Coingecko.
import { pickNarratives, EXCLUDE_COIN_CATEGORIES } from "./narratives.js";
import { buildRotation } from "./engine.js";

export async function loadSnapshot(cg, { minMembers = 3, log = () => {} } = {}) {
  const started = Date.now();
  const [categoriesList, coins] = [await cg.categoriesList(), await cg.coinsListWithPlatforms()];
  const solanaIds = new Set(["solana"]);
  for (const c of coins ?? []) if (c?.platforms && typeof c.platforms.solana === "string" && c.platforms.solana) solanaIds.add(c.id);
  log(`coins on Solana: ${solanaIds.size}`);

  const excludeIds = new Set();
  for (const cat of EXCLUDE_COIN_CATEGORIES) {
    try {
      for (const r of (await cg.categoryMarkets(cat, 1)) ?? []) excludeIds.add(r.id);
    } catch (e) {
      log(`exclude list ${cat} failed: ${e.message}`);
    }
  }

  const narratives = pickNarratives(categoriesList);
  const marketsByCategory = {};
  for (const n of narratives) {
    try {
      marketsByCategory[n.id] = await cg.categoryMarkets(n.id, 1);
    } catch (e) {
      log(`category ${n.id} failed: ${e.message}`);
    }
  }
  const [sol] = (await cg.coinMarkets(["solana"])) ?? [];
  const rotation = buildRotation({ narratives, marketsByCategory, solanaIds, excludeIds, sol, minMembers });
  return {
    ...rotation,
    asOf: new Date().toISOString(),
    narrativesChecked: narratives.length,
    solanaTokensKnown: solanaIds.size,
    coingeckoCalls: cg.calls,
    buildSeconds: Math.round((Date.now() - started) / 1000),
  };
}
