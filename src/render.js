// HTML page and SVG rotation chart. No client-side JavaScript, no API key in the page.
import { ATTRIBUTION } from "./coingecko.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const pct = (x) => (x === null || x === undefined ? "n/a" : `${x >= 0 ? "+" : ""}${(x * 100).toFixed(1)}%`);
const usd = (x) => (x >= 1e9 ? `$${(x / 1e9).toFixed(2)}B` : x >= 1e6 ? `$${(x / 1e6).toFixed(1)}M` : x >= 1e3 ? `$${Math.round(x / 1e3)}K` : `$${Math.round(x)}`);
const COLORS = { Leading: "#16a34a", Weakening: "#d97706", Lagging: "#dc2626", Improving: "#2563eb", "n/a": "#6b7280" };

// Square-root scale spreads the cluster near zero; axis limits come from the solid
// (not low-confidence) narratives, and outliers are pinned to the edge with an arrow.
const tr = (v) => Math.sign(v) * Math.sqrt(Math.abs(v));

export function chartSvg(snap, { width = 760, height = 560 } = {}) {
  const pad = 60;
  const rows = (snap?.rows ?? []).filter((r) => r.vsSol.d30 !== null && r.vsSol.d7 !== null);
  const solid = rows.filter((r) => !r.lowConfidence);
  const basis = solid.length ? solid : rows;
  const maxX = Math.max(tr(0.05), ...basis.map((r) => Math.abs(tr(r.vsSol.d30)))) * 1.15;
  const maxY = Math.max(tr(0.05), ...basis.map((r) => Math.abs(tr(r.vsSol.d7)))) * 1.15;
  const clamp = (v, m) => Math.max(-m, Math.min(m, v));
  const sx = (x) => pad + ((clamp(tr(x), maxX) + maxX) / (2 * maxX)) * (width - 2 * pad);
  const sy = (y) => height - pad - ((clamp(tr(y), maxY) + maxY) / (2 * maxY)) * (height - 2 * pad);
  const cx = sx(0);
  const cy = sy(0);
  const maxCap = Math.max(1, ...basis.map((r) => r.marketCap));
  const placed = [];
  const order = [...rows].sort((a, b) => b.marketCap - a.marketCap);
  const dots = order
    .map((r) => {
      const rad = 4 + 14 * Math.sqrt(Math.min(1, r.marketCap / maxCap));
      const x = sx(r.vsSol.d30);
      const y = sy(r.vsSol.d7);
      const out = Math.abs(tr(r.vsSol.d30)) > maxX || Math.abs(tr(r.vsSol.d7)) > maxY;
      const label = `${r.name}${out ? " (off scale)" : ""}`;
      const w = label.length * 6.2;
      const left = x + rad + w + 4 > width - 4;
      let lx = left ? x - rad - 3 - w : x + rad + 3;
      let ly = y + 4;
      for (let i = 0; i < 8; i++) {
        const hit = placed.some((p) => lx < p.x + p.w && lx + w > p.x && ly - 10 < p.y && ly > p.y - 10);
        if (!hit) break;
        ly += i % 2 === 0 ? 12 * (i + 1) : -12 * (i + 1);
      }
      placed.push({ x: lx, y: ly, w });
      const lead = Math.abs(ly - (y + 4)) > 1 ? `<line x1="${x.toFixed(1)}" y1="${y.toFixed(1)}" x2="${(left ? lx + w : lx).toFixed(1)}" y2="${(ly - 4).toFixed(1)}" stroke="#d1d5db"/>` : "";
      return `<g>${lead}<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rad.toFixed(1)}" fill="${COLORS[r.quadrant]}" fill-opacity="${r.lowConfidence ? 0.25 : 0.7}"/><text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" font-size="11" fill="${r.lowConfidence ? "#9ca3af" : "#111"}">${esc(label)}</text></g>`;
    })
    .join("");
  const q = (label, x, y, anchor) => `<text x="${x}" y="${y}" font-size="13" font-weight="600" fill="${COLORS[label]}" text-anchor="${anchor}">${label}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" font-family="system-ui, sans-serif">
<rect width="100%" height="100%" fill="#fff"/>
<line x1="${pad}" y1="${cy}" x2="${width - pad}" y2="${cy}" stroke="#9ca3af"/>
<line x1="${cx}" y1="${pad}" x2="${cx}" y2="${height - pad}" stroke="#9ca3af"/>
${q("Leading", width - pad, pad - 12, "end")}${q("Improving", pad, pad - 12, "start")}${q("Lagging", pad, height - pad + 30, "start")}${q("Weakening", width - pad, height - pad + 30, "end")}
<text x="${width / 2}" y="${height - 10}" font-size="12" text-anchor="middle" fill="#374151">30-day return vs SOL → (square-root scale)</text>
<text x="16" y="${height / 2}" font-size="12" text-anchor="middle" fill="#374151" transform="rotate(-90 16 ${height / 2})">7-day return vs SOL →</text>
${dots}
<text x="${width - 8}" y="${height - 10}" font-size="10" text-anchor="end" fill="#6b7280">${ATTRIBUTION}</text>
</svg>`;
}

export function pageHtml(snap, { status } = {}) {
  const rows = snap?.rows ?? [];
  const table = rows
    .map(
      (r) => `<tr${r.lowConfidence ? ' class="thin"' : ""}><td><span class="dot" style="background:${COLORS[r.quadrant]}"></span>${esc(r.name)}${r.lowConfidence ? ' <small title="Few tokens, small market cap, or one token dominates">low confidence</small>' : ""}</td><td>${esc(r.quadrant)}</td><td class="n">${pct(r.vsSol.d7)}</td><td class="n">${pct(r.vsSol.d30)}</td><td class="n">${pct(r.ret.d1)}</td><td class="n">${r.breadth7 === null ? "n/a" : Math.round(r.breadth7 * 100) + "%"}</td><td class="n">${r.members}</td><td class="n">${usd(r.marketCap)}</td><td class="n">${r.onchain ? usd(r.onchain.liquidityUsd) : "n/a"}</td><td class="n">${r.onchain ? usd(r.onchain.dexVolume24hUsd) : "n/a"}</td><td>${esc(r.topCoin.symbol)} ${Math.round((r.topCoin.share ?? 0) * 100)}%</td><td>${r.movers.map((m) => `${esc(m.symbol)} ${pct(m.d7)}`).join(", ")}</td></tr>`,
    )
    .join("");
  const ins = (snap?.insights ?? []).map((t) => `<li>${esc(t)}</li>`).join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Solana Narrative Rotation</title>
<meta name="description" content="Which Solana narratives is money rotating into? Narratives ranked against SOL over 7 and 30 days.">
<style>body{font-family:system-ui,sans-serif;max-width:1100px;margin:24px auto;padding:0 16px;color:#111}h1{margin-bottom:4px}.sub{color:#4b5563;margin-top:0}table{border-collapse:collapse;width:100%;font-size:14px}th,td{padding:6px 8px;border-bottom:1px solid #e5e7eb;text-align:left;vertical-align:top}td.n{text-align:right;font-variant-numeric:tabular-nums}tr.thin{color:#6b7280}.dot{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:6px}.box{background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;padding:12px 16px;margin:16px 0}.chart{max-width:100%;height:auto}footer{color:#6b7280;font-size:13px;margin:24px 0}small{color:#9ca3af}</style></head><body>
<h1>Solana Narrative Rotation</h1>
<p class="sub">Which Solana narratives is money rotating into, and out of? Each narrative is a basket of Solana tokens from a CoinGecko category, measured against SOL.</p>
${snap ? `<p class="sub">SOL ${snap.sol.price ? "$" + snap.sol.price.toFixed(2) : ""}: ${pct(snap.sol.d7)} 7d, ${pct(snap.sol.d30)} 30d. Updated ${esc(snap.asOf)} UTC. ${rows.length} narratives.</p>` : `<p class="box">${esc(status ?? "First snapshot is loading. Refresh in a few minutes.")}</p>`}
${ins ? `<div class="box"><b>This week</b><ul>${ins}</ul></div>` : ""}
${snap ? `<img class="chart" src="/chart.svg?t=${encodeURIComponent(snap.asOf)}" alt="Rotation chart: 30-day vs 7-day return against SOL for each Solana narrative" width="760" height="560">` : ""}
${snap ? `<h2>All narratives</h2><table><thead><tr><th>Narrative</th><th>Phase</th><th>7d vs SOL</th><th>30d vs SOL</th><th>24h</th><th>Up this week</th><th>Tokens</th><th>Market cap</th><th>Solana DEX liquidity</th><th>DEX volume 24h</th><th>Top token share</th><th>Top movers 7d</th></tr></thead><tbody>${table}</tbody></table>` : ""}
<div class="box"><b>How to read it</b><ul>
<li><b>Improving</b>: lagged SOL over 30 days but beat it this week. Money may be rotating in.</li>
<li><b>Leading</b>: beat SOL over both windows. <b>Weakening</b>: beat SOL over 30 days but fell behind this week. <b>Lagging</b>: behind on both.</li>
<li>A narrative's return is its basket return, weighted by each token's market cap at the start of the window. Stablecoins, wrapped and bridged tokens are left out. Only Solana-native tokens count: Ethereum tokens with a bridged copy on Solana are left out.</li>
<li>Solana DEX liquidity and 24h DEX volume are Solana onchain data for each narrative's top 10 tokens (by market cap), read by mint address from CoinGecko's onchain API.</li>
<li>"Low confidence" means fewer than 5 tokens, under $5M market cap, or one token over 70% of the basket.</li>
</ul></div>
<p>JSON: <a href="/api/rotation">/api/rotation</a> · Chart: <a href="/chart.svg">/chart.svg</a></p>
<footer>${ATTRIBUTION}. Not financial advice. Market data only; this site never asks for a wallet.</footer>
</body></html>`;
}
