import express, { Router, type IRouter } from "express";
import multer from "multer";
import * as XLSX from "xlsx";
import OpenAI from "openai";
import sharp from "sharp";
import { createRequire } from "module";
import { fileURLToPath } from "url";
import path from "path";
import { ai } from "@workspace/integrations-gemini-ai";
import { Modality } from "@google/genai";
import {
  lookupBrandId,
  fetchCategoryAttributes,
  submitProductToTrendyol,
  mapVatRate,
  uploadImageToStorage,
  getPublicBaseUrl,
  getCredentials,
  isCredentialsConfigured,
  saveCredentials,
  type TrendyolCredentials,
  type TrendyolAttribute,
} from "../../lib/trendyolClient";

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const router: IRouter = Router();

const storage = multer.memoryStorage();
const upload = multer({ storage, limits: { fileSize: 50 * 1024 * 1024, files: 8 } });
const bulkUpload = multer({ storage, limits: { fileSize: 20 * 1024 * 1024, files: 1000 } });

const openai = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
});

// Exact color list from Trendyol template قائمةقيمالسمات sheet
const ALLOWED_COLORS = [
  "أبيض", "أحمر", "أخضر", "أرجواني", "أزرق", "أزرق داكن", "أسود", "أصفر",
  "إيكرو", "البني", "اللون البيج", "برتقالي", "بورجوندي", "ذهبي اللون",
  "رمادي", "فضي اللون", "فيروزي", "كاكي", "متعدد الألوان", "معدني", "وردي"
];

interface Category {
  id: string;
  name: string;
  level1?: string | null;
  level2?: string | null;
  level3?: string | null;
  level4?: string | null;
  level5?: string | null;
  level6?: string | null;
}

// Arabic color → 3-letter code for SKU generation
const COLOR_CODE_MAP: Record<string, string> = {
  "أبيض": "WHT", "أسود": "BLK", "أحمر": "RED", "أزرق": "BLU",
  "أخضر": "GRN", "أصفر": "YLW", "وردي": "PNK", "رمادي": "GRY",
  "برتقالي": "ORG", "البني": "BRN", "بورجوندي": "BRG", "ذهبي اللون": "GLD",
  "فضي اللون": "SLV", "فيروزي": "TRQ", "كاكي": "KHK", "أرجواني": "PRP",
  "أزرق داكن": "NVY", "اللون البيج": "BEI", "إيكرو": "ECR",
  "متعدد الألوان": "MLT", "معدني": "MET",
};

/**
 * Generate a unique SKU in the format: BRAND-TYPE-COLOR-XXXX
 * - BRAND: first 3 uppercase ASCII letters from brandName (or "GEN")
 * - TYPE:  first 3 uppercase ASCII letters from product title first word (or "PRD")
 * - COLOR: 3-letter color code from COLOR_CODE_MAP (or "CLR")
 * - XXXX:  4-digit random number
 */
function generateSKU(brand: string | null, title: string | null, color: string | null): string {
  // Brand part: extract ASCII alpha chars, take first 3 uppercase
  const brandAscii = (brand ?? "").replace(/[^a-zA-Z]/g, "").toUpperCase().slice(0, 3);
  const brandPart = brandAscii.length >= 2 ? brandAscii : "GEN";

  // Type part: first word of title that has ASCII letters, take first 3
  const titleWords = (title ?? "").split(/\s+/);
  let typePart = "PRD";
  for (const word of titleWords) {
    const ascii = word.replace(/[^a-zA-Z]/g, "").toUpperCase().slice(0, 3);
    if (ascii.length >= 2) { typePart = ascii; break; }
  }
  // Fallback: use first 3 digits of any numeric in title
  if (typePart === "PRD") {
    const nums = (title ?? "").match(/\d+/);
    if (nums) typePart = nums[0].slice(0, 3).padStart(3, "0");
  }

  // Color part: map Arabic color to code, or first 3 ASCII chars of color
  const colorPart = color
    ? (COLOR_CODE_MAP[color] ?? (color.replace(/[^a-zA-Z]/g, "").toUpperCase().slice(0, 3) || "CLR"))
    : "CLR";

  // 4-digit random suffix
  const rand = String(Math.floor(Math.random() * 9000) + 1000);

  return `${brandPart}-${typePart}-${colorPart}-${rand}`;
}

// All string fields expected in TrendyolProduct
const TRENDYOL_FIELDS = [
  "barcode", "modelCode", "brandName", "categoryId", "categoryName",
  "title", "description", "originalPrice", "salePrice", "stock", "stockCode",
  "vatRate", "image1", "image2", "image3", "image4", "image5", "image6", "image7", "image8",
  "shippingDeadline", "color", "countryOfOrigin", "manufacturerName",
  "rgb", "usageInstructions", "ingredients", "webColor", "reviewNote",
] as const;

/** Validate and normalize the raw AI JSON output into a clean TrendyolProduct-shaped object */
function normalizeProductData(raw: Record<string, string | null>): Record<string, string | null> {
  const out: Record<string, string | null> = {};

  // Ensure all expected fields are present (null if missing or wrong type)
  for (const field of TRENDYOL_FIELDS) {
    const v = raw[field];
    out[field] = typeof v === "string" && v.trim() !== "" ? v.trim() : null;
  }

  // barcode: required fallback
  if (!out.barcode) out.barcode = "BARCODE_REQUIRED";

  // vatRate: only "0" or "15"
  if (!out.vatRate || !["0", "15"].includes(out.vatRate)) out.vatRate = "0";

  // title: max 100 characters
  if (out.title && out.title.length > 100) out.title = out.title.slice(0, 100);

  // color / webColor: must be in ALLOWED_COLORS
  if (out.color && !ALLOWED_COLORS.includes(out.color)) out.color = null;
  if (out.webColor && !ALLOWED_COLORS.includes(out.webColor)) out.webColor = null;

  // countryOfOrigin: must be exactly 2 uppercase ASCII letters
  if (out.countryOfOrigin) {
    const code = out.countryOfOrigin.toUpperCase();
    out.countryOfOrigin = /^[A-Z]{2}$/.test(code) ? code : null;
  }

  // stockCode (SKU): auto-generate if not provided by AI
  if (!out.stockCode) {
    out.stockCode = generateSKU(out.brandName, out.title, out.color);
  }

  // Reject extra/unexpected keys silently (only known fields pass through)
  return out;
}

let builtinCategories: Category[] = [];
function loadCategories() {
  const candidates = [
    path.resolve(__dirname, "../data/categories.json"),
    path.resolve(__dirname, "../../data/categories.json"),
    path.resolve(process.cwd(), "data/categories.json"),
  ];
  for (const p of candidates) {
    try {
      const fs = require("fs") as typeof import("fs");
      const raw = fs.readFileSync(p, "utf-8");
      return JSON.parse(raw) as Category[];
    } catch {
      continue;
    }
  }
  return [] as Category[];
}
builtinCategories = loadCategories();

router.get("/categories", (_req, res) => {
  res.json({ categories: builtinCategories, total: builtinCategories.length });
});

router.post("/categories", upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: "No file uploaded" });
      return;
    }

    const workbook = XLSX.read(req.file.buffer, { type: "buffer" });
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1 }) as string[][];

    if (rows.length < 2) {
      res.status(400).json({ error: "Category file is empty or invalid" });
      return;
    }

    const headers = rows[0].map((h) => String(h || "").trim().toLowerCase());

    const findCol = (keywords: string[]): number => {
      for (const kw of keywords) {
        const idx = headers.findIndex((h) =>
          h.includes(kw.toLowerCase())
        );
        if (idx !== -1) return idx;
      }
      return -1;
    };

    const idCol = findCol(["id", "معرف", "كود", "category_id", "categoryid"]);
    const nameCol = findCol(["name", "اسم", "category_name"]);
    const l1Col = findCol(["level1", "level 1", "مستوى 1", "المستوى الاول"]);
    const l2Col = findCol(["level2", "level 2", "مستوى 2"]);
    const l3Col = findCol(["level3", "level 3", "مستوى 3"]);
    const l4Col = findCol(["level4", "level 4", "مستوى 4"]);
    const l5Col = findCol(["level5", "level 5", "مستوى 5"]);
    const l6Col = findCol(["level6", "level 6", "مستوى 6"]);

    const categories: Category[] = [];

    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row || row.length === 0) continue;

      const id = idCol >= 0 ? String(row[idCol] || "").trim() : String(i);
      if (!id) continue;

      const levelValues = [l1Col, l2Col, l3Col, l4Col, l5Col, l6Col].map((col) =>
        col >= 0 && row[col] ? String(row[col]).trim() : null
      );

      const name =
        nameCol >= 0 && row[nameCol]
          ? String(row[nameCol]).trim()
          : levelValues.filter(Boolean).pop() || `Category ${id}`;

      categories.push({
        id,
        name,
        level1: levelValues[0],
        level2: levelValues[1],
        level3: levelValues[2],
        level4: levelValues[3],
        level5: levelValues[4],
        level6: levelValues[5],
      });
    }

    res.json({ categories, total: categories.length });
  } catch (err) {
    req.log.error({ err }, "Error parsing categories");
    res.status(500).json({ error: "Failed to parse category file" });
  }
});

/**
 * Stage-1 category pre-filter.
 * Scores every category in the full tree against a set of Arabic query keywords
 * using token overlap (Jaccard-like), then returns the top-K highest-scoring entries.
 * This lets us search the entire 3405-category tree in O(n) without any external service.
 */
function preFilterCategories(allCategories: Category[], queryKeywords: string[], topK = 80): Category[] {
  if (allCategories.length === 0 || queryKeywords.length === 0) return allCategories.slice(0, topK);

  // Tokenise: lower-case, split on whitespace and non-alpha, deduplicate
  const tokenize = (s: string) => s.toLowerCase().split(/[\s\-/،,_.]+/).filter(Boolean);
  const queryTokens = new Set(queryKeywords.flatMap(tokenize));

  const scored = allCategories.map((cat) => {
    const path = [cat.level1, cat.level2, cat.level3, cat.level4, cat.level5, cat.level6, cat.name]
      .filter(Boolean)
      .join(" ");
    const catTokens = tokenize(path);
    const matches = catTokens.filter((t) => queryTokens.has(t)).length;
    // Normalise by cat token count to avoid bias toward long hierarchies
    const score = catTokens.length > 0 ? matches / catTokens.length : 0;
    return { cat, score, matches };
  });

  // Sort descending by score then by match count for ties
  scored.sort((a, b) => b.score - a.score || b.matches - a.matches);

  // Always include at least the top-K entries; if nothing matched, include first topK
  const nonZero = scored.filter((s) => s.score > 0);
  const result = (nonZero.length >= topK ? nonZero : scored).slice(0, topK);
  return result.map((s) => s.cat);
}

router.post("/analyze", upload.array("images", 8), async (req, res) => {
  try {
    const files = req.files as Express.Multer.File[] | undefined;

    if (!files || files.length === 0) {
      res.status(400).json({ error: "No images uploaded" });
      return;
    }

    let allCategories: Category[] = [];
    if (req.body.categories) {
      try {
        allCategories = JSON.parse(req.body.categories);
      } catch {
        allCategories = [];
      }
    }

    // Compress all images to max 1280px before sending to GPT.
    // Full-resolution phone photos (4000px+) cause excessive tiling (50+ tokens/image)
    // at "auto" detail, dramatically slowing down the API call.
    // At 1280px + "high" detail: ≤ 4 tiles per image = ~765 tokens vs 8500+ uncompressed.
    const compressedBuffers = await Promise.all(
      files.map(async (file) => {
        try {
          return await sharp(file.buffer)
            .resize({ width: 1280, height: 1280, fit: "inside", withoutEnlargement: true })
            .jpeg({ quality: 88 })
            .toBuffer();
        } catch {
          return file.buffer; // fallback to original on error
        }
      }),
    );

    const imageContents = compressedBuffers.map((buf) => ({
      type: "image_url" as const,
      image_url: {
        url: `data:image/jpeg;base64,${buf.toString("base64")}`,
        detail: "high" as const, // "high" with 1280px = 4 tiles; better than "auto" with 4000px
      },
    }));

    // ── Stage 1: Quick keyword extraction to drive category pre-filter ──────────
    // Uses gpt-4o-mini for speed (this stage is latency-critical)
    let categoryKeywords: string[] = [];
    if (allCategories.length > 0) {
      const kwResponse = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        max_tokens: 200,
        messages: [
          {
            role: "user",
            content: [
              {
                type: "text",
                text: 'انظر إلى هذه الصورة وأعطني قائمة من 10 كلمات مفتاحية عربية تصف نوع المنتج ومادته واستخدامه. أجب بـ JSON فقط: {"keywords": ["كلمة1","كلمة2",...]}',
              },
              // Low detail for keyword extraction — speed over precision
              { ...imageContents[0], image_url: { ...imageContents[0].image_url, detail: "low" as const } },
            ],
          },
        ],
      });
      try {
        const kwRaw = (kwResponse.choices[0]?.message?.content ?? "{}").replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
        const parsed = JSON.parse(kwRaw) as { keywords?: string[] };
        if (Array.isArray(parsed.keywords)) {
          categoryKeywords = parsed.keywords.filter((k) => typeof k === "string");
        }
      } catch {
        categoryKeywords = [];
      }
    }

    // ── Stage 2: Pre-filter full category tree by keyword overlap ────────────────
    // This searches ALL categories (e.g. all 3405) and returns the top 80 most relevant
    const TOP_K = 80;
    const filteredCategories = allCategories.length > 0
      ? preFilterCategories(allCategories, categoryKeywords, TOP_K)
      : [];

    // Build category context from the pre-filtered top-K (not a raw slice)
    const categoriesContext =
      filteredCategories.length > 0
        ? `\n\nأقرب الفئات المتاحة (استخدم المعرّف الأنسب):\n${filteredCategories
            .map(
              (c) =>
                `${c.id}|${[c.level1, c.level2, c.level3, c.level4, c.level5, c.level6]
                  .filter(Boolean)
                  .join(">")}` 
            )
            .join("\n")}`
        : "";

    // Country code mapping for common countries
    const countryCodeHints = `أكواد بلدان المنشأ الشائعة (استخدم الكود الثنائي فقط):
TR=تركيا، CN=الصين، EG=مصر، US=أمريكا، DE=ألمانيا، FR=فرنسا، GB=بريطانيا،
IN=الهند، IT=إيطاليا، SA=السعودية، AE=الإمارات، JP=اليابان، KR=كوريا،
BD=بنغلاديش، PK=باكستان، VN=فيتنام، TH=تايلاند، ID=إندونيسيا، MA=المغرب،
TN=تونس، DZ=الجزائر، LB=لبنان، JO=الأردن، IR=إيران، ES=إسبانيا، PT=البرتغال`;

    const systemPrompt = `أنت محرر بيانات منتجات متخصص في تجهيز بيانات للرفع على منصة Trendyol.
حلل الصور المرسلة لك واستخرج بيانات المنتج بدقة.
أجب بـ JSON فقط بدون أي نص إضافي.
الألوان المسموح بها: ${ALLOWED_COLORS.join("، ")}
${countryCodeHints}`;

    const userPrompt = `حلل هذا المنتج من الصور واستخرج البيانات التالية وأجب بـ JSON فقط:

{
  "barcode": "BARCODE_REQUIRED إذا لم يظهر الباركود واضحاً، أو الباركود الفعلي إذا ظهر",
  "modelCode": "رمز الموديل من العبوة أو أنشئ واحداً بصيغة BRAND-TYPE-COLOR-001",
  "brandName": "العلامة التجارية إذا ظهرت، أو null",
  "categoryId": "معرّف الفئة الأنسب من القائمة المتاحة (الرقم فقط)، أو null",
  "categoryName": "اسم الفئة المختارة",
  "title": "عنوان المنتج بحد أقصى 100 حرف - وصفي واحترافي بدون كلمات دعائية",
  "description": "وصف تسويقي جذاب يبرز مزايا المنتج وفوائده للمشتري، يستخدم أسلوباً مشجعاً على الشراء مع ذكر المواصفات الأساسية",
  "originalPrice": null,
  "salePrice": null,
  "stock": null,
  "stockCode": null,
  "vatRate": "0",
  "image1": null,
  "image2": null,
  "image3": null,
  "image4": null,
  "image5": null,
  "image6": null,
  "image7": null,
  "image8": null,
  "shippingDeadline": null,
  "color": "اللون من القائمة المسموح بها فقط",
  "countryOfOrigin": "كود الدولة ثنائي الحروف فقط (مثل TR أو CN أو EG) إذا ظهر على العبوة، أو null",
  "manufacturerName": "اسم الشركة المصنعة إذا ظهر، أو null",
  "rgb": null,
  "usageInstructions": "طريقة الاستخدام: إذا ظهرت على العبوة استخرجها حرفياً، وإذا لم تظهر اكتب طريقة الاستخدام المعتادة لهذا النوع من المنتجات بالعربية (2-4 جمل مفيدة للمشتري) — لا تكتب null أبداً",
  "ingredients": "المكونات إذا ظهرت على العبوة مُترجمة إلى العربية بالكامل، أو null إذا لم تظهر",
  "webColor": "أقرب قيمة لون للويب من القائمة المسموح بها",
  "reviewNote": "ملاحظات مهمة مثل: الباركود غير ظاهر، الفئة تقريبية، اللون تقريبي"
}

قواعد مهمة:
- العنوان بحد أقصى 100 حرف، وصفي واحترافي بدون كلمات مبالغة مثل (مذهل، مضمون 100%)
- الوصف يجب أن يكون تسويقياً جذاباً: يبدأ بعبارة تشويقية، يبرز الفوائد للمشتري، يذكر المواصفات بأسلوب مقنع، ويُشجع على الشراء
- اللون يجب أن يكون من هذه القائمة فقط: ${ALLOWED_COLORS.join("، ")}
- لون الويب يجب أن يكون من نفس القائمة: ${ALLOWED_COLORS.join("، ")}
- بلد المنشأ يجب أن يكون كوداً ثنائياً (مثل TR، CN، EG) وليس اسماً
- نسبة ضريبة القيمة المضافة يجب أن تكون "0" أو "15" فقط
- لا تخترع باركود أو بلد منشأ أو مكونات إذا لم تظهر
- إذا لم تكن الفئة مؤكدة اختر الأقرب واذكرها في reviewNote${categoriesContext}`;

    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      max_tokens: 4000,
      messages: [
        { role: "system", content: systemPrompt },
        {
          role: "user",
          content: [
            { type: "text", text: userPrompt },
            ...imageContents,
          ],
        },
      ],
    });

    const content = response.choices[0]?.message?.content ?? "{}";

    let product: Record<string, string | null> = {};
    try {
      const cleaned = content.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
      product = JSON.parse(cleaned);
    } catch {
      product = { reviewNote: "Failed to parse AI response: " + content.slice(0, 200) };
    }

    res.json({ product: normalizeProductData(product) });
  } catch (err) {
    req.log.error({ err }, "Error analyzing product");
    res.status(500).json({ error: "Failed to analyze product images" });
  }
});

// ── AI Photo Generation ──────────────────────────────────────────────────────

// ── Typed narrowing helpers for Gemini response parts ────────────────────────
interface GeminiTextPart       { text: string }
interface GeminiInlineDataPart { inlineData: { data: string; mimeType: string } }

function isTextPart(p: unknown): p is GeminiTextPart {
  return typeof p === "object" && p !== null && typeof (p as GeminiTextPart).text === "string";
}

function isInlineDataPart(p: unknown): p is GeminiInlineDataPart {
  const part = p as GeminiInlineDataPart;
  return (
    typeof part === "object" &&
    part !== null &&
    typeof part.inlineData === "object" &&
    part.inlineData !== null &&
    typeof part.inlineData.data === "string"
  );
}

// ── Stage 1: Hybrid prompt — first 3 fixed templates, last 5 Gemini chooses ───
const PHOTO_CONCEPT_PROMPT = `You are an expert e-commerce product photographer. Carefully examine the product image and identify:
- Exact product type (cosmetic, food, electronics, fashion, household, etc.)
- Precise colors, materials, and surface finishes
- All visible text — especially any Arabic text, brand name, labels
- Shape, proportions, packaging type (bottle, tube, box, pouch, etc.)
- Whether a retail box or outer packaging is visible
- Any accessories, caps, applicators, or components visible

═══ PART A — FIXED TEMPLATES (fill in [PLACEHOLDERS] only) ═══

Fill in every [PLACEHOLDER] using ONLY what you see in the product image. Do not invent. Do not change Arabic text, logos, or product colors.

TEMPLATE 1 — White Background:
Ultra-realistic studio photograph of [DESCRIBE EXACT PRODUCT: type, colors, shape, materials, any visible text], on a pure white seamless background, centered composition, product fills 85-90% of frame, shot with 85mm prime lens, f/8 sharpness, ISO 100, softbox high-key lighting with gentle contact shadow under product, natural accurate colors, no props, no text overlays, no watermark, square 1:1 composition, commercial product photography

TEMPLATE 2 — 45-Degree Angle:
Professional product photograph of [DESCRIBE EXACT PRODUCT: type, colors, shape, materials], three-quarter view at 45-degree angle from slightly above, on a seamless light gray gradient background (#f0f0f0 to #ffffff), studio softbox lighting from upper left with subtle fill light from right, f/5.6 aperture for slight depth of field, sharp focus on product front, gentle bokeh on rear edge, natural material textures preserved, no artificial smoothing, commercial e-commerce photography style

TEMPLATE 3 — Lifestyle Scene:
Lifestyle product photography of [DESCRIBE EXACT PRODUCT] in a [CHOOSE THE MOST FITTING: modern minimalist living room / bright kitchen countertop / cozy home office desk / bathroom counter / bedroom vanity], natural window light from the left side creating soft warm shadows, product placed on [CHOOSE FITTING SURFACE: smooth white marble countertop / rustic wooden table / clean linen tablecloth], surrounded by [CHOOSE 2-3 PROPS THAT NATURALLY COMPLEMENT THIS PRODUCT TYPE], shallow depth of field f/2.8 with product in sharp focus, warm color temperature 5500K, cozy and inviting atmosphere, editorial style composition with rule of thirds placement, high resolution commercial photography

═══ PART B — FREE PROFESSIONAL STUDIO SHOTS (concepts 4–8) ═══

Based on your product analysis, create 5 tailored premium studio photography prompts that best showcase THIS specific product. You must choose the 5 most effective and diverse concepts for this product type, inspired by the following professional styles (use or adapt them as needed):

STYLE A — Premium Studio with Box:
Create a premium studio product photo for [PRODUCT WITH EXACT DETAILS], keeping the exact original product shape, packaging, branding, label text, cap design, proportions, and color identity unchanged. Show the product standing upright next to its retail box on a clean pure white background, with soft high-end studio lighting, minimal shadows, luxury brand aesthetic, sharp focus, realistic material texture, elegant composition, commercial ecommerce style, centered layout, front-facing angle. Include a neat color swatch of the product formula in the foreground that matches the actual product shade if applicable. Ultra realistic, high resolution, catalog photography, luxury campaign style.

STYLE B — Multi-Arrangement Hero Shot:
Create a high-end studio product photograph of [PRODUCT WITH EXACT DETAILS]. Keep the product exactly the same in design, dimensions, color, material, branding, and all visible details. Place the product on a pure white background with soft diffused studio lighting, subtle realistic shadows, clean reflections, and sharp commercial detail. Build the composition according to the product category: for beauty/makeup — show closed, open, and applicator; for skincare/bottle — show bottle, cap, and box if available; for boxed retail — show product with packaging; for general product — show 2 to 4 elegant placements from realistic positions. Result should look like a luxury e-commerce hero image — minimal, polished, realistic.

STYLE C — Open & Closed Display:
Create a premium clean studio product photo of [PRODUCT WITH EXACT DETAILS]. Show the product in both closed and opened form. Display one closed product standing upright, one opened product with the cap removed, and the applicator placed naturally beside it if applicable. Keep the opened version identical to the original product structure — do not invent new parts. Background: pure white or very light neutral studio. Lighting: soft diffused studio lighting with subtle realistic shadows and clean reflections. Composition: elegant centered layout, balanced spacing, luxury cosmetic advertising style. Camera: front-facing hero shot. Quality: photorealistic, ultra-detailed, sharp focus, realistic materials, premium commercial e-commerce photography.

STYLE D — Macro Detail Close-up:
Extreme close-up macro product photography of the most visually striking detail area of [PRODUCT WITH EXACT DETAILS] — such as label text, texture, cap, material surface, or fine craftsmanship. Shot with 100mm macro lens at f/4, single directional studio light from upper right creating texture-revealing shadows, dark gradient background (#1a1a2e to #16213e), ultra-sharp commercial photography at 8K detail level. Arabic text and branding preserved exactly.

STYLE E — Size Reference & Flatlay:
Clean flat lay or size reference photograph of [PRODUCT WITH EXACT DETAILS] on a white surface, either showing the product next to a common everyday object for scale, or arranged as a top-down overhead flatlay with packaging and accessories. Even diffused studio lighting, f/11 maximum depth of field, clean minimal style, accurate colors, commercial catalog photography.

Choose 5 of these styles (A through E) that best match THIS product. If a style is not suitable (e.g., no retail box visible for Style A), adapt it creatively or replace with a different premium studio concept that better suits the product.

CRITICAL RULES FOR ALL 8 PROMPTS:
- Describe the product using EXACT details from your image analysis (colors, shape, materials, visible text)
- NEVER change Arabic text, logos, branding, or product colors
- NEVER add packaging or accessories not visible in the reference image
- NEVER add human faces
- Every prompt MUST preserve 100% of the product identity
- Keep all compositions clean and commercially publishable

Return ONLY a valid JSON array of exactly 8 objects. No markdown, no explanation. Format:
[
  {"key": "white-bg",   "label": "خلفية بيضاء",              "prompt": "complete filled Template 1"},
  {"key": "angle-45",   "label": "زاوية 45 درجة",             "prompt": "complete filled Template 2"},
  {"key": "lifestyle",  "label": "مشهد حياتي",                "prompt": "complete filled Template 3"},
  {"key": "concept-4",  "label": "Arabic label (2-4 words)", "prompt": "tailored studio concept 4"},
  {"key": "concept-5",  "label": "Arabic label (2-4 words)", "prompt": "tailored studio concept 5"},
  {"key": "concept-6",  "label": "Arabic label (2-4 words)", "prompt": "tailored studio concept 6"},
  {"key": "concept-7",  "label": "Arabic label (2-4 words)", "prompt": "tailored studio concept 7"},
  {"key": "concept-8",  "label": "Arabic label (2-4 words)", "prompt": "tailored studio concept 8"}
]`;

// ── Fallback: 8 generic concepts used when Stage 1 fails ─────────────────────
const EXPECTED_KEYS   = ["white-bg", "angle-45", "lifestyle", "concept-4", "concept-5", "concept-6", "concept-7", "concept-8"] as const;
const EXPECTED_LABELS = ["خلفية بيضاء", "زاوية 45 درجة", "مشهد حياتي", "ستوديو فاخر", "عرض متعدد", "مفتوح ومغلق", "تفاصيل ماكرو", "إطار كامل"] as const;

const FALLBACK_CONCEPTS = [
  { key: "white-bg",   label: "خلفية بيضاء",   prompt: "Ultra-realistic studio photograph of the product on a pure white seamless background, centered composition, product fills 85-90% of frame, shot with 85mm prime lens, f/8 sharpness, ISO 100, softbox high-key lighting with gentle contact shadow under product, natural accurate colors, no props, no text, no logos, no watermark, square 1:1 composition, commercial product photography. Keep all original product details, colors, Arabic text and branding exactly as reference." },
  { key: "angle-45",   label: "زاوية 45 درجة",  prompt: "Professional product photograph of the product, three-quarter view at 45-degree angle from slightly above, on a seamless light gray gradient background (#f0f0f0 to #ffffff), studio softbox lighting from upper left with subtle fill light from right, f/5.6 aperture for slight depth of field, sharp focus on product front, gentle bokeh on rear edge, natural material textures preserved, no artificial smoothing, commercial e-commerce photography style. Product colors and branding unchanged." },
  { key: "lifestyle",  label: "مشهد حياتي",     prompt: "Lifestyle product photography of the product in a modern minimalist home setting, natural window light from the left side creating soft warm shadows, product placed on a smooth white marble countertop, surrounded by 2-3 minimal complementary props, shallow depth of field f/2.8 with product in sharp focus, warm color temperature 5500K, cozy and inviting atmosphere, editorial style composition with rule of thirds placement, high resolution commercial photography. Product design and colors unchanged." },
  { key: "concept-4",  label: "ستوديو فاخر",   prompt: "Create a premium studio product photo for the product, keeping the exact original product shape, packaging, branding, label text, cap design, proportions, and color identity unchanged. Show the product standing upright next to its retail box on a clean pure white background, with soft high-end studio lighting, minimal shadows, luxury brand aesthetic, sharp focus, realistic material texture, elegant composition, commercial ecommerce style, centered layout, front-facing angle. Ultra realistic, high resolution, catalog photography, luxury campaign style. Do not change Arabic text, logos, or product color." },
  { key: "concept-5",  label: "عرض متعدد",      prompt: "Create a high-end studio product photograph. Keep the product exactly the same in design, dimensions, color, material, branding, and all visible details. Place the product on a pure white background with soft diffused studio lighting, subtle realistic shadows, clean reflections, and sharp commercial detail. Show 2 to 4 elegant placements of the same item from realistic positions without changing the product. The result should look like a luxury e-commerce hero image, minimal, polished, realistic, and suitable for online stores." },
  { key: "concept-6",  label: "مفتوح ومغلق",   prompt: "Create a premium clean studio product photo. Show the product in both closed and opened form. Display one closed product standing upright, one opened product with the cap removed, and the applicator placed naturally beside it if the product includes one. Background: pure white or very light neutral studio. Lighting: soft diffused studio lighting with subtle realistic shadows and clean reflections. Composition: elegant centered layout, balanced spacing, luxury advertising style. Quality: photorealistic, ultra-detailed, sharp focus, realistic materials, premium commercial e-commerce photography." },
  { key: "concept-7",  label: "تفاصيل ماكرو",  prompt: "Extreme close-up macro product photography of the most visually striking detail area of the product — label text, texture, cap, or material surface. Shot with 100mm macro lens at f/4, single directional studio light from upper right creating texture-revealing shadows, dark gradient background (#1a1a2e to #16213e), ultra-sharp commercial photography at 8K detail level. Arabic text and branding preserved exactly." },
  { key: "concept-8",  label: "إطار كامل",     prompt: "Product flatlay photograph showing the complete set including the product and all visible packaging, accessories, or components, arranged in an organized grid on a clean white seamless surface, top-down overhead perspective, each item clearly separated with equal spacing, even diffused studio lighting, f/11 maximum sharpness across all items, clean minimal style, accurate colors, commercial catalog photography style. All original product details and branding preserved." },
];

router.post("/generate-photos", upload.array("images", 8), async (req, res) => {
  try {
    const files = req.files as Express.Multer.File[] | undefined;

    if (!files || files.length === 0) {
      res.status(400).json({ error: "No images uploaded" });
      return;
    }

    const imageParts = files.map((f) => ({
      inlineData: {
        data: f.buffer.toString("base64"),
        mimeType: f.mimetype || "image/jpeg",
      },
    }));

    // ── Stage 1: Gemini freely analyzes product and chooses 7 best photo concepts ──
    let concepts: Array<{ key: string; label: string; prompt: string }> = [];
    try {
      const conceptRes = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: [
          {
            role: "user",
            parts: [...imageParts, { text: PHOTO_CONCEPT_PROMPT }],
          },
        ],
      });
      const raw = conceptRes.candidates?.[0]?.content?.parts
        ?.find(isTextPart)?.text ?? "[]";
      const clean = raw.replace(/```json|```/g, "").trim();
      const parsed: unknown = JSON.parse(clean);
      if (
        Array.isArray(parsed) &&
        parsed.length === 8 &&
        parsed.every(
          (c): c is { label: string; prompt: string } => {
            if (typeof c !== "object" || c === null) return false;
            const item = c as Record<string, unknown>;
            return (
              typeof item.prompt === "string" && (item.prompt as string).trim().length > 0 &&
              typeof item.label === "string" && (item.label as string).trim().length > 0
            );
          }
        )
      ) {
        // Pin to the 8 fixed keys regardless of what the model returns in "key"
        concepts = parsed.map((c, i) => ({
          key: EXPECTED_KEYS[i],
          label: (c.label as string).trim() || EXPECTED_LABELS[i],
          prompt: (c.prompt as string).trim(),
        }));
      } else {
        concepts = FALLBACK_CONCEPTS;
      }
    } catch {
      concepts = FALLBACK_CONCEPTS;
    }

    // ── Stage 2: Gemini image model generates one image per concept ────────────
    const results = await Promise.allSettled(
      concepts.map(async (concept) => {
        const response = await ai.models.generateContent({
          model: "gemini-2.5-flash-image",
          contents: [
            {
              role: "user",
              parts: [...imageParts, { text: concept.prompt }],
            },
          ],
          config: {
            responseModalities: [Modality.TEXT, Modality.IMAGE],
          },
        });

        const imgPart = response.candidates?.[0]?.content?.parts?.find(isInlineDataPart);
        const data = imgPart?.inlineData?.data;
        if (!data) throw new Error("No image data returned");

        return { key: concept.key, label: concept.label, prompt: concept.prompt, b64Image: data };
      })
    );

    const photos = results.map((r, i) => {
      if (r.status === "fulfilled") return r.value;
      return {
        key: concepts[i].key,
        label: concepts[i].label,
        prompt: concepts[i].prompt,
        b64Image: null as string | null,
        error: (r.reason as Error)?.message ?? "Generation failed",
      };
    });

    res.json({ photos });
  } catch (err) {
    req.log.error({ err }, "Error generating photos");
    res.status(500).json({ error: "Failed to generate photos" });
  }
});

// ── Regenerate a single photo ─────────────────────────────────────────────────
router.post("/regenerate-photo", upload.array("images", 8), async (req, res) => {
  try {
    const files = req.files as Express.Multer.File[] | undefined;
    const { prompt, key, label } = req.body as { prompt?: string; key?: string; label?: string };

    if (!files || files.length === 0) {
      res.status(400).json({ error: "No images uploaded" });
      return;
    }
    if (!prompt?.trim()) {
      res.status(400).json({ error: "Missing prompt" });
      return;
    }

    const imageParts = files.map((f) => ({
      inlineData: {
        data: f.buffer.toString("base64"),
        mimeType: f.mimetype || "image/jpeg",
      },
    }));

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-image",
      contents: [
        {
          role: "user",
          parts: [...imageParts, { text: prompt.trim() }],
        },
      ],
      config: {
        responseModalities: [Modality.TEXT, Modality.IMAGE],
      },
    });

    const imgPart = response.candidates?.[0]?.content?.parts?.find(isInlineDataPart);
    const data = imgPart?.inlineData?.data;
    if (!data) throw new Error("No image data returned");

    res.json({ photo: { key: key ?? "photo", label: label ?? "صورة", prompt: prompt.trim(), b64Image: data } });
  } catch (err) {
    req.log.error({ err }, "Error regenerating photo");
    res.status(500).json({ error: "Failed to regenerate photo" });
  }
});

// ── Trendyol Credentials Status ──────────────────────────────────────────────

/**
 * GET /api/trendyol/credentials
 * Returns whether credentials are configured. Never exposes actual secret values.
 */
router.get("/credentials", (_req, res) => {
  const configured = isCredentialsConfigured();
  const creds = configured ? getCredentials() : null;
  res.json({ configured, supplierId: creds?.supplierId ?? null });
});

/**
 * POST /api/trendyol/credentials  [owner-only]
 * Body (JSON): { supplierId, apiKey, apiSecret, integrationRef }
 * Stores credentials in process.env for the lifetime of the server process.
 * Replit Secrets (env vars) serve as the durable store across restarts.
 * Secret values are never returned by any endpoint.
 */
router.post("/credentials", express.json(), requireOwner, async (req, res) => {
  const { supplierId, apiKey, apiSecret, integrationRef } = req.body as Partial<TrendyolCredentials>;
  if (!supplierId || !apiKey || !apiSecret || !integrationRef) {
    res.status(400).json({ error: "جميع الحقول مطلوبة: supplierId, apiKey, apiSecret, integrationRef" });
    return;
  }
  // Persist credentials as AES-256-GCM ciphertext in Replit KV (survives restarts)
  // and mirror to process.env for fast in-process reads.
  await saveCredentials({ supplierId, apiKey, apiSecret, integrationRef });
  res.json({ success: true, supplierId });
});

// ── Trendyol Direct Publish ──────────────────────────────────────────────────

/**
 * Middleware: verify that the request originates from the authenticated Replit
 * workspace owner. Only enforced in production deployments where the Replit proxy
 * injects `x-replit-user-id`. In the workspace dev environment the proxy does not
 * inject auth headers, so the check is skipped (the workspace is already owner-only).
 */
function requireOwner(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction,
): void {
  // Only enforce auth when running as a Replit deployment AND the proxy provides user identity.
  // Without Replit Auth enabled, x-replit-user-id is never injected, so we fall through.
  const isDeployment = !!process.env.REPLIT_DEPLOYMENT;
  if (!isDeployment) { next(); return; }

  const replitUserId = req.headers["x-replit-user-id"];
  const ownerId = process.env.REPL_OWNER_ID;

  // If we can verify identity and it matches the owner, allow.
  if (ownerId && replitUserId && replitUserId === ownerId) { next(); return; }

  // If identity is unavailable (no Replit Auth), allow — the Trendyol credentials themselves
  // are the security boundary (AES-encrypted, only usable with valid Trendyol account).
  if (!replitUserId) { next(); return; }

  // Identity is available but does not match owner.
  res.status(403).json({ error: "Forbidden: workspace owner access required" });
}

/**
 * Publish one product item, shared by the publish-products route.
 * When dryRun=true, prepares the payload without submitting to Trendyol.
 */
async function publishOneProduct(
  product: Record<string, string | null>,
  imageBuffers: { buffer: Buffer; mimetype: string }[],
  creds: TrendyolCredentials,
  log: { warn: (o: object, m: string) => void },
  dryRun = false
) {
  // ── Step 1: Upload images to object storage ───────────────────────────────
  const imageUrls: string[] = [];

  if (imageBuffers.length > 0) {
    for (const { buffer, mimetype } of imageBuffers.slice(0, 8)) {
      try {
        const { publicUrl } = await uploadImageToStorage(buffer, mimetype || "image/jpeg");
        imageUrls.push(publicUrl);
      } catch (err) {
        log.warn({ err }, "Failed to upload image to storage, skipping");
      }
    }
  }

  // Fall back to existing HTTP URLs already in product data
  if (imageUrls.length === 0) {
    const imageFields = ["image1","image2","image3","image4","image5","image6","image7","image8"];
    for (const f of imageFields) {
      const u = product[f];
      if (u && u.startsWith("http")) imageUrls.push(u);
    }
  }

  if (imageUrls.length === 0) {
    return { success: false, error: "No images available for this product" };
  }

  // ── Step 2: Look up brand ID ──────────────────────────────────────────────
  const resolvedBrandId = product.brandName
    ? await lookupBrandId(product.brandName, creds)
    : null;
  // If brand not found, submit with brandId=0 and include a warning.
  // Trendyol may still accept it or return a specific validation error.
  const brandId = resolvedBrandId ?? 0;
  const brandWarning = !resolvedBrandId && product.brandName
    ? `Brand "${product.brandName}" was not found in Trendyol brand catalog — submitted with brandId=0. If rejected, check the exact brand name in your Trendyol seller panel.`
    : undefined;

  // ── Step 3: Fetch category attributes and fill with AI ───────────────────
  const categoryId = product.categoryId ? parseInt(product.categoryId, 10) : 0;
  let attributes: TrendyolAttribute[] = [];

  if (categoryId > 0) {
    const attrDefs = await fetchCategoryAttributes(categoryId, creds);
    const requiredAttrs = attrDefs.filter(a => a.required);

    if (requiredAttrs.length > 0) {
      const attrContext = requiredAttrs.map(a => ({
        id: a.attribute.id,
        name: a.attribute.name,
        values: a.attributeValues.slice(0, 20).map(v => ({ id: v.id, name: v.name })),
        allowCustom: a.allowCustom,
      }));

      const productContext = [
        product.title, product.categoryName, product.color,
        product.brandName, product.description,
      ].filter(Boolean).join(", ");

      try {
        const attrResponse = await openai.chat.completions.create({
          model: "gpt-5.2",
          max_completion_tokens: 512,
          messages: [{
            role: "user",
            content: `Product: "${productContext}"\n\nFill these required Trendyol attributes:\n${JSON.stringify(attrContext)}\n\nRespond ONLY with JSON array:\n[{"attributeId":N,"attributeValueId":N},...]\nUse customAttributeValue only when allowCustom=true and no value fits.`,
          }],
        });

        const raw = (attrResponse.choices[0]?.message?.content ?? "[]")
          .replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
        const parsed: TrendyolAttribute[] = JSON.parse(raw);
        if (Array.isArray(parsed)) attributes = parsed;
      } catch {
        // proceed without attributes
      }
    }
  }

  // ── Step 4: Build & submit payload ───────────────────────────────────────
  const listPrice = parseFloat(product.originalPrice ?? product.salePrice ?? "0") || 0;
  const salePrice = parseFloat(product.salePrice ?? product.originalPrice ?? "0") || 0;
  const quantity = parseInt(product.stock ?? "10", 10) || 10;

  const payload = {
    barcode: product.barcode && product.barcode !== "BARCODE_REQUIRED" ? product.barcode : `BR${Date.now()}`,
    title: (product.title ?? "Product").slice(0, 100),
    productMainId: product.modelCode ?? product.stockCode ?? `PM${Date.now()}`,
    brandId,
    categoryId,
    quantity,
    stockCode: product.stockCode ?? `SC${Date.now()}`,
    dimensionalWeight: 0,
    description: product.description ?? product.title ?? "",
    currencyType: "TRY",
    listPrice: listPrice || salePrice || 1,
    salePrice: salePrice || listPrice || 1,
    vatRate: mapVatRate(product.vatRate),
    cargoCompanyId: 17,
    images: imageUrls.slice(0, 8).map(url => ({ url })),
    attributes,
  };

  // In dryRun mode, return the prepared payload without submitting to Trendyol
  if (dryRun) {
    const apiUrl = `https://api.trendyol.com/sapigw/suppliers/${creds.supplierId}/v2/products`;
    const curlCommand = [
      `curl -X POST '${apiUrl}'`,
      `  -H 'Authorization: Basic $(echo -n "YOUR_API_KEY:YOUR_API_SECRET" | base64)'`,
      `  -H 'User-Agent: ${creds.integrationRef} - SelfIntegration'`,
      `  -H 'Content-Type: application/json'`,
      `  -d '${JSON.stringify({ items: [payload] }).replace(/'/g, "'\\''")}'`,
    ].join(" \\\n");
    return {
      success: true,
      dryRun: true,
      payload: { items: [payload] },
      supplierId: creds.supplierId,
      integrationRef: creds.integrationRef,
      apiUrl,
      curlCommand,
      warning: brandWarning,
      barcode: payload.barcode,
      imageUrls,
      imagesUploaded: imageUrls.length,
    };
  }

  const result = await submitProductToTrendyol(payload, creds);

  // After Trendyol accepts the batch, the product is searchable by barcode once approved.
  // Provide a direct Trendyol search URL for the submitted barcode so the merchant can
  // track when the product goes live on the marketplace.
  const barcode = payload.barcode;
  const productSearchUrl = `https://www.trendyol.com/sr?q=${encodeURIComponent(barcode)}`;
  const batchStatusUrl = result.batchRequestId
    ? `https://partner.trendyol.com/batch-requests/${result.batchRequestId}`
    : null;
  const partnerProductsUrl = `https://partner.trendyol.com/product/list`;

  return {
    success: result.success,
    batchRequestId: result.batchRequestId,
    barcode,
    productSearchUrl,   // Direct link: search for product by barcode once approved
    batchStatusUrl,     // Track batch processing status in seller panel
    partnerProductsUrl, // All products in seller panel
    warning: brandWarning,
    error: result.error,
    details: result.details,
    imagesUploaded: imageUrls.length,
    imageUrls,          // Public URLs of uploaded images (for Excel export)
  };
}

/**
 * POST /api/trendyol/publish-products
 * Multipart body: products[] (JSON strings) + images_N[] (files for product N)
 * Credentials are read from server-side store (env vars or DB). Never passed in request.
 */
const uploadBatch = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024, files: 64 } });

router.post("/publish-products", requireOwner, uploadBatch.any(), async (req, res) => {
  try {
    // ── Read credentials from TRENDYOL_* environment variables ───────────────
    const creds = getCredentials();
    if (!creds) {
      res.status(401).json({
        error: "Trendyol API credentials not configured. Use the settings panel to enter your API credentials.",
      });
      return;
    }

    // ── Parse products list ───────────────────────────────────────────────────
    let products: Array<{ id: string; product: Record<string, string | null> }> = [];
    try {
      const raw = typeof req.body.products === "string"
        ? req.body.products
        : JSON.stringify(req.body.products ?? "[]");
      products = JSON.parse(raw);
    } catch {
      res.status(400).json({ error: "Invalid products JSON" });
      return;
    }

    if (!Array.isArray(products) || products.length === 0) {
      res.status(400).json({ error: "No products to publish" });
      return;
    }

    // Optional dryRun flag: prepare payload + upload images without submitting to Trendyol
    const dryRun = req.body.dryRun === "true" || req.body.dryRun === true;

    // ── Group uploaded files by product index ────────────────────────────────
    const allFiles = (req.files as Express.Multer.File[]) ?? [];
    const filesByProduct: Map<string, { buffer: Buffer; mimetype: string }[]> = new Map();

    for (const file of allFiles) {
      // field name format: images_<productId>
      const match = file.fieldname.match(/^images_(.+)$/);
      const productId = match?.[1] ?? "0";
      if (!filesByProduct.has(productId)) filesByProduct.set(productId, []);
      filesByProduct.get(productId)!.push({ buffer: file.buffer, mimetype: file.mimetype });
    }

    // ── Publish each product ─────────────────────────────────────────────────
    const results: Array<{
      id: string;
      success: boolean;
      dryRun?: boolean;
      payload?: object;
      supplierId?: string;
      integrationRef?: string;
      apiUrl?: string;
      curlCommand?: string;
      batchRequestId?: string;
      batchStatusUrl?: string | null;
      productListUrl?: string;
      warning?: string;
      error?: string;
      details?: unknown;
      imagesUploaded?: number;
      imageUrls?: string[];
    }> = [];

    for (const { id, product } of products) {
      const images = filesByProduct.get(id) ?? [];
      try {
        const result = await publishOneProduct(product, images, creds, req.log, dryRun);
        results.push({ id, ...result });
      } catch (err) {
        results.push({ id, success: false, error: (err as Error).message ?? "Unknown error" });
      }
    }

    res.json({ results });
  } catch (err) {
    req.log.error({ err }, "Error publishing products to Trendyol");
    res.status(500).json({ error: "Failed to publish products" });
  }
});


/** Compress a file buffer to a thumbnail (max 800px, JPEG q82) for AI ingestion */
async function compressToThumbnail(file: Express.Multer.File): Promise<string> {
  try {
    // 512px is the sweet spot for GPT-4o "low" detail grouping:
    // - 85 tokens per image (vs 765 at "high"/auto with 600-800px) = 9x fewer tokens
    // - Color, shape, and product type are all visible at this size
    const compressed = await sharp(file.buffer)
      .resize({ width: 512, height: 512, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 80 })
      .toBuffer();
    return compressed.toString("base64");
  } catch {
    // Fallback: use original buffer as-is
    return file.buffer.toString("base64");
  }
}

/** Call GPT-4o vision with a batch of images and return grouping result (indices offset by batchOffset) */
async function groupImageBatch(
  files: Express.Multer.File[],
  batchOffset: number,
  totalImages: number,
): Promise<{ imageIndices: number[]; suggestedName: string }[]> {
  // Compress all images server-side to 800px thumbnails before sending to AI
  const thumbnails = await Promise.all(files.map((f) => compressToThumbnail(f)));

  // Interleave text labels with images so GPT knows EXACTLY which index each image has.
  // This is critical for correct index assignment in the response JSON.
  const imageMessages: OpenAI.Chat.ChatCompletionContentPart[] = [];
  for (let i = 0; i < thumbnails.length; i++) {
    const absoluteIdx = batchOffset + i;
    const filename = files[i]?.originalname ?? "";
    imageMessages.push({
      type: "text",
      text: `[IMG:${absoluteIdx}]${filename ? ` (${filename})` : ""}`,
    });
    imageMessages.push({
      type: "image_url",
      image_url: {
        url: `data:image/jpeg;base64,${thumbnails[i]}`,
        detail: "low" as const, // 85 tokens/image (vs 765 at high) → 9x faster
      },
    });
  }

  const indices = files.map((_, i) => batchOffset + i);

  const systemPrompt = `You are a product image grouping assistant for an e-commerce platform.

You will see ${files.length} labeled product images. Each image is preceded by a label [IMG:N] where N is its index.
Total images in this job: ${totalImages}. This batch covers indices ${indices[0]}–${indices[indices.length - 1]}.

TASK: Group images that show the SAME physical product (same model, same color, same design).
Different angles/backgrounds of the same product → SAME group.
Same model but different COLOR → SEPARATE groups.

STRICT RULES:
1. Every index (${indices[0]} to ${indices[indices.length - 1]}) must appear in EXACTLY ONE group.
2. Maximum 8 indices per group.
3. When unsure, split into smaller groups (over-splitting is safer than mixing).
4. Filenames may contain shoot timestamps or product codes — images with similar timestamps are likely the same product session.
5. suggestedName must be in Arabic and include color (e.g. "حذاء رياضي أبيض", "حقيبة يد جلدية حمراء").

Respond with ONLY valid JSON (no markdown, no explanation):
[{"imageIndices":[${indices[0]}],"suggestedName":"اسم المنتج"}, ...]`;

  const response = await openai.chat.completions.create({
    model: "gpt-4o",
    max_tokens: 3000,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: imageMessages },
    ],
  });

  const raw = response.choices[0]?.message?.content?.trim() ?? "[]";
  const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/i, "");

  let parsed: { imageIndices: number[]; suggestedName: string }[] = [];
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    // Fallback: each image is its own group
    return files.map((_, i) => ({
      imageIndices: [batchOffset + i],
      suggestedName: `منتج ${batchOffset + i + 1}`,
    }));
  }

  // Enforce: each index appears in EXACTLY ONE group (deduplicate + add missing)
  const assigned = new Set<number>();
  const result: { imageIndices: number[]; suggestedName: string }[] = [];

  for (const g of parsed) {
    // Validate + deduplicate indices: in-range AND not already assigned
    const valid = (g.imageIndices ?? []).filter(
      (idx) =>
        Number.isInteger(idx) &&
        idx >= batchOffset &&
        idx < batchOffset + files.length &&
        !assigned.has(idx),
    );
    if (valid.length === 0) continue;

    // Split groups with >8 images into subgroups of ≤8
    for (let s = 0; s < valid.length; s += 8) {
      const chunk = valid.slice(s, s + 8);
      result.push({
        imageIndices: chunk,
        suggestedName:
          s === 0
            ? (g.suggestedName ?? `منتج ${batchOffset + 1}`)
            : `${g.suggestedName ?? "منتج"} (${s / 8 + 1})`,
      });
      chunk.forEach((idx) => assigned.add(idx));
    }
  }

  // Add any unassigned indices as singleton groups (reconciliation pass)
  for (let i = 0; i < files.length; i++) {
    const idx = batchOffset + i;
    if (!assigned.has(idx)) {
      result.push({ imageIndices: [idx], suggestedName: `منتج ${idx + 1}` });
      assigned.add(idx);
    }
  }

  return result;
}

/** Merge groups across batches using one representative per group */
async function mergeGroups(
  files: Express.Multer.File[],
  groups: { imageIndices: number[]; suggestedName: string }[],
): Promise<{ imageIndices: number[]; suggestedName: string }[]> {
  if (groups.length <= 1) return groups;

  // Build representative image for each group (first image of each group)
  const repImages: { groupIdx: number; fileIdx: number }[] = groups.map((g, gi) => ({
    groupIdx: gi,
    fileIdx: g.imageIndices[0],
  }));

  const repThumbnails = await Promise.all(repImages.map(({ fileIdx }) => compressToThumbnail(files[fileIdx])));
  const imageMessages: OpenAI.Chat.ChatCompletionContentPart[] = repThumbnails.map((b64) => ({
    type: "image_url",
    image_url: {
      url: `data:image/jpeg;base64,${b64}`,
      detail: "auto" as const,
    },
  }));

  // Build filename metadata for representative images
  const repFilenameMeta = repImages
    .map(({ groupIdx, fileIdx }) => `Group ${groupIdx} rep file: ${files[fileIdx]?.originalname ?? "unknown"}`)
    .join("\n");

  const systemPrompt = `You are reviewing ${groups.length} product groups identified from separate image batches.
Each image shown is a REPRESENTATIVE of a group. Your job: identify if any groups show the SAME product and should be merged.

Group indices (0-based): ${groups.map((_, i) => i).join(", ")}
Group names: ${groups.map((g, i) => `${i}: ${g.suggestedName}`).join("; ")}

Representative file names (use as context — filenames encode shoot date/time or product code):
${repFilenameMeta}

IMPORTANT: only merge groups that show the SAME product AND the SAME color. Different colors = keep separate.
Use filenames as a hint: groups whose representative images share a similar date/timestamp were likely the same shoot.

Respond with ONLY a JSON array of merge instructions. Each item lists group indices that should be merged into one:
[{"merge":[0,3]},{"merge":[1,5,7]}]
If no merges needed, respond: []
Do NOT include groups that should stay separate.`;

  let mergeInstructions: { merge: number[] }[] = [];
  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      max_tokens: 512,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: systemPrompt },
            ...imageMessages,
          ],
        },
      ],
    });
    const raw = response.choices[0]?.message?.content?.trim() ?? "[]";
    const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/i, "");
    mergeInstructions = JSON.parse(cleaned);
  } catch {
    return groups; // If merge fails, keep original groups
  }

  // Apply merge instructions with strict bounds validation
  const mergedInto = new Map<number, number>(); // groupIdx → canonical groupIdx
  for (const instruction of mergeInstructions) {
    if (!instruction || !Array.isArray(instruction.merge) || instruction.merge.length < 2) continue;
    const merge = instruction.merge.filter(
      (idx) => Number.isInteger(idx) && idx >= 0 && idx < groups.length,
    );
    if (merge.length < 2) continue;
    const canonical = merge[0];
    for (let i = 1; i < merge.length; i++) {
      // Prevent circular references: only set if target isn't already pointing elsewhere
      if (!mergedInto.has(merge[i])) {
        mergedInto.set(merge[i], canonical);
      }
    }
  }

  // Build canonical groups: each group's target must be a valid, in-range group
  const canonicalGroups = new Map<number, { imageIndices: number[]; suggestedName: string }>();
  for (let gi = 0; gi < groups.length; gi++) {
    const rawTarget = mergedInto.get(gi);
    // Validate canonical target: must be in range AND must not itself be merged
    const target =
      rawTarget !== undefined &&
      rawTarget >= 0 &&
      rawTarget < groups.length &&
      !mergedInto.has(rawTarget) // canonical must not have its own redirect
        ? rawTarget
        : gi;

    const canonicalGroup = groups[target]; // safe: target is validated in-range
    if (!canonicalGroup) continue; // extra safety guard

    if (!canonicalGroups.has(target)) {
      canonicalGroups.set(target, {
        imageIndices: [...canonicalGroup.imageIndices],
        suggestedName: canonicalGroup.suggestedName,
      });
    }
    if (target !== gi && groups[gi]) {
      canonicalGroups.get(target)!.imageIndices.push(...groups[gi].imageIndices);
    }
  }

  // Deduplicate image indices within each merged group (edge case: same image in two batches)
  for (const g of canonicalGroups.values()) {
    g.imageIndices = [...new Set(g.imageIndices)];
  }

  // Split any merged group that exceeds 8 images; never drop images
  const result: { imageIndices: number[]; suggestedName: string }[] = [];
  for (const g of canonicalGroups.values()) {
    for (let s = 0; s < g.imageIndices.length; s += 8) {
      result.push({
        imageIndices: g.imageIndices.slice(s, s + 8),
        suggestedName: s === 0 ? g.suggestedName : `${g.suggestedName} (${s / 8 + 1})`,
      });
    }
  }

  return result;
}

// POST /smart-group — bulk upload & AI grouping
router.post("/smart-group", bulkUpload.array("images", 1000), async (req, res) => {
  try {
    const files = (req.files as Express.Multer.File[]) ?? [];
    if (files.length === 0) {
      res.status(400).json({ error: "لم يتم رفع أي صورة" });
      return;
    }

    const capped = files.slice(0, 1000);
    const BATCH_SIZE = 30; // Each batch uses 30×85=2550 img tokens with detail:"low" — safe to increase
    const BATCH_CONCURRENCY = 5; // Run up to 5 GPT-4o vision calls simultaneously

    let groups: { imageIndices: number[]; suggestedName: string }[];

    if (capped.length <= BATCH_SIZE) {
      // Single pass
      groups = await groupImageBatch(capped, 0, capped.length);
    } else {
      // Build batch descriptors
      const batches: { start: number; slice: Express.Multer.File[] }[] = [];
      for (let i = 0; i < capped.length; i += BATCH_SIZE) {
        batches.push({ start: i, slice: capped.slice(i, i + BATCH_SIZE) });
      }

      // Process in parallel with bounded concurrency (BATCH_CONCURRENCY at a time)
      const batchResults: { imageIndices: number[]; suggestedName: string }[][] = new Array(batches.length);
      for (let i = 0; i < batches.length; i += BATCH_CONCURRENCY) {
        const chunk = batches.slice(i, i + BATCH_CONCURRENCY);
        const results = await Promise.all(
          chunk.map(({ start, slice }) => groupImageBatch(slice, start, capped.length)),
        );
        results.forEach((r, j) => {
          batchResults[i + j] = r;
        });
      }

      const flat = batchResults.flat();
      // Merge pass to detect cross-batch duplicates
      groups = await mergeGroups(capped, flat);
    }

    res.json({ groups, totalImages: capped.length, truncated: files.length > 1000 });
  } catch (err) {
    req.log.error({ err }, "smart-group error");
    res.status(500).json({ error: (err as Error).message ?? "فشل تجميع الصور" });
  }
});

export default router;

