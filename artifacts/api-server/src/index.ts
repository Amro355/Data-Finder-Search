import app from "./app";
import { logger } from "./lib/logger";
import { isCredentialsConfigured, getCredentials } from "./lib/trendyolClient";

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

// Log Trendyol credentials status at startup.
// Credentials are read from TRENDYOL_* Replit Secrets / environment variables.
if (isCredentialsConfigured()) {
  const creds = getCredentials();
  logger.info({ supplierId: creds?.supplierId }, "Trendyol credentials configured via environment");
} else {
  logger.warn("Trendyol credentials not configured — set TRENDYOL_API_KEY, TRENDYOL_API_SECRET, TRENDYOL_SUPPLIER_ID, TRENDYOL_INTEGRATION_REF in Replit Secrets");
}

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");
});
