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

// Pre-load Trendyol credentials from KV database on startup so the first
// request to /credentials or /publish-products does not need to await a DB call.
loadCredentials()
  .then((c) => {
    if (c) logger.info({ supplierId: c.supplierId }, "Trendyol credentials loaded from KV store");
    else logger.info("No Trendyol credentials found in KV store; set via /api/trendyol/credentials");
  })
  .catch((err) => logger.warn({ err }, "Could not pre-load Trendyol credentials"));

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");
});
