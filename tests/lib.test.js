import assert from "node:assert/strict";
import test from "node:test";

import {
  contentTypeFor,
  isAuthorized,
  normaliseLink,
  parseBasicAuth,
  renderMetrics,
  securityHeaders,
  validateLinks,
} from "../src/lib.js";

const VALID = {
  title: "Links",
  groups: [
    {
      name: "Group A",
      items: [
        { name: "Alpha", url: "https://alpha.example", user: "u", password: "p", tags: ["x"] },
      ],
    },
  ],
};

test("validateLinks normalises a valid payload", () => {
  const data = validateLinks(VALID);

  assert.equal(data.title, "Links");
  assert.equal(data.groups.length, 1);
  assert.equal(data.groups[0].items[0].name, "Alpha");
  assert.equal(data.groups[0].items[0].kind, "url");
  assert.deepEqual(data.groups[0].items[0].tags, ["x"]);
});

test("validateLinks defaults the title and subtitle", () => {
  const data = validateLinks({ groups: [{ name: "G", items: [] }] });

  assert.equal(data.title, "Access Links");
  assert.equal(data.subtitle, "");
});

test("validateLinks rejects a payload without groups", () => {
  assert.throws(() => validateLinks({}), /groups/);
  assert.throws(() => validateLinks(null), /object/);
});

test("validateLinks rejects a group without a name", () => {
  assert.throws(() => validateLinks({ groups: [{ items: [] }] }), /group #1/);
});

test("normaliseLink rejects items without name or url", () => {
  assert.throws(() => normaliseLink({ url: "https://x" }, 0), /name/);
  assert.throws(() => normaliseLink({ name: "x" }, 1), /url/);
});

test("normaliseLink marks ssh commands and keeps notes", () => {
  const link = normaliseLink({ name: "SSH", url: "ssh vps", note: "tailnet" }, 0);

  assert.equal(link.kind, "command");
  assert.equal(link.note, "tailnet");
});

test("normaliseLink drops non-string tags", () => {
  const link = normaliseLink({ name: "A", url: "https://a", tags: ["ok", 42, null] }, 0);

  assert.deepEqual(link.tags, ["ok"]);
});

test("parseBasicAuth decodes credentials", () => {
  const header = `Basic ${Buffer.from("user:pass:with:colons").toString("base64")}`;

  assert.deepEqual(parseBasicAuth(header), { user: "user", password: "pass:with:colons" });
  assert.equal(parseBasicAuth("Bearer token"), null);
  assert.equal(parseBasicAuth(undefined), null);
});

test("isAuthorized allows everything when auth is not configured", () => {
  assert.equal(isAuthorized(undefined, "", ""), true);
});

test("isAuthorized requires matching credentials when configured", () => {
  const good = `Basic ${Buffer.from("prince:secret").toString("base64")}`;
  const bad = `Basic ${Buffer.from("prince:wrong").toString("base64")}`;

  assert.equal(isAuthorized(good, "prince", "secret"), true);
  assert.equal(isAuthorized(bad, "prince", "secret"), false);
  assert.equal(isAuthorized(undefined, "prince", "secret"), false);
});

test("renderMetrics exposes counters", () => {
  const body = renderMetrics({ links: 7, requests: 12, uptimeSeconds: 90.6 });

  assert.match(body, /links_page_links_total 7/);
  assert.match(body, /links_page_requests_total 12/);
  assert.match(body, /links_page_uptime_seconds 91/);
});

test("contentTypeFor maps known extensions", () => {
  assert.match(contentTypeFor("index.html"), /text\/html/);
  assert.match(contentTypeFor("app.js"), /javascript/);
  assert.match(contentTypeFor("styles.css"), /text\/css/);
  assert.equal(contentTypeFor("file.bin"), "application/octet-stream");
});

test("securityHeaders ships a strict CSP", () => {
  const headers = securityHeaders();

  assert.match(headers["Content-Security-Policy"], /default-src 'self'/);
  assert.equal(headers["X-Frame-Options"], "DENY");
  assert.equal(headers["X-Content-Type-Options"], "nosniff");
});
