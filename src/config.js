// Settings come from environment variables. The app only reads public market data.
export function loadConfig(env = process.env) {
  const key = env.COINGECKO_API_KEY ?? "";
  // pro = paid/Analyst key, demo = free demo key, public = no key (slow, rate-limited)
  const plan = env.COINGECKO_PLAN ?? (key ? "pro" : "public");
  return {
    port: Number(env.PORT ?? 4030),
    coingeckoApiKey: key,
    coingeckoPlan: plan,
    refreshMinutes: Number(env.REFRESH_MINUTES ?? (plan === "public" ? 360 : 60)),
    // pause between Coingecko calls; the public API allows only a few calls a minute
    callGapMs: Number(env.CALL_GAP_MS ?? (plan === "public" ? 8000 : plan === "demo" ? 2200 : 150)),
    minMembers: Number(env.MIN_MEMBERS ?? 3),
  };
}
