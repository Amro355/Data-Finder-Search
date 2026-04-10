import { randomUUID } from "crypto";
import { pool } from "@workspace/db";
import { objectStorageClient, ObjectStorageService } from "./objectStorage";

const TRENDYOL_BASE = "https://api.trendyol.com/sapigw";

export interface TrendyolCredentials {
  supplierId: string;
  apiKey: string;
  apiSecret: string;
  integrationRef: string;
}

// Ensure config table exists on first use (idempotent DDL).
let _tableReady = false;
async function ensureConfigTable(): Promise<void> {
  if (_tableReady) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS server_config (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  _tableReady = true;
}

// In-memory cache for the current session — avoids a DB round-trip on every request.
let _cachedCreds: TrendyolCredentials | null = null;

export async function saveCredentials(creds: TrendyolCredentials): Promise<void> {
  await ensureConfigTable();
  const value = JSON.stringify(creds);
  await pool.query(
    `INSERT INTO server_config (key, value, updated_at)
     VALUES ('trendyol_credentials', $1, NOW())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
    [value]
  );
  _cachedCreds = { ...creds };
}

export async function loadCredentialsFromDb(): Promise<TrendyolCredentials | null> {
  try {
    await ensureConfigTable();
    const result = await pool.query<{ value: string }>(
      "SELECT value FROM server_config WHERE key = 'trendyol_credentials'"
    );
    if (result.rows.length === 0) return null;
    const parsed = JSON.parse(result.rows[0].value) as Partial<TrendyolCredentials>;
    if (parsed.supplierId && parsed.apiKey && parsed.apiSecret && parsed.integrationRef) {
      return parsed as TrendyolCredentials;
    }
    return null;
  } catch {
    return null;
  }
}

function getFromEnv(): TrendyolCredentials | null {
  const { TRENDYOL_SUPPLIER_ID: supplierId, TRENDYOL_API_KEY: apiKey, TRENDYOL_API_SECRET: apiSecret, TRENDYOL_INTEGRATION_REF: integrationRef } = process.env;
  if (supplierId && apiKey && apiSecret && integrationRef) {
    return { supplierId, apiKey, apiSecret, integrationRef };
  }
  return null;
}

export function getEnvCredentials(): TrendyolCredentials | null {
  return getFromEnv() ?? _cachedCreds;
}

export async function getCredentials(): Promise<TrendyolCredentials | null> {
  const envCreds = getFromEnv();
  if (envCreds) return envCreds;
  if (_cachedCreds) return _cachedCreds;
  const dbCreds = await loadCredentialsFromDb();
  if (dbCreds) _cachedCreds = dbCreds;
  return dbCreds;
}

export function isCredentialsConfigured(): boolean {
  return getEnvCredentials() !== null;
}

export async function isCredentialsConfiguredAsync(): Promise<boolean> {
  return (await getCredentials()) !== null;
}

export interface TrendyolAttribute {
  attributeId: number;
  customAttributeValue?: string;
  attributeValueId?: number;
}

export interface TrendyolProductPayload {
  barcode: string;
  title: string;
  productMainId: string;
  brandId: number;
  categoryId: number;
  quantity: number;
  stockCode: string;
  dimensionalWeight: number;
  description: string;
  currencyType: string;
  listPrice: number;
  salePrice: number;
  vatRate: number;
  cargoCompanyId: number;
  images: { url: string }[];
  attributes: TrendyolAttribute[];
}

export interface TrendyolSubmitResult {
  success: boolean;
  batchRequestId?: string;
  error?: string;
  details?: unknown;
}

function makeAuthHeader(apiKey: string, apiSecret: string): string {
  const encoded = Buffer.from(`${apiKey}:${apiSecret}`).toString("base64");
  return `Basic ${encoded}`;
}

function makeHeaders(creds: TrendyolCredentials): Record<string, string> {
  return {
    Authorization: makeAuthHeader(creds.apiKey, creds.apiSecret),
    "User-Agent": `${creds.integrationRef} - SelfIntegration`,
    "Content-Type": "application/json",
  };
}

export async function lookupBrandId(
  brandName: string,
  creds: TrendyolCredentials
): Promise<number | null> {
  if (!brandName || !brandName.trim()) return null;
  try {
    const url = `${TRENDYOL_BASE}/brands?name=${encodeURIComponent(brandName.trim())}`;
    const res = await fetch(url, { headers: makeHeaders(creds) });
    if (!res.ok) return null;
    const data = await res.json() as { brands?: Array<{ id: number; name: string }> };
    if (!data.brands || data.brands.length === 0) return null;
    const exact = data.brands.find(
      (b) => b.name.toLowerCase() === brandName.toLowerCase()
    );
    return exact?.id ?? data.brands[0].id;
  } catch {
    return null;
  }
}

export interface CategoryAttributeDef {
  attribute: { id: number; name: string };
  required: boolean;
  allowCustom: boolean;
  attributeValues: Array<{ id: number; name: string }>;
}

export async function fetchCategoryAttributes(
  categoryId: number,
  creds: TrendyolCredentials
): Promise<CategoryAttributeDef[]> {
  try {
    const url = `${TRENDYOL_BASE}/product-categories/${categoryId}/attributes`;
    const res = await fetch(url, { headers: makeHeaders(creds) });
    if (!res.ok) return [];
    const data = await res.json() as { categoryAttributes?: CategoryAttributeDef[] };
    return data.categoryAttributes ?? [];
  } catch {
    return [];
  }
}

export async function submitProductToTrendyol(
  payload: TrendyolProductPayload,
  creds: TrendyolCredentials
): Promise<TrendyolSubmitResult> {
  const url = `${TRENDYOL_BASE}/suppliers/${creds.supplierId}/v2/products`;
  const body = { items: [payload] };
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: makeHeaders(creds),
      body: JSON.stringify(body),
    });
    const data = await res.json() as { batchRequestId?: string; errors?: unknown[] };
    if (!res.ok) {
      return { success: false, error: `Trendyol API error ${res.status}`, details: data };
    }
    if (data.errors && (data.errors as unknown[]).length > 0) {
      return { success: false, error: "Product validation errors", details: data.errors };
    }
    return { success: true, batchRequestId: data.batchRequestId };
  } catch (err) {
    return { success: false, error: String(err) };
  }
}

export function mapVatRate(vatStr: string | null | undefined): number {
  if (!vatStr) return 0;
  if (vatStr === "15") return 18;
  if (vatStr === "0") return 0;
  const n = parseInt(vatStr, 10);
  if ([0, 1, 8, 18].includes(n)) return n;
  return 18;
}

const objectStorage = new ObjectStorageService();

function getPrivateDirParts(): { bucketName: string; prefix: string } {
  const dir = objectStorage.getPrivateObjectDir();
  const normalized = dir.startsWith("/") ? dir : `/${dir}`;
  const parts = normalized.split("/").filter(Boolean);
  const bucketName = parts[0];
  const prefix = parts.slice(1).join("/");
  return { bucketName, prefix };
}

export function getPublicBaseUrl(): string {
  const domains = process.env.REPLIT_DOMAINS ?? process.env.REPLIT_DEV_DOMAIN ?? "";
  const domain = domains.split(",")[0]?.trim();
  if (domain) return `https://${domain}`;
  return `http://localhost:${process.env.PORT ?? 3000}`;
}

export async function uploadImageToStorage(
  buffer: Buffer,
  mimeType: string
): Promise<{ objectPath: string; publicUrl: string }> {
  const { bucketName, prefix } = getPrivateDirParts();
  const uuid = randomUUID();
  const ext = mimeType === "image/png" ? "png" : mimeType === "image/webp" ? "webp" : "jpg";
  const objectName = prefix ? `${prefix}/uploads/${uuid}.${ext}` : `uploads/${uuid}.${ext}`;

  const bucket = objectStorageClient.bucket(bucketName);
  const file = bucket.file(objectName);
  await file.save(buffer, { contentType: mimeType, resumable: false });

  const objectPath = `/objects/uploads/${uuid}.${ext}`;
  const publicUrl = `${getPublicBaseUrl()}/api/storage${objectPath}`;
  return { objectPath, publicUrl };
}
