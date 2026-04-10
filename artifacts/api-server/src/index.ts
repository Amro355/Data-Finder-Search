import app from "./app";
import { logger } from "./lib/logger";
import { loadCredentials } from "./lib/trendyolClient";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

// Load Trendyol credentials at startup.
// Priority: TRENDYOL_* Replit Secrets (env vars) → AES-256-GCM encrypted Replit KV → none.
loadCredentials()
  .then((c) => {
    if (c) logger.info({ supplierId: c.supplierId }, "Trendyol credentials ready");
    else logger.warn("Trendyol credentials not found — use the Settings dialog or set TRENDYOL_* env vars");
  })
  .catch((err) => logger.warn({ err }, "Could not load Trendyol credentials on startup"));

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");
});
