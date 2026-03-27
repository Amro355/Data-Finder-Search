import { Router, type IRouter } from "express";
import multer from "multer";
import * as XLSX from "xlsx";
import OpenAI from "openai";
import { createRequire } from "module";
import { fileURLToPath } from "url";
import path from "path";

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const router: IRouter = Router();

const storage = multer.memoryStorage();
const upload = multer({ storage, limits: { fileSize: 50 * 1024 * 1024 } });

const openai = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
});

const ALLOWED_COLORS = [
  "أبيض", "أحمر", "أخضر", "أزرق", "أزرق داكن", "أسود", "أصفر",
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

    const categories: Category[] = [];

    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row || row.length === 0) continue;

      const id = idCol >= 0 ? String(row[idCol] || "").trim() : String(i);
      if (!id) continue;

      const levelValues = [l1Col, l2Col, l3Col, l4Col, l5Col].map((col) =>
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
      });
    }

    res.json({ categories, total: categories.length });
  } catch (err) {
    req.log.error({ err }, "Error parsing categories");
    res.status(500).json({ error: "Failed to parse category file" });
  }
});

router.post("/analyze", upload.array("images", 8), async (req, res) => {
  try {
    const files = req.files as Express.Multer.File[] | undefined;

    if (!files || files.length === 0) {
      res.status(400).json({ error: "No images uploaded" });
      return;
    }

    let categories: Category[] = [];
    if (req.body.categories) {
      try {
        categories = JSON.parse(req.body.categories);
      } catch {
        categories = [];
      }
    }

    const imageContents = files.map((file) => {
      const base64 = file.buffer.toString("base64");
      const mimeType = file.mimetype || "image/jpeg";
      return {
        type: "image_url" as const,
        image_url: {
          url: `data:${mimeType};base64,${base64}`,
          detail: "high" as const,
        },
      };
    });

    const categoriesContext =
      categories.length > 0
        ? `\n\nAvailable categories from the category tree file:\n${categories
            .slice(0, 200)
            .map(
              (c) =>
                `ID: ${c.id} | ${[c.level1, c.level2, c.level3, c.level4, c.level5]
                  .filter(Boolean)
                  .join(" > ")}`
            )
            .join("\n")}`
        : "";

    const systemPrompt = `أنت محرر بيانات منتجات متخصص في تجهيز بيانات للرفع على منصة Trendyol.
حلل الصور المرسلة لك واستخرج بيانات المنتج بدقة.
أجب بـ JSON فقط بدون أي نص إضافي.
الألوان المسموح بها: ${ALLOWED_COLORS.join("، ")}`;

    const userPrompt = `حلل هذا المنتج من الصور واستخرج البيانات التالية وأجب بـ JSON فقط:

{
  "barcode": "BARCODE_REQUIRED إذا لم يظهر الباركود واضحاً، أو الباركود الفعلي إذا ظهر",
  "modelCode": "رمز الموديل من العبوة أو أنشئ واحداً بصيغة BRAND-TYPE-COLOR-001",
  "brandName": "العلامة التجارية إذا ظهرت، أو null",
  "categoryId": "معرّف الفئة الأنسب من القائمة المتاحة، أو null",
  "categoryName": "اسم الفئة المختارة",
  "title": "عنوان المنتج بحد أقصى 100 حرف - وصفي واحترافي بدون كلمات دعائية",
  "description": "وصف تفصيلي يركز على المواصفات فقط بدون كلمات تسويقية",
  "originalPrice": null,
  "salePrice": null,
  "stock": null,
  "stockCode": null,
  "vatRate": "18",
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
  "countryOfOrigin": "بلد المنشأ إذا ظهر على العبوة، أو null",
  "manufacturerName": "اسم الشركة المصنعة إذا ظهر، أو null",
  "rgb": null,
  "usageInstructions": "طريقة الاستخدام إذا ظهرت، أو null",
  "ingredients": "المكونات إذا ظهرت، أو null",
  "webColor": "أقرب قيمة لون للويب من القائمة المسموح بها",
  "reviewNote": "ملاحظات مهمة مثل: الباركود غير ظاهر، الفئة تقريبية، اللون تقريبي"
}

قواعد مهمة:
- العنوان بحد أقصى 100 حرف، وصفي بدون كلمات مثل (أفضل، مذهل، مضمون 100%)
- اللون يجب أن يكون من هذه القائمة فقط: ${ALLOWED_COLORS.join("، ")}
- لا تخترع باركود أو بلد منشأ أو مكونات إذا لم تظهر
- إذا لم تكن الفئة مؤكدة اختر الأقرب واذكرها في reviewNote${categoriesContext}`;

    const response = await openai.chat.completions.create({
      model: "gpt-5.2",
      max_completion_tokens: 8192,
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

    if (!product.barcode) product.barcode = "BARCODE_REQUIRED";
    if (!product.vatRate) product.vatRate = "18";

    res.json({ product });
  } catch (err) {
    req.log.error({ err }, "Error analyzing product");
    res.status(500).json({ error: "Failed to analyze product images" });
  }
});

export default router;
