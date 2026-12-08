// Coingecko API client. Every screen and response that shows this data carries ATTRIBUTION.
export const ATTRIBUTION = "Data by CoinGecko API";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function createCoingecko(config, fetchImpl = globalThis.fetch) {
  const base =
    config.coingeckoPlan === "pro" ? "https://pro-api.coingecko.com/api/v3" : "https://api.coingecko.com/api/v3";
  const headers = { accept: "application/json" };
  if (config.coingeckoApiKey) {
    headers[config.coingeckoPlan === "pro" ? "x-cg-pro-api-key" : "x-cg-demo-api-key"] = config.coingeckoApiKey;
  }
  let calls = 0;
  let last = 0;

  async function get(path, { retries = 3 } = {}) {
    for (let attempt = 0; ; attempt++) {
      const wait = last + (config.callGapMs ?? 0) - Date.now();
      if (wait > 0) await sleep(wait);
      last = Date.now();
      calls++;
      const res = await fetchImpl(`${base}${path}`, { headers });
      if (res.status === 429 && attempt < retries) {
        await sleep(15000 * (attempt + 1));
        continue;
      }
      if (!res.ok) {
        const err = new Error(`Coingecko HTTP ${res.status} on ${path.split("?")[0]}`);
        err.status = res.status;
        throw err;
      }
      return res.json();
    }
  }

  return {
    get calls() {
      return calls;
    },
    categoriesList: () => get("/coins/categories/list"),
    coinsListWithPlatforms: () => get("/coins/list?include_platform=true"),
    // One page of a category's coins with 24h / 7d / 30d price change.
    categoryMarkets: (categoryId, page = 1) =>
      get(
        `/coins/markets?vs_currency=usd&category=${encodeURIComponent(categoryId)}` +
          `&order=market_cap_desc&per_page=250&page=${page}&sparkline=false&price_change_percentage=24h,7d,30d`,
      ),
    // Solana onchain data (DEX pools via GeckoTerminal): liquidity and 24h DEX volume, up to 30 mints a call.
    solanaTokensMulti: (mints) => get(`/onchain/networks/solana/tokens/multi/${mints.map(encodeURIComponent).join(",")}`),
    coinMarkets: (ids) =>
      get(
        `/coins/markets?vs_currency=usd&ids=${ids.map(encodeURIComponent).join(",")}` +
          `&sparkline=false&price_change_percentage=24h,7d,30d`,
      ),
  };
}
