import React from "react";
import { ProductGroup, TrendyolProduct } from "@/types/trendyol";
import { Input } from "@/components/ui/input";

function getField(data: TrendyolProduct | undefined, key: string): string {
  if (!data) return "";
  return (data as Record<string, string | null | undefined>)[key] ?? "";
}

const ALLOWED_COLORS = [
  "أبيض", "أحمر", "أخضر", "أرجواني", "أزرق", "أزرق داكن", "أسود", "أصفر",
  "إيكرو", "البني", "اللون البيج", "برتقالي", "بورجوندي", "ذهبي اللون",
  "رمادي", "فضي اللون", "فيروزي", "كاكي", "متعدد الألوان", "معدني", "وردي"
];

const VAT_RATES = ["0", "15"];

const TRENDYOL_COLUMNS = [
  { key: 'barcode', label: 'الباركود', type: 'text' },
  { key: 'modelCode', label: 'رمز الموديل', type: 'text' },
  { key: 'brandName', label: 'علامة المنتج التجارية', type: 'text' },
  { key: 'categoryId', label: 'معرّف الفئة', type: 'text' },
  { key: 'categoryName', label: 'اسم الفئة (مرجعي)', type: 'text' },
  { key: 'title', label: 'العنوان', type: 'text' },
  { key: 'description', label: 'الوصف', type: 'text' },
  { key: 'originalPrice', label: 'السعر الأصلي', type: 'text' },
  { key: 'salePrice', label: 'سعر البيع (شامل ضريبة القيمة المضافة)', type: 'text' },
  { key: 'stock', label: 'المخزون', type: 'text' },
  { key: 'stockCode', label: 'رمز المخزون', type: 'text' },
  { key: 'vatRate', label: 'نسبة ضريبة القيمة المضافة', type: 'select', options: VAT_RATES },
  { key: 'image1', label: 'صورة 1', type: 'text' },
  { key: 'image2', label: 'صورة 2', type: 'text' },
  { key: 'image3', label: 'صورة 3', type: 'text' },
  { key: 'image4', label: 'صورة 4', type: 'text' },
  { key: 'image5', label: 'صورة 5', type: 'text' },
  { key: 'image6', label: 'صورة 6', type: 'text' },
  { key: 'image7', label: 'صورة 7', type: 'text' },
  { key: 'image8', label: 'صورة 8', type: 'text' },
  { key: 'shippingDeadline', label: 'المهلةالسابقةللشحن', type: 'text' },
  { key: 'color', label: 'اللون', type: 'select', options: ALLOWED_COLORS },
  { key: 'countryOfOrigin', label: 'بلد المنشأ', type: 'text', placeholder: 'كود 2 حروف مثل TR أو CN' },
  { key: 'manufacturerName', label: 'اسم الشركة المصنعة', type: 'text' },
  { key: 'rgb', label: 'ار جي بي', type: 'text' },
  { key: 'usageInstructions', label: 'طريقة الاستخدام', type: 'text' },
  { key: 'ingredients', label: 'المكونات', type: 'text' },
  { key: 'webColor', label: 'لون الويب', type: 'select', options: ALLOWED_COLORS },
  { key: 'reviewNote', label: 'ملاحظات', type: 'text' }
];

interface ResultsTableProps {
  groups: ProductGroup[];
  onUpdateField: (groupId: string, field: string, value: string) => void;
}

export function ResultsTable({ groups, onUpdateField }: ResultsTableProps) {
  const completedGroups = groups.filter(g => g.status === 'done' && g.data);

  if (completedGroups.length === 0) {
    return null;
  }

  return (
    <div className="rounded-2xl border bg-card shadow-sm overflow-hidden">
      <div className="bg-muted/50 px-6 py-4 border-b">
        <h3 className="font-display font-bold text-lg flex items-center gap-2">
          <span className="w-2 h-6 bg-primary rounded-full inline-block"></span>
          جدول البيانات الجاهزة للتصدير
        </h3>
        <p className="text-sm text-muted-foreground mt-1">
          يمكنك تعديل أي حقل مباشرة في الجدول قبل التصدير إلى Excel
        </p>
      </div>
      
      <div className="w-full overflow-x-auto custom-scrollbar" dir="rtl">
        <table className="w-full min-w-max text-right border-collapse">
          <thead>
            <tr className="bg-secondary/50 border-b">
              <th className="sticky right-0 bg-secondary/95 backdrop-blur z-10 p-3 text-xs font-semibold text-muted-foreground border-l min-w-[50px] text-center">#</th>
              {TRENDYOL_COLUMNS.map((col) => (
                <th
                  key={col.key}
                  className={
                    col.key === 'barcode'
                      ? "sticky right-[50px] bg-secondary/95 backdrop-blur z-10 p-3 text-xs font-semibold text-muted-foreground border-l min-w-[150px]"
                      : "p-3 text-xs font-semibold text-muted-foreground border-l min-w-[150px] max-w-[250px] truncate"
                  }
                  title={col.label}
                >
                  {col.label}
                  {col.type === 'select' && (
                    <span className="mr-1 text-primary opacity-60">▾</span>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {completedGroups.map((group, index) => (
              <tr key={group.id} className="hover:bg-muted/20 transition-colors">
                <td className="sticky right-0 bg-background/95 backdrop-blur z-10 p-2 border-l text-center text-xs font-medium text-muted-foreground">
                  {index + 1}
                </td>
                {TRENDYOL_COLUMNS.map((col) => {
                  const value = getField(group.data, col.key);
                  const isBarcode = col.key === 'barcode';

                  return (
                    <td
                      key={`${group.id}-${col.key}`}
                      className={isBarcode ? "sticky right-[50px] bg-background/95 backdrop-blur z-10 p-1 border-l" : "p-1 border-l"}
                    >
                      {col.type === 'select' && col.options ? (
                        <select
                          value={value}
                          onChange={(e) => onUpdateField(group.id, col.key, e.target.value)}
                          className="h-8 text-xs border border-transparent hover:border-input focus:border-primary focus:outline-none px-2 rounded bg-transparent w-full cursor-pointer"
                          dir="rtl"
                        >
                          <option value="">— اختر —</option>
                          {col.options.map((opt) => (
                            <option key={opt} value={opt}>{opt}</option>
                          ))}
                        </select>
                      ) : (
                        <Input
                          value={value}
                          onChange={(e) => onUpdateField(group.id, col.key, e.target.value)}
                          className="h-8 text-xs border-transparent hover:border-input focus-visible:border-primary focus-visible:ring-1 px-2 rounded bg-transparent w-full"
                          title={value}
                          placeholder={(col as { placeholder?: string }).placeholder}
                        />
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
