const CONTENT_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

export function contentTypeFor(filePath) {
  const match = String(filePath).match(/\.[a-z0-9]+$/i);
  return (match && CONTENT_TYPES[match[0].toLowerCase()]) || "application/octet-stream";
}

export function normaliseLink(raw, index) {
  if (!raw || typeof raw !== "object") {
    throw new Error(`link #${index + 1} must be an object`);
  }

  const name = typeof raw.name === "string" ? raw.name.trim() : "";
  const url = typeof raw.url === "string" ? raw.url.trim() : "";

  if (!name) throw new Error(`link #${index + 1} is missing "name"`);
  if (!url) throw new Error(`link #${index + 1} is missing "url"`);

  const command = url.startsWith("ssh ") || url.startsWith("docker ");

  return {
    name,
    url,
    kind: command ? "command" : "url",
    user: typeof raw.user === "string" ? raw.user : "",
    password: typeof raw.password === "string" ? raw.password : "",
    note: typeof raw.note === "string" ? raw.note : "",
    tags: Array.isArray(raw.tags) ? raw.tags.filter((tag) => typeof tag === "string") : [],
  };
}

export function validateLinks(payload) {
  if (!payload || typeof payload !== "object") {
    throw new Error("links file must contain a JSON object");
  }

  const groups = Array.isArray(payload.groups) ? payload.groups : [];
  if (groups.length === 0) {
    throw new Error('links file needs a non-empty "groups" array');
  }

  const normalised = groups.map((group, groupIndex) => {
    if (!group || typeof group !== "object") {
      throw new Error(`group #${groupIndex + 1} must be an object`);
    }
    const name = typeof group.name === "string" ? group.name.trim() : "";
    if (!name) throw new Error(`group #${groupIndex + 1} is missing "name"`);

    const items = Array.isArray(group.items) ? group.items : [];
    return {
      name,
      items: items.map((item, index) => normaliseLink(item, index)),
    };
  });

  return {
    title: typeof payload.title === "string" && payload.title.trim() ? payload.title.trim() : "Access Links",
    subtitle: typeof payload.subtitle === "string" ? payload.subtitle : "",
    groups: normalised,
  };
}

export function parseBasicAuth(header) {
  if (typeof header !== "string" || !header.startsWith("Basic ")) return null;
  try {
    const decoded = Buffer.from(header.slice(6), "base64").toString("utf8");
    const separator = decoded.indexOf(":");
    if (separator === -1) return null;
    return { user: decoded.slice(0, separator), password: decoded.slice(separator + 1) };
  } catch {
    return null;
  }
}

export function isAuthorized(header, expectedUser, expectedPassword) {
  if (!expectedUser && !expectedPassword) return true;
  const credentials = parseBasicAuth(header);
  if (!credentials) return false;
  return credentials.user === expectedUser && credentials.password === expectedPassword;
}

export function renderMetrics({ links, requests, uptimeSeconds }) {
  return [
    "# HELP links_page_links_total Number of links configured",
    "# TYPE links_page_links_total gauge",
    `links_page_links_total ${links}`,
    "# HELP links_page_requests_total HTTP requests served",
    "# TYPE links_page_requests_total counter",
    `links_page_requests_total ${requests}`,
    "# HELP links_page_uptime_seconds Process uptime in seconds",
    "# TYPE links_page_uptime_seconds gauge",
    `links_page_uptime_seconds ${Math.round(uptimeSeconds)}`,
    "",
  ].join("\n");
}

export function securityHeaders() {
  return {
    "Content-Security-Policy":
      "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "X-Frame-Options": "DENY",
    "Cache-Control": "no-store",
  };
}
