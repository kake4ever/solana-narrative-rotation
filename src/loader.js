// Pulls everything needed for one rotation snapshot from Coingecko.
import { pickNarratives, EXCLUDE_COIN_CATEGORIES } from "./narratives.js";
import { buildRotation, attachOnchain, onchainInsights } from "./engine.js";

// "native": Solana is the coin's only or first listed platform. "bridged": Solana is one of
// several platforms but not the first (e.g. Ethereum tokens with a Wormhole copy on Solana).
export function solanaKind(platforms) {
  if (!platforms || typeof platforms.solana !== "string" || !platforms.solana) return "none";
  const keys = Object.keys(platforms).filter((k) => k && platforms[k]);
  return keys[0] === "solana" ? "native" : "bridged";
}

export async function loadSnapshot(cg, { minMembers = 3, log = () => {} } = {}) {
  const started = Date.now();
  const [categoriesList, coins] = [await cg.categoriesList(), await cg.coinsListWithPlatforms()];
  const solanaIds = new Set(["solana"]);
  const bridgedIds = new Set();
  const mintById = {};
  for (const c of coins ?? []) {
    const kind = solanaKind(c?.platforms);
    if (kind === "native") {
      solanaIds.add(c.id);
      mintById[c.id] = c.platforms.solana;
    }
    else if (kind === "bridged") bridgedIds.add(c.id);
  }
  log(`Solana-native coins: ${solanaIds.size}, bridged copies skipped: ${bridgedIds.size}`);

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

  // Solana onchain data for each narrative's top tokens.
  const mints = [...new Set(rotation.rows.flatMap((r) => r.topIds.map((id) => mintById[id]).filter(Boolean)))];
  const onchainByMint = {};
  for (let i = 0; i < mints.length; i += 30) {
    try {
      const body = await cg.solanaTokensMulti(mints.slice(i, i + 30));
      for (const t of body?.data ?? []) if (t?.attributes?.address) onchainByMint[t.attributes.address] = t.attributes;
    } catch (e) {
      log(`onchain batch failed: ${e.message}`);
    }
  }
  attachOnchain(rotation.rows, mintById, onchainByMint);
  rotation.insights.push(...onchainInsights(rotation.rows));
  log(`onchain tokens priced: ${Object.keys(onchainByMint).length} of ${mints.length}`);
  return {
    ...rotation,
    asOf: new Date().toISOString(),
    narrativesChecked: narratives.length,
    solanaTokensKnown: solanaIds.size,
    bridgedSkipped: bridgedIds.size,
    coingeckoCalls: cg.calls,
    buildSeconds: Math.round((Date.now() - started) / 1000),
  };
}
