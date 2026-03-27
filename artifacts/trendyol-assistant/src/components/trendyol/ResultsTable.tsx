import React from "react";
import { ProductGroup } from "@/types/trendyol";
import { Input } from "@/components/ui/input";

const TRENDYOL_COLUMNS = [
  { key: 'barcode', label: 'الباركود' },
  { key: 'modelCode', label: 'رمز الموديل' },
  { key: 'brandName', label: 'علامة المنتج التجارية' },
  { key: 'categoryId', label: 'معرّف الفئة' },
  { key: 'categoryName', label: 'اسم الفئة (مرجعي)' },
  { key: 'title', label: 'العنوان' },
  { key: 'description', label: 'الوصف' },
  { key: 'originalPrice', label: 'السعر الأصلي' },
  { key: 'salePrice', label: 'سعر البيع (شامل ضريبة القيمة المضافة)' },
  { key: 'stock', label: 'المخزون' },
  { key: 'stockCode', label: 'رمز المخزون' },
  { key: 'vatRate', label: 'نسبة ضريبة القيمة المضافة' },
  { key: 'image1', label: 'صورة 1' },
  { key: 'image2', label: 'صورة 2' },
  { key: 'image3', label: 'صورة 3' },
  { key: 'image4', label: 'صورة 4' },
  { key: 'image5', label: 'صورة 5' },
  { key: 'image6', label: 'صورة 6' },
  { key: 'image7', label: 'صورة 7' },
  { key: 'image8', label: 'صورة 8' },
  { key: 'shippingDeadline', label: 'المهلة السابقة للشحن' },
  { key: 'color', label: 'اللون' },
  { key: 'countryOfOrigin', label: 'بلد المنشأ' },
  { key: 'manufacturerName', label: 'اسم الشركة المصنعة' },
  { key: 'rgb', label: 'ار جي بي' },
  { key: 'usageInstructions', label: 'طريقة الاستخدام' },
  { key: 'ingredients', label: 'المكونات' },
  { key: 'webColor', label: 'لون الويب' },
  { key: 'reviewNote', label: 'ملاحظات' }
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
                <th key={col.key} className={col.key === 'barcode' ? "sticky right-[50px] bg-secondary/95 backdrop-blur z-10 p-3 text-xs font-semibold text-muted-foreground border-l min-w-[150px]" : "p-3 text-xs font-semibold text-muted-foreground border-l min-w-[150px] max-w-[250px] truncate"} title={col.label}>
                  {col.label}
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
                  const value = group.data?.[col.key] || "";
                  const isBarcode = col.key === 'barcode';
                  
                  return (
                    <td 
                      key={`${group.id}-${col.key}`} 
                      className={isBarcode ? "sticky right-[50px] bg-background/95 backdrop-blur z-10 p-1 border-l" : "p-1 border-l"}
                    >
                      <Input
                        value={value}
                        onChange={(e) => onUpdateField(group.id, col.key, e.target.value)}
                        className="h-8 text-xs border-transparent hover:border-input focus-visible:border-primary focus-visible:ring-1 px-2 rounded bg-transparent w-full"
                        title={value}
                      />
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
