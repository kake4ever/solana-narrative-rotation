// Pure maths: turns Coingecko market rows into a rotation table for Solana narratives.
// A narrative's return is the return of its basket of Solana tokens, weighted by market cap
// at the START of the window: sum(cap_now) / sum(cap_now / (1 + r)) - 1.

const HORIZONS = { d1: "price_change_percentage_24h_in_currency", d7: "price_change_percentage_7d_in_currency", d30: "price_change_percentage_30d_in_currency" };

const num = (v) => (v === null || v === undefined || !Number.isFinite(Number(v)) ? null : Number(v));

export function basketReturn(rows, field) {
  let now = 0;
  let start = 0;
  for (const r of rows) {
    const cap = num(r.market_cap);
    const pct = num(r[field]);
    if (!cap || cap <= 0 || pct === null || pct <= -100) continue;
    now += cap;
    start += cap / (1 + pct / 100);
  }
  return start > 0 ? now / start - 1 : null;
}

export const relative = (r, sol) => (r === null || sol === null ? null : (1 + r) / (1 + sol) - 1);

export function quadrant(x, y) {
  if (x === null || y === null) return "n/a";
  if (x >= 0 && y >= 0) return "Leading";
  if (x >= 0 && y < 0) return "Weakening";
  if (x < 0 && y >= 0) return "Improving";
  return "Lagging";
}

// solanaIds: Set of coin ids that have a Solana token address (or are SOL itself).
// excludeIds: Set of stablecoins / wrapped / bridged ids to leave out.
// Stablecoin-like tokens (including yield-bearing dollars) barely move; they are not narrative bets.
export function stableLike(r) {
  const d7 = num(r[HORIZONS.d7]);
  const d30 = num(r[HORIZONS.d30]);
  return d7 !== null && d30 !== null && Math.abs(d7) < 1 && Math.abs(d30) < 3;
}

export function narrativeRow(narrative, marketRows, { solanaIds, excludeIds, sol, minMembers = 3 }) {
  const members = (marketRows ?? []).filter(
    (r) => solanaIds.has(r.id) && !excludeIds.has(r.id) && r.id !== "solana" && num(r.market_cap) > 0 && !stableLike(r),
  );
  if (members.length < minMembers) return null;
  const solRet = {
    d1: num(sol?.[HORIZONS.d1]) === null ? null : num(sol[HORIZONS.d1]) / 100,
    d7: num(sol?.[HORIZONS.d7]) === null ? null : num(sol[HORIZONS.d7]) / 100,
    d30: num(sol?.[HORIZONS.d30]) === null ? null : num(sol[HORIZONS.d30]) / 100,
  };
  const ret = {
    d1: basketReturn(members, HORIZONS.d1),
    d7: basketReturn(members, HORIZONS.d7),
    d30: basketReturn(members, HORIZONS.d30),
  };
  const vsSol = { d1: relative(ret.d1, solRet.d1), d7: relative(ret.d7, solRet.d7), d30: relative(ret.d30, solRet.d30) };
  const cap = members.reduce((s, r) => s + num(r.market_cap), 0);
  const volume = members.reduce((s, r) => s + (num(r.total_volume) ?? 0), 0);
  const withD7 = members.filter((r) => num(r[HORIZONS.d7]) !== null);
  const breadth7 = withD7.length ? withD7.filter((r) => num(r[HORIZONS.d7]) > 0).length / withD7.length : null;
  const sorted = [...members].sort((a, b) => num(b.market_cap) - num(a.market_cap));
  const topShare = cap > 0 ? num(sorted[0].market_cap) / cap : null;
  const movers = [...withD7]
    .sort((a, b) => num(b[HORIZONS.d7]) - num(a[HORIZONS.d7]))
    .slice(0, 3)
    .map((r) => ({ id: r.id, symbol: String(r.symbol ?? "").toUpperCase(), d7: num(r[HORIZONS.d7]) / 100 }));
  return {
    id: narrative.id,
    name: narrative.name,
    topIds: sorted.slice(0, 10).map((r) => r.id),
    members: members.length,
    marketCap: cap,
    volume24h: volume,
    ret,
    vsSol,
    breadth7,
    topCoin: { id: sorted[0].id, symbol: String(sorted[0].symbol ?? "").toUpperCase(), share: topShare },
    movers,
    quadrant: quadrant(vsSol.d30, vsSol.d7),
    lowConfidence: members.length < 5 || cap < 5e6 || (topShare ?? 0) > 0.7,
  };
}

export function buildRotation({ narratives, marketsByCategory, solanaIds, excludeIds, sol, minMembers }) {
  const rows = [];
  for (const n of narratives) {
    const row = narrativeRow(n, marketsByCategory[n.id], { solanaIds, excludeIds, sol, minMembers });
    if (row) rows.push(row);
  }
  rows.sort((a, b) => a.lowConfidence - b.lowConfidence || (b.vsSol.d7 ?? -Infinity) - (a.vsSol.d7 ?? -Infinity));
  return {
    sol: {
      price: num(sol?.current_price),
      d1: num(sol?.[HORIZONS.d1]) === null ? null : num(sol[HORIZONS.d1]) / 100,
      d7: num(sol?.[HORIZONS.d7]) === null ? null : num(sol[HORIZONS.d7]) / 100,
      d30: num(sol?.[HORIZONS.d30]) === null ? null : num(sol[HORIZONS.d30]) / 100,
    },
    rows,
    insights: insights(rows),
  };
}

const pct = (x) => (x === null ? "n/a" : `${x >= 0 ? "+" : ""}${(x * 100).toFixed(1)}%`);

// Adds Solana onchain DEX data to each narrative: liquidity and 24h DEX volume of its
// top tokens (by market cap), from Coingecko onchain token data keyed by mint.
export function attachOnchain(rows, mintById, onchainByMint) {
  let totalVol = 0;
  for (const r of rows) {
    let liq = 0, vol = 0, covered = 0, cap = 0;
    for (const id of r.topIds ?? []) {
      const t = onchainByMint[mintById[id]];
      if (!t) continue;
      covered++;
      liq += num(t.total_reserve_in_usd) ?? 0;
      vol += num(t.volume_usd?.h24) ?? 0;
    }
    r.onchain = covered ? { tokensCovered: covered, liquidityUsd: liq, dexVolume24hUsd: vol } : null;
    if (r.onchain) {
      r.onchain.liquidityToCap = r.marketCap > 0 ? liq / r.marketCap : null;
      totalVol += vol;
    }
  }
  for (const r of rows) if (r.onchain) r.onchain.dexVolumeShare = totalVol > 0 ? r.onchain.dexVolume24hUsd / totalVol : null;
  return rows;
}

export function onchainInsights(rows) {
  const out = [];
  const withVol = rows.filter((r) => r.onchain && !r.lowConfidence).sort((a, b) => b.onchain.dexVolume24hUsd - a.onchain.dexVolume24hUsd);
  if (withVol[0])
    out.push(`Most traded on Solana DEXes in the last 24h: ${withVol.slice(0, 2).map((r) => `${r.name} (${Math.round(r.onchain.dexVolumeShare * 100)}% of tracked DEX volume)`).join(", ")}.`);
  const thin = rows.filter((r) => r.onchain && !r.lowConfidence && r.onchain.liquidityToCap !== null && r.onchain.liquidityToCap < 0.01 && r.marketCap > 5e7)
    .sort((a, b) => a.onchain.liquidityToCap - b.onchain.liquidityToCap)[0];
  if (thin)
    out.push(`Thin onchain liquidity: ${thin.name} has only ${(thin.onchain.liquidityToCap * 100).toFixed(2)}% of its market cap in Solana DEX pools.`);
  return out;
}

// Plain-English findings drawn only from the table, strongest signals first.
export function insights(rows) {
  const solid = rows.filter((r) => !r.lowConfidence);
  const out = [];
  const improving = solid.filter((r) => r.quadrant === "Improving").sort((a, b) => b.vsSol.d7 - a.vsSol.d7);
  const weakening = solid.filter((r) => r.quadrant === "Weakening").sort((a, b) => a.vsSol.d7 - b.vsSol.d7);
  const leading = solid.filter((r) => r.quadrant === "Leading").sort((a, b) => b.vsSol.d7 - a.vsSol.d7);
  if (improving[0])
    out.push(`Rotating in: ${improving.slice(0, 2).map((r) => `${r.name} (${pct(r.vsSol.d7)} vs SOL this week, after ${pct(r.vsSol.d30)} over 30 days)`).join("; ")}.`);
  if (weakening[0])
    out.push(`Rotating out: ${weakening.slice(0, 2).map((r) => `${r.name} (${pct(r.vsSol.d7)} vs SOL this week, after ${pct(r.vsSol.d30)} over 30 days)`).join("; ")}.`);
  if (leading[0]) out.push(`Still leading on both windows: ${leading.slice(0, 3).map((r) => r.name).join(", ")}.`);
  const broad = solid.filter((r) => r.breadth7 !== null).sort((a, b) => b.breadth7 - a.breadth7)[0];
  if (broad && broad.breadth7 >= 0.5)
    out.push(`Broadest rally: ${broad.name}, with ${Math.round(broad.breadth7 * 100)}% of its ${broad.members} Solana tokens up this week.`);
  else if (broad)
    out.push(`Narrow week: in no narrative were most tokens up; the best was ${broad.name} at ${Math.round(broad.breadth7 * 100)}%.`);
  const concentrated = rows.filter((r) => (r.topCoin.share ?? 0) > 0.6 && Math.abs(r.vsSol.d7 ?? 0) > 0.05)[0];
  if (concentrated)
    out.push(`Caution: ${concentrated.name}'s move is mostly one token (${concentrated.topCoin.symbol} is ${Math.round(concentrated.topCoin.share * 100)}% of its market cap).`);
  return out;
}
