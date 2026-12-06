import http from "node:http";
import { loadConfig } from "./config.js";
import { createCoingecko, ATTRIBUTION } from "./coingecko.js";
import { loadSnapshot } from "./loader.js";
import { chartSvg, pageHtml } from "./render.js";

const config = loadConfig();
let snapshot = null;
let status = "First snapshot is loading. Refresh in a few minutes.";
let running = false;
const log = (m) => console.log(`[${new Date().toISOString()}] ${m}`);

async function refresh() {
  if (running) return;
  running = true;
  try {
    const cg = createCoingecko(config);
    const snap = await loadSnapshot(cg, { minMembers: config.minMembers, log });
    snapshot = snap;
    status = "ok";
    log(`snapshot: ${snap.rows.length} narratives, ${snap.coingeckoCalls} calls, ${snap.buildSeconds}s`);
  } catch (e) {
    status = `Last refresh failed: ${e.message}`;
    log(status);
  } finally {
    running = false;
  }
}

const send = (res, code, type, body, extra = {}) => {
  res.writeHead(code, { "content-type": type, "cache-control": "public, max-age=300", ...extra });
  res.end(body);
};

const server = http.createServer((req, res) => {
  const path = (req.url ?? "/").split("?")[0];
  if (path === "/") return send(res, 200, "text/html; charset=utf-8", pageHtml(snapshot, { status }));
  if (path === "/chart.svg") return send(res, snapshot ? 200 : 503, "image/svg+xml", chartSvg(snapshot));
  if (path === "/api/rotation")
    return send(res, snapshot ? 200 : 503, "application/json", JSON.stringify(snapshot ? { attribution: ATTRIBUTION, ...snapshot } : { attribution: ATTRIBUTION, status }), { "access-control-allow-origin": "*" });
  if (path === "/healthz") return send(res, 200, "application/json", JSON.stringify({ ok: true, hasSnapshot: !!snapshot, status, plan: config.coingeckoPlan }));
  send(res, 404, "text/plain", "not found");
});

server.listen(config.port, () => {
  log(`listening on ${config.port}, Coingecko plan ${config.coingeckoPlan}`);
  refresh();
  setInterval(refresh, config.refreshMinutes * 60 * 1000).unref();
});
