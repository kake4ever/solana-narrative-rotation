import test from "node:test";
import assert from "node:assert/strict";
import { basketReturn, relative, quadrant, narrativeRow, buildRotation, stableLike, attachOnchain } from "../src/engine.js";
import { pickNarratives } from "../src/narratives.js";
import { loadSnapshot, solanaKind } from "../src/loader.js";
import { createCoingecko } from "../src/coingecko.js";
import { chartSvg, pageHtml } from "../src/render.js";

const row = (id, cap, d1, d7, d30, extra = {}) => ({
  id, symbol: id.slice(0, 4), market_cap: cap, total_volume: cap / 10, current_price: 1,
  price_change_percentage_24h_in_currency: d1, price_change_percentage_7d_in_currency: d7, price_change_percentage_30d_in_currency: d30, ...extra,
});

test("basket return weights by starting market cap", () => {
  // A: 100 now after +100% (was 50). B: 100 now after 0% (was 100). Basket 200/150 - 1 = 33.3%
  const r = basketReturn([row("a", 100, 0, 100, 0), row("b", 100, 0, 0, 0)], "price_change_percentage_7d_in_currency");
  assert.ok(Math.abs(r - 1 / 3) < 1e-9);
});

test("basket ignores missing and impossible changes", () => {
  assert.equal(basketReturn([row("a", 100, null, null, null)], "price_change_percentage_7d_in_currency"), null);
  assert.equal(basketReturn([row("a", 0, 1, 1, 1)], "price_change_percentage_7d_in_currency"), null);
});

test("relative return vs SOL", () => {
  assert.ok(Math.abs(relative(0.1, 0.1)) < 1e-12);
  assert.ok(Math.abs(relative(0.21, 0.1) - 0.1) < 1e-12);
  assert.equal(relative(null, 0.1), null);
});

test("quadrants", () => {
  assert.equal(quadrant(0.1, 0.1), "Leading");
  assert.equal(quadrant(0.1, -0.1), "Weakening");
  assert.equal(quadrant(-0.1, 0.1), "Improving");
  assert.equal(quadrant(-0.1, -0.1), "Lagging");
});

const sol = row("solana", 1e11, 1, 10, 20);

test("row keeps only Solana tokens, drops stables and SOL", () => {
  const solanaIds = new Set(["solana", "a", "b", "c", "usdc"]);
  const r = narrativeRow({ id: "x", name: "X" }, [sol, row("a", 50e6, 1, 30, 0), row("b", 30e6, 1, 20, 0), row("c", 20e6, 1, -5, 0), row("usdc", 1e9, 0, 0, 0), row("eth", 1e9, 0, 50, 50)], {
    solanaIds, excludeIds: new Set(["usdc"]), sol, minMembers: 3,
  });
  assert.equal(r.members, 3);
  assert.equal(r.marketCap, 100e6);
  assert.ok(r.vsSol.d7 > 0);
  assert.ok(r.vsSol.d30 < 0);
  assert.equal(r.quadrant, "Improving");
  assert.equal(r.breadth7, 2 / 3);
  assert.equal(r.movers[0].id, "a");
  assert.equal(r.lowConfidence, true); // fewer than 5 tokens
});

test("row needs minimum members", () => {
  const r = narrativeRow({ id: "x", name: "X" }, [row("a", 1e6, 0, 0, 0)], { solanaIds: new Set(["a"]), excludeIds: new Set(), sol, minMembers: 3 });
  assert.equal(r, null);
});

test("pickNarratives keeps curated ids that exist and adds Solana categories", () => {
  const list = [{ category_id: "ai-agents", name: "AI Agents" }, { category_id: "solana-meme-coins", name: "Solana Meme" }, { category_id: "solana-ecosystem", name: "Solana Ecosystem" }];
  const n = pickNarratives(list, ["ai-agents", "missing"]);
  assert.deepEqual(n.map((x) => x.id), ["ai-agents", "solana-meme-coins"]);
});

test("end to end with a fake Coingecko", async () => {
  const many = (prefix, d7, d30) => Array.from({ length: 6 }, (_, i) => row(`${prefix}${i}`, 10e6 * (i + 1), 1, d7, d30));
  const data = {
    "/coins/categories/list": [{ category_id: "ai-agents", name: "AI Agents" }, { category_id: "meme-token", name: "Meme" }, { category_id: "depin", name: "DePIN" }],
    "/coins/list": [...["a", "m", "d"].flatMap((p) => Array.from({ length: 6 }, (_, i) => ({ id: `${p}${i}`, platforms: { solana: `Mint${p}${i}` } }))), { id: "solana", platforms: {} }],
    "ai-agents": many("a", 30, -20),
    "meme-token": many("m", -10, 40),
    depin: many("d", 25, 35),
    stablecoins: [], "wrapped-tokens": [], "bridged-tokens": [],
    ids: [sol],
  };
  const fakeFetch = async (url) => {
    const u = new URL(url);
    let body;
    if (u.pathname.includes("/onchain/networks/solana/tokens/multi/")) {
      const mints = decodeURIComponent(u.pathname.split("/multi/")[1]).split(",");
      body = { data: mints.map((m) => ({ attributes: { address: m, total_reserve_in_usd: "1000000", volume_usd: { h24: m.startsWith("Minta") ? "500000" : "100000" } } })) };
    } else if (u.pathname.endsWith("/coins/categories/list")) body = data["/coins/categories/list"];
    else if (u.pathname.endsWith("/coins/list")) body = data["/coins/list"];
    else if (u.searchParams.get("category")) body = data[u.searchParams.get("category")] ?? [];
    else body = data.ids;
    return { ok: true, status: 200, json: async () => body };
  };
  const cg = createCoingecko({ coingeckoPlan: "public", callGapMs: 0 }, fakeFetch);
  const snap = await loadSnapshot(cg);
  assert.equal(snap.rows.length, 3);
  const byId = Object.fromEntries(snap.rows.map((r) => [r.id, r]));
  assert.equal(byId["ai-agents"].quadrant, "Improving");
  assert.equal(byId["meme-token"].quadrant, "Weakening");
  assert.equal(byId.depin.quadrant, "Leading");
  assert.ok(snap.insights.some((t) => t.startsWith("Rotating in: AI Agents")));
  assert.ok(snap.insights.some((t) => t.startsWith("Rotating out: Meme")));
  assert.equal(byId["ai-agents"].onchain.tokensCovered, 6);
  assert.equal(byId["ai-agents"].onchain.liquidityUsd, 6e6);
  assert.ok(snap.insights.some((t) => t.startsWith("Most traded on Solana DEXes in the last 24h: AI Agents")));
  const html = pageHtml(snap);
  assert.ok(html.includes("Solana DEX liquidity"));
  assert.ok(html.includes("Data by CoinGecko API"));
  assert.ok(chartSvg(snap).includes("<svg"));
  assert.ok(!html.includes("api-key"));
});

test("Solana-native vs bridged", () => {
  assert.equal(solanaKind({ solana: "Mint1" }), "native");
  assert.equal(solanaKind({ solana: "Mint1", ethereum: "0x1" }), "native");
  assert.equal(solanaKind({ ethereum: "0x1", solana: "Mint1" }), "bridged");
  assert.equal(solanaKind({ "": "", solana: "Mint1" }), "native");
  assert.equal(solanaKind({ ethereum: "0x1" }), "none");
  assert.equal(solanaKind(null), "none");
});

test("stable-like tokens are left out", () => {
  assert.equal(stableLike(row("susde", 1e9, 0, 0.3, 0.9)), true);
  assert.equal(stableLike(row("jitosol", 1e9, 1, -9, -21)), false);
});

test("attachOnchain sums liquidity and volume and computes shares", () => {
  const rows = [{ topIds: ["a", "b"], marketCap: 1e8 }, { topIds: ["c"], marketCap: 1e8 }, { topIds: ["z"], marketCap: 1e6 }];
  const mint = { a: "A", b: "B", c: "C" };
  const oc = { A: { total_reserve_in_usd: "100", volume_usd: { h24: "30" } }, B: { total_reserve_in_usd: "50", volume_usd: { h24: "10" } }, C: { total_reserve_in_usd: "10", volume_usd: { h24: "60" } } };
  attachOnchain(rows, mint, oc);
  assert.equal(rows[0].onchain.liquidityUsd, 150);
  assert.equal(rows[0].onchain.dexVolumeShare, 0.4);
  assert.equal(rows[1].onchain.dexVolumeShare, 0.6);
  assert.equal(rows[2].onchain, null);
});
