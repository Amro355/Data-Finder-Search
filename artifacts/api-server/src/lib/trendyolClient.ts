import { randomUUID, createCipheriv, createDecipheriv, pbkdf2Sync, randomBytes } from "crypto";
import { objectStorageClient, ObjectStorageService } from "./objectStorage";

const TRENDYOL_BASE = "https://api.trendyol.com/sapigw";

const CREDS_DB_KEY = "trendyol_credentials_v3";

export interface TrendyolCredentials {
  supplierId: string;
  apiKey: string;
  apiSecret: string;
  integrationRef: string;
}

// ─── AES-256-GCM encryption helpers ──────────────────────────────────────────

function getEncryptionKey(): Buffer {
  const seed = `${process.env.REPL_ID ?? "fallback"}:${process.env.REPL_OWNER_ID ?? "fallback"}`;
  return pbkdf2Sync(seed, "trendyol-creds-salt-v3", 100_000, 32, "sha256");
}

function encryptJson(data: unknown): string {
  const key = getEncryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const plaintext = JSON.stringify(data);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

function decryptJson<T>(encoded: string): T | null {
  try {
    const parts = encoded.split(":");
    if (parts.length !== 3) return null;
    const [ivHex, tagHex, encHex] = parts as [string, string, string];
    const key = getEncryptionKey();
    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivHex, "hex"));
    decipher.setAuthTag(Buffer.from(tagHex, "hex"));
    const decrypted = Buffer.concat([decipher.update(Buffer.from(encHex, "hex")), decipher.final()]);
    return JSON.parse(decrypted.toString("utf8")) as T;
  } catch {
    return null;
  }
}

// ─── Replit KV helpers ────────────────────────────────────────────────────────

async function kvGet(key: string): Promise<string | null> {
  const dbUrl = process.env.REPLIT_DB_URL;
  if (!dbUrl) return null;
  try {
    const res = await fetch(`${dbUrl}/${encodeURIComponent(key)}`);
    if (!res.ok) return null;
    const raw = await res.text();
    return raw ? decodeURIComponent(raw) : null;
  } catch {
    return null;
  }
}

async function kvSet(key: string, value: string): Promise<void> {
  const dbUrl = process.env.REPLIT_DB_URL;
  if (!dbUrl) return;
  await fetch(dbUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `${encodeURIComponent(key)}=${encodeURIComponent(value)}`,
  });
}

// ─── Credential persistence ───────────────────────────────────────────────────

/**
 * Durably persist credentials as AES-256-GCM ciphertext in Replit KV.
 * Also mirrors to process.env for fast in-process reads without KV roundtrips.
 * Credentials from Replit Secrets (TRENDYOL_* env vars) always take precedence
 * over KV on subsequent reads.
 */
export async function saveCredentials(creds: TrendyolCredentials): Promise<void> {
  await kvSet(CREDS_DB_KEY, encryptJson(creds));
  process.env.TRENDYOL_SUPPLIER_ID = creds.supplierId;
  process.env.TRENDYOL_API_KEY = creds.apiKey;
  process.env.TRENDYOL_API_SECRET = creds.apiSecret;
  process.env.TRENDYOL_INTEGRATION_REF = creds.integrationRef;
}

/**
 * Load credentials on startup.
 * Priority: TRENDYOL_* Replit Secrets (env vars) → encrypted KV → null.
 * Populates process.env from KV so subsequent synchronous reads are fast.
 */
export async function loadCredentials(): Promise<TrendyolCredentials | null> {
  const { TRENDYOL_SUPPLIER_ID: s, TRENDYOL_API_KEY: k, TRENDYOL_API_SECRET: sec, TRENDYOL_INTEGRATION_REF: r } = process.env;
  if (s && k && sec && r) return { supplierId: s, apiKey: k, apiSecret: sec, integrationRef: r };
  const raw = await kvGet(CREDS_DB_KEY);
  if (!raw) return null;
  const creds = decryptJson<TrendyolCredentials>(raw);
  if (!creds) return null;
  process.env.TRENDYOL_SUPPLIER_ID = creds.supplierId;
  process.env.TRENDYOL_API_KEY = creds.apiKey;
  process.env.TRENDYOL_API_SECRET = creds.apiSecret;
  process.env.TRENDYOL_INTEGRATION_REF = creds.integrationRef;
  return creds;
}

/** Synchronous read after loadCredentials() has run at startup. */
export function getCredentials(): TrendyolCredentials | null {
  const { TRENDYOL_SUPPLIER_ID: s, TRENDYOL_API_KEY: k, TRENDYOL_API_SECRET: sec, TRENDYOL_INTEGRATION_REF: r } = process.env;
  if (s && k && sec && r) return { supplierId: s, apiKey: k, apiSecret: sec, integrationRef: r };
  return null;
}

export function isCredentialsConfigured(): boolean {
  return getCredentials() !== null;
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

  const norm = brandName.trim();

  // Build a list of search candidates: original, Title Case, lowercase, no-space variants
  const toTitleCase = (s: string) =>
    s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
  const candidates = Array.from(new Set([
    norm,
    norm.toUpperCase(),
    norm.toLowerCase(),
    toTitleCase(norm),
    norm.replace(/\s+/g, ""),          // "SOCUTE"
    toTitleCase(norm).replace(/\s+/g, ""), // "SoCute"
  ]));

  for (const candidate of candidates) {
    try {
      const url = `${TRENDYOL_BASE}/brands?name=${encodeURIComponent(candidate)}`;
      const res = await fetch(url, { headers: makeHeaders(creds) });
      if (!res.ok) continue;
      const data = await res.json() as { brands?: Array<{ id: number; name: string }> };
      if (!data.brands || data.brands.length === 0) continue;
      // Prefer exact case-insensitive match, fall back to first result
      const exact = data.brands.find(
        (b) => b.name.toLowerCase() === norm.toLowerCase()
      );
      return exact?.id ?? data.brands[0].id;
    } catch {
      continue;
    }
  }
  return null;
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

    // Read response body safely - Trendyol may return HTML on auth/rate-limit errors
    const contentType = res.headers.get("content-type") ?? "";
    const isJson = contentType.includes("application/json") || contentType.includes("text/json");
    const rawBody = await res.text().catch(() => "");

    // Always log response details for debugging
    const bodyPreview = rawBody.slice(0, 300);
    console.error(`[Trendyol] status=${res.status} contentType=${contentType} body=${bodyPreview}`);

    if (!res.ok) {
      const isCloudflareBlock =
        rawBody.includes("Cloudflare") ||
        rawBody.includes("cf-error") ||
        rawBody.includes("cloudflare") ||
        res.headers.get("server") === "cloudflare" ||
        !!res.headers.get("cf-ray");

      if (isCloudflareBlock) {
        return { success: false, error: `تم حجب الطلب بواسطة Cloudflare (${res.status}): خادم Trendyol يحجب عناوين IP الخاصة بالخوادم السحابية. الحل: انشر التطبيق على Replit (Deploy) ثم جرب الرفع من النسخة المنشورة.` };
      }

      if (isJson) {
        const errData = JSON.parse(rawBody) as { message?: string; errors?: unknown[] } | null;
        const msg = errData?.message ?? `Trendyol API error ${res.status}`;
        return { success: false, error: msg, details: errData };
      }

      if (res.status === 401 || res.status === 403) {
        return { success: false, error: `خطأ في بيانات الاعتماد (${res.status}): تأكد من API Key وSecret وSupplier ID في إعدادات Trendyol. تفاصيل: ${bodyPreview}` };
      }
      return { success: false, error: `Trendyol API error ${res.status}: ${bodyPreview}` };
    }

    if (!isJson) {
      return { success: false, error: `Unexpected response from Trendyol (not JSON): ${bodyPreview}` };
    }

    const data = JSON.parse(rawBody) as { batchRequestId?: string; errors?: unknown[] };
    if (data.errors && (data.errors as unknown[]).length > 0) {
      return { success: false, error: "Product validation errors", details: data.errors };
    }
    return { success: true, batchRequestId: data.batchRequestId };
  } catch (err) {
    return { success: false, error: `Network error reaching Trendyol API: ${String(err)}` };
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
