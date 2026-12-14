import { fileURLToPath } from "node:url";

import { createAppServer } from "./app.js";

const port = Number(process.env.PORT || 8080);
const linksFile = process.env.LINKS_FILE || "/data/links.json";
const basicUser = process.env.BASIC_USER || "";
const basicPassword = process.env.BASIC_PASSWORD || "";
const publicDir = fileURLToPath(new URL("../public", import.meta.url));

const server = createAppServer({
  linksFile,
  publicDir,
  basicUser,
  basicPassword,
});

server.listen(port, "0.0.0.0", () => {
  console.log(
    `[links] listening on :${port} — file=${linksFile} auth=${basicUser ? "basic" : "none"}`,
  );
});

for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
  });
}
