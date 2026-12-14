# links

[![CI/CD](https://github.com/pmipheta/links/actions/workflows/ci.yml/badge.svg)](https://github.com/pmipheta/links/actions/workflows/ci.yml)

A private "access links" page for my VPS: every service, its URL, username and
password in one place, reachable only over Tailscale.

![Access Links page](docs/links-page.png)

- Node.js standard library only (no runtime dependencies, no build step).
- Reads `data/links.json` (mounted read-only) on every request; edits appear
  without a restart.
- Optional HTTP Basic Auth (`BASIC_USER` / `BASIC_PASSWORD`).
- Strict CSP, no external assets, no telemetry, `no-store` caching.
- Container runs as UID 1000 with a read-only root filesystem, all capabilities
  dropped, 96 MB memory limit.
- Bound to the Tailscale interface (`100.79.85.72:13002`), never the public IP.

## Routes

| Route | Auth | Purpose |
|---|---|---|
| `GET /` | Basic | HTML page |
| `GET /api/links` | Basic | JSON data for the page |
| `GET /metrics` | none | Prometheus text metrics |
| `GET /health` | none | Liveness + link count |

## Data file

`data/links.json` lives on the host (`~/links/data/links.json`, mode `600`) and
is **not** committed. Shape:

```json
{
  "title": "Prince — Access Links",
  "subtitle": "All VPS services",
  "groups": [
    {
      "name": "Tailscale",
      "items": [
        { "name": "Grafana", "url": "http://100.79.85.72:13001",
          "user": "prince", "password": "…", "note": "…", "tags": ["tailnet"] }
      ]
    }
  ]
}
```

A safe template is in `data/links.example.json`.

## Local development

```bash
node --test tests/lib.test.js tests/server.test.js

LINKS_FILE=./data/links.example.json PORT=8080 \
BASIC_USER=prince BASIC_PASSWORD=secret \
node src/server.js
# http://127.0.0.1:8080
```

## Docker

```bash
docker build -t links:dev .
docker run --rm -p 8080:8080 \
  -e BASIC_USER=prince -e BASIC_PASSWORD=secret \
  -v "$PWD/data:/data:ro" links:dev
```

## Deployment

`docker-compose.yml` deploys `ghcr.io/pmipheta/links:sha-<commit>` on the VPS:

```
git push -> test -> build image -> GHCR -> self-hosted runner
         -> docker compose pull && up -d -> smoke test /health
```

Required on the host:

```
~/links/.env          # BASIC_USER, BASIC_PASSWORD, IMAGE_TAG
~/links/data/links.json   # the real data, chmod 600
```

## Security notes

- The page contains credentials, so it is only bound to the Tailscale IP and
  additionally protected by Basic Auth.
- `read_only: true`, `cap_drop: ALL`, `no-new-privileges`, non-root user.
- No outbound dependencies at runtime; the container only serves files.
