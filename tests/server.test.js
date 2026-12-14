import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { createAppServer } from "../src/app.js";

const publicDir = fileURLToPath(new URL("../public", import.meta.url));

const LINKS = {
  title: "Test Links",
  groups: [
    {
      name: "G",
      items: [{ name: "Alpha", url: "https://alpha.example", user: "u", password: "p" }],
    },
  ],
};

async function startServer({ basicUser = "", basicPassword = "" } = {}) {
  const dir = await mkdtemp(path.join(tmpdir(), "links-"));
  const linksFile = path.join(dir, "links.json");
  await writeFile(linksFile, JSON.stringify(LINKS), "utf8");

  const server = createAppServer({
    linksFile,
    publicDir,
    basicUser,
    basicPassword,
    logger: { error() {} },
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();

  return {
    base: `http://127.0.0.1:${port}`,
    async close() {
      await new Promise((resolve) => server.close(resolve));
      await rm(dir, { recursive: true, force: true });
    },
  };
}

const basic = (user, password) => ({
  Authorization: `Basic ${Buffer.from(`${user}:${password}`).toString("base64")}`,
});

test("health endpoint is open and reports the link count", async (t) => {
  const app = await startServer({ basicUser: "u", basicPassword: "p" });
  t.after(() => app.close());

  const response = await fetch(`${app.base}/health`);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(body, { status: "ok", links: 1 });
});

test("api requires basic auth when configured", async (t) => {
  const app = await startServer({ basicUser: "u", basicPassword: "p" });
  t.after(() => app.close());

  const anonymous = await fetch(`${app.base}/api/links`);
  assert.equal(anonymous.status, 401);
  assert.match(anonymous.headers.get("www-authenticate"), /Basic/);

  const wrong = await fetch(`${app.base}/api/links`, { headers: basic("u", "nope") });
  assert.equal(wrong.status, 401);

  const ok = await fetch(`${app.base}/api/links`, { headers: basic("u", "p") });
  assert.equal(ok.status, 200);
  const body = await ok.json();
  assert.equal(body.groups[0].items[0].password, "p");
});

test("index page is served with security headers", async (t) => {
  const app = await startServer({ basicUser: "u", basicPassword: "p" });
  t.after(() => app.close());

  const response = await fetch(`${app.base}/`, { headers: basic("u", "p") });
  const html = await response.text();

  assert.equal(response.status, 200);
  assert.match(html, /Access Links/);
  assert.match(response.headers.get("content-security-policy"), /default-src 'self'/);
  assert.equal(response.headers.get("x-frame-options"), "DENY");
});

test("metrics endpoint exposes counters", async (t) => {
  const app = await startServer({ basicUser: "u", basicPassword: "p" });
  t.after(() => app.close());

  const response = await fetch(`${app.base}/metrics`, { headers: basic("u", "p") });
  const body = await response.text();

  assert.equal(response.status, 200);
  assert.match(body, /links_page_links_total 1/);
  assert.match(body, /links_page_requests_total/);
});

test("unknown paths return 404", async (t) => {
  const app = await startServer();
  t.after(() => app.close());

  const response = await fetch(`${app.base}/nope`);
  assert.equal(response.status, 404);
});

test("auth is optional when no credentials are configured", async (t) => {
  const app = await startServer();
  t.after(() => app.close());

  const response = await fetch(`${app.base}/api/links`);
  assert.equal(response.status, 200);
});
