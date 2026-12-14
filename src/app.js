import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";

import {
  contentTypeFor,
  isAuthorized,
  renderMetrics,
  securityHeaders,
  validateLinks,
} from "./lib.js";

const STATIC_FILES = new Map([
  ["/", "index.html"],
  ["/index.html", "index.html"],
  ["/app.js", "app.js"],
  ["/styles.css", "styles.css"],
]);

export function createAppServer({
  linksFile,
  publicDir,
  basicUser = "",
  basicPassword = "",
  logger = console,
}) {
  let cache = { mtimeMs: -1, data: null };
  let requests = 0;
  const startedAt = Date.now();

  async function loadLinks() {
    const info = await stat(linksFile);
    if (cache.data && info.mtimeMs === cache.mtimeMs) return cache.data;

    const payload = JSON.parse(await readFile(linksFile, "utf8"));
    const data = validateLinks(payload);
    cache = { mtimeMs: info.mtimeMs, data };
    return data;
  }

  function countLinks(data) {
    return data.groups.reduce((sum, group) => sum + group.items.length, 0);
  }

  return createServer(async (req, res) => {
    requests += 1;

    const url = new URL(req.url || "/", "http://localhost");
    const baseHeaders = { ...securityHeaders() };
    const send = (status, body, extra = {}) => {
      res.writeHead(status, { ...baseHeaders, ...extra });
      res.end(body);
    };

    try {
      if (url.pathname === "/health") {
        const data = await loadLinks().catch(() => null);
        return send(
          200,
          JSON.stringify({ status: data ? "ok" : "degraded", links: data ? countLinks(data) : 0 }),
          { "Content-Type": contentTypeFor(".json") },
        );
      }

      if (!isAuthorized(req.headers.authorization, basicUser, basicPassword)) {
        return send(401, "Authentication required", {
          "WWW-Authenticate": 'Basic realm="links", charset="UTF-8"',
        });
      }

      if (url.pathname === "/api/links") {
        const data = await loadLinks();
        return send(200, JSON.stringify(data), { "Content-Type": contentTypeFor(".json") });
      }

      if (url.pathname === "/metrics") {
        const data = await loadLinks().catch(() => ({ groups: [] }));
        const body = renderMetrics({
          links: countLinks(data),
          requests,
          uptimeSeconds: (Date.now() - startedAt) / 1000,
        });
        return send(200, body, {
          "Content-Type": "text/plain; version=0.0.4; charset=utf-8",
        });
      }

      const file = STATIC_FILES.get(url.pathname);
      if (file && req.method === "GET") {
        const body = await readFile(path.join(publicDir, file));
        return send(200, body, { "Content-Type": contentTypeFor(file) });
      }

      return send(404, JSON.stringify({ error: "not found" }), {
        "Content-Type": contentTypeFor(".json"),
      });
    } catch (error) {
      logger.error("[links]", error);
      return send(500, JSON.stringify({ error: "internal error" }), {
        "Content-Type": contentTypeFor(".json"),
      });
    }
  });
}
