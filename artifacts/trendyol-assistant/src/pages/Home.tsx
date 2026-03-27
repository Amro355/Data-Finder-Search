import React, { useState, useEffect } from "react";
import { v4 as uuidv4 } from "uuid";
import * as XLSX from "xlsx";
import { motion, AnimatePresence } from "framer-motion";
import { 
  Plus, 
  Download, 
  CheckCircle2, 
  ShoppingBag, 
  LayoutList,
  Sparkles,
  ArrowDown,
  FolderTree,
  RefreshCw
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { CategoryUpload } from "@/components/trendyol/CategoryUpload";
import { ProductGroupCard } from "@/components/trendyol/ProductGroup";
import { ResultsTable } from "@/components/trendyol/ResultsTable";
import { useAnalyzeProduct, useBuiltinCategories } from "@/hooks/use-trendyol";
import { Category, ProductGroup, TrendyolProduct } from "@/types/trendyol";
import { useToast } from "@/hooks/use-toast";

export default function Home() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [groups, setGroups] = useState<ProductGroup[]>([]);
  const [customCategoryLoaded, setCustomCategoryLoaded] = useState(false);
  const { toast } = useToast();
  const analyzeMutation = useAnalyzeProduct();
  const { data: builtinData, isLoading: loadingBuiltin } = useBuiltinCategories();

  useEffect(() => {
    if (builtinData?.categories && builtinData.categories.length > 0 && !customCategoryLoaded) {
      setCategories(builtinData.categories);
    }
  }, [builtinData, customCategoryLoaded]);

  const handleCategoriesParsed = (parsedCategories: Category[]) => {
    setCategories(parsedCategories);
    setCustomCategoryLoaded(true);
    toast({
      title: "تم تحميل الفئات المخصصة بنجاح",
      description: `تم قراءة ${parsedCategories.length} فئة من الملف المرفوع.`,
    });
  };

  const handleRestoreBuiltin = () => {
    if (builtinData?.categories) {
      setCategories(builtinData.categories);
      setCustomCategoryLoaded(false);
      toast({
        title: "تمت استعادة الفئات الافتراضية",
        description: `تم تحميل ${builtinData.categories.length} فئة من الملف المحفوظ.`,
      });
    }
  };

  const handleAddGroup = () => {
    setGroups(prev => [
      ...prev,
      { id: uuidv4(), name: "", images: [], status: 'idle' }
    ]);
  };

  const handleRemoveGroup = (id: string) => {
    setGroups(prev => prev.filter(g => g.id !== id));
  };

  const handleUpdateName = (id: string, name: string) => {
    setGroups(prev => prev.map(g => g.id === id ? { ...g, name } : g));
  };

  const handleAddImages = (id: string, newFiles: File[]) => {
    setGroups(prev => prev.map(g => {
      if (g.id === id) {
        return { ...g, images: [...g.images, ...newFiles].slice(0, 8) };
      }
      return g;
    }));
  };

  const handleRemoveImage = (id: string, indexToRemove: number) => {
    setGroups(prev => prev.map(g => {
      if (g.id === id) {
        return { ...g, images: g.images.filter((_, i) => i !== indexToRemove) };
      }
      return g;
    }));
  };

  const handleUpdateField = (id: string, field: string, value: string) => {
    setGroups(prev => prev.map(g => {
      if (g.id === id && g.data) {
        const updated: TrendyolProduct = { ...g.data, [field as keyof TrendyolProduct]: value };
        return { ...g, data: updated };
      }
      return g;
    }));
  };

  const handleAnalyze = async (id: string) => {
    const group = groups.find(g => g.id === id);
    if (!group || group.images.length === 0) return;

    if (categories.length === 0) {
      toast({
        title: "تنبيه",
        description: "يرجى رفع ملف الفئات أولاً للحصول على دقة مطابقة أفضل.",
        variant: "default",
      });
    }

    setGroups(prev => prev.map(g => g.id === id ? { ...g, status: 'analyzing', error: undefined } : g));

    try {
      const result = await analyzeMutation.mutateAsync({
        images: group.images,
        categoriesJson: categories.length > 0 ? JSON.stringify(categories) : undefined
      });

      setGroups(prev => prev.map(g => {
        if (g.id === id) {
          const data: TrendyolProduct = { ...result.product };
          if (!data.barcode) data.barcode = "BARCODE_REQUIRED";
          
          // Auto-populate image columns with placeholder URLs based on uploaded image count
          // Trendyol requires remote URLs — user must replace these with actual hosted links
          const imageKeys: (keyof TrendyolProduct)[] = ['image1','image2','image3','image4','image5','image6','image7','image8'];
          const uploadedCount = Math.min(g.images.length, 8);
          imageKeys.forEach((key, i) => {
            if (i < uploadedCount && !data[key]) {
              data[key] = `[أضف رابط الصورة ${i + 1}]`;
            }
          });
          
          return { ...g, status: 'done', data };
        }
        return g;
      }));

      toast({
        title: "اكتمل التحليل",
        description: `تم تحليل بيانات المنتج بنجاح.`,
      });

    } catch (error) {
      setGroups(prev => prev.map(g => g.id === id ? { ...g, status: 'error', error: (error as Error).message } : g));
      toast({
        title: "فشل التحليل",
        description: (error as Error).message,
        variant: "destructive",
      });
    }
  };

  const handleExport = () => {
    const completedGroups = groups.filter(g => g.status === 'done' && g.data);
    
    if (completedGroups.length === 0) {
      toast({ title: "لا يوجد بيانات للتصدير", variant: "destructive" });
      return;
    }

    // Check if any image fields still have placeholder text
    const hasPlaceholders = completedGroups.some(g => {
      const d = g.data!;
      const imageFields = [d.image1, d.image2, d.image3, d.image4, d.image5, d.image6, d.image7, d.image8];
      return imageFields.some(v => v && v.startsWith("[أضف رابط"));
    });
    if (hasPlaceholders) {
      toast({
        title: "تنبيه: روابط الصور غير مكتملة",
        description: "بعض أعمدة الصور تحتوي على نصوص بديلة. يجب استبدالها بروابط HTTP فعلية قبل رفع الملف على Trendyol.",
        variant: "default",
      });
    }

    const exportData = completedGroups.map(group => {
      const d = group.data!;
      return {
        "الباركود": d.barcode || "BARCODE_REQUIRED",
        "رمز الموديل": d.modelCode || "",
        "علامة المنتج التجارية": d.brandName || "",
        "معرّف الفئة": d.categoryId || "",
        "العنوان": d.title || "",
        "الوصف": d.description || "",
        "السعر الأصلي": d.originalPrice || "",
        "سعر البيع (شامل ضريبة القيمة المضافة)": d.salePrice || "",
        "المخزون": d.stock || "",
        "رمز المخزون": d.stockCode || "",
        "نسبة ضريبة القيمة المضافة": d.vatRate || "",
        "صورة 1": d.image1 || "",
        "صورة 2": d.image2 || "",
        "صورة 3": d.image3 || "",
        "صورة 4": d.image4 || "",
        "صورة 5": d.image5 || "",
        "صورة 6": d.image6 || "",
        "صورة 7": d.image7 || "",
        "صورة 8": d.image8 || "",
        "المهلةالسابقةللشحن": d.shippingDeadline || "",
        "اللون": d.color || "",
        "بلد المنشأ": d.countryOfOrigin || "",
        "اسم الشركة المصنعة": d.manufacturerName || "",
        "ار جي بي": d.rgb || "",
        "طريقة الاستخدام": d.usageInstructions || "",
        "المكونات": d.ingredients || "",
        "لون الويب": d.webColor || ""
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Products");
    
    // Auto-size columns slightly
    const wscols = Object.keys(exportData[0]).map(w => ({ wch: Math.max(w.length, 15) }));
    worksheet['!cols'] = wscols;

    XLSX.writeFile(workbook, "Trendyol_Products_Export.xlsx");
    
    toast({
      title: "تم التصدير بنجاح",
      description: "تم تنزيل ملف Excel جاهز للرفع على Trendyol.",
    });
  };

  const handleExportCsv = () => {
    const completedGroups = groups.filter(g => g.status === 'done' && g.data);
    if (completedGroups.length === 0) {
      toast({ title: "لا يوجد بيانات للتصدير", variant: "destructive" });
      return;
    }

    const exportData = completedGroups.map(group => {
      const d = group.data!;
      return {
        "الباركود": d.barcode || "BARCODE_REQUIRED",
        "رمز الموديل": d.modelCode || "",
        "علامة المنتج التجارية": d.brandName || "",
        "معرّف الفئة": d.categoryId || "",
        "العنوان": d.title || "",
        "الوصف": d.description || "",
        "السعر الأصلي": d.originalPrice || "",
        "سعر البيع (شامل ضريبة القيمة المضافة)": d.salePrice || "",
        "المخزون": d.stock || "",
        "رمز المخزون": d.stockCode || "",
        "نسبة ضريبة القيمة المضافة": d.vatRate || "",
        "صورة 1": d.image1 || "",
        "صورة 2": d.image2 || "",
        "صورة 3": d.image3 || "",
        "صورة 4": d.image4 || "",
        "صورة 5": d.image5 || "",
        "صورة 6": d.image6 || "",
        "صورة 7": d.image7 || "",
        "صورة 8": d.image8 || "",
        "المهلةالسابقةللشحن": d.shippingDeadline || "",
        "اللون": d.color || "",
        "بلد المنشأ": d.countryOfOrigin || "",
        "اسم الشركة المصنعة": d.manufacturerName || "",
        "ار جي بي": d.rgb || "",
        "طريقة الاستخدام": d.usageInstructions || "",
        "المكونات": d.ingredients || "",
        "لون الويب": d.webColor || "",
      };
    });

    const headers = Object.keys(exportData[0]);
    const escape = (v: string) => `"${String(v).replace(/"/g, '""')}"`;
    const rows = [
      headers.map(escape).join(","),
      ...exportData.map(row => headers.map(h => escape(row[h as keyof typeof row])).join(","))
    ];
    const bom = "\uFEFF"; // UTF-8 BOM for Arabic compatibility in Excel
    const blob = new Blob([bom + rows.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "Trendyol_Products_Export.csv";
    a.click();
    URL.revokeObjectURL(url);

    toast({ title: "تم تصدير CSV بنجاح", description: "تم تنزيل ملف CSV بترميز UTF-8." });
  };

  const hasCompleted = groups.some(g => g.status === 'done');

  return (
    <div className="min-h-screen bg-background pb-20">
      {/* Header */}
      <header className="bg-white border-b sticky top-0 z-50 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3 text-primary">
            <div className="bg-primary/10 p-2 rounded-xl">
              <ShoppingBag className="w-6 h-6" />
            </div>
            <h1 className="font-display font-bold text-xl text-foreground">مساعد <span className="text-primary">Trendyol</span></h1>
          </div>
          
          {hasCompleted && (
            <div className="flex gap-2">
              <Button onClick={handleExport} className="gap-2 shadow-lg hover:shadow-xl transition-all">
                <Download className="w-4 h-4" />
                تصدير Excel
              </Button>
              <Button onClick={handleExportCsv} variant="outline" className="gap-2 shadow hover:shadow-md transition-all">
                <Download className="w-4 h-4" />
                تصدير CSV
              </Button>
            </div>
          )}
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-12">
        
        {/* Intro/Instructions */}
        <section className="text-center max-w-2xl mx-auto space-y-4">
          <h2 className="text-3xl font-display font-bold">جهّز منتجاتك للرفع بضغطة زر</h2>
          <p className="text-muted-foreground text-lg">
            ارفع صور المنتجات، ودع الذكاء الاصطناعي يستخرج المواصفات ويطابقها تلقائياً مع فئات Trendyol لإنشاء ملف Excel جاهز للرفع المباشر.
          </p>
        </section>

        {/* Step 1: Category Tree */}
        <section className="space-y-4">
          <div className="flex items-center gap-3">
            <span className="flex items-center justify-center w-8 h-8 rounded-full bg-primary text-primary-foreground font-bold font-display">1</span>
            <h3 className="text-xl font-bold">شجرة الفئات (Category Tree)</h3>
          </div>

          {/* Built-in category status banner */}
          {loadingBuiltin ? (
            <div className="flex items-center gap-3 p-4 rounded-2xl bg-muted/50 border text-muted-foreground">
              <RefreshCw className="w-5 h-5 animate-spin shrink-0" />
              <span className="text-sm">جارٍ تحميل شجرة الفئات...</span>
            </div>
          ) : builtinData?.total && builtinData.total > 0 ? (
            <div className={`flex items-center justify-between gap-3 p-4 rounded-2xl border ${customCategoryLoaded ? 'bg-blue-50 border-blue-200' : 'bg-green-50 border-green-200'}`}>
              <div className="flex items-center gap-3">
                <div className={`p-2 rounded-xl ${customCategoryLoaded ? 'bg-blue-100' : 'bg-green-100'}`}>
                  <FolderTree className={`w-5 h-5 ${customCategoryLoaded ? 'text-blue-600' : 'text-green-600'}`} />
                </div>
                <div>
                  <p className={`font-semibold text-sm ${customCategoryLoaded ? 'text-blue-800' : 'text-green-800'}`}>
                    {customCategoryLoaded ? 'فئات مخصصة محمّلة' : 'فئات Trendyol محمّلة تلقائياً'}
                  </p>
                  <p className={`text-xs mt-0.5 ${customCategoryLoaded ? 'text-blue-600' : 'text-green-600'}`}>
                    {categories.length.toLocaleString("ar-EG")} فئة متاحة للمطابقة
                    {customCategoryLoaded && ' · من ملفك المرفوع'}
                  </p>
                </div>
              </div>
              {customCategoryLoaded && (
                <Button size="sm" variant="outline" className="text-xs gap-1.5 shrink-0" onClick={handleRestoreBuiltin}>
                  <RefreshCw className="w-3.5 h-3.5" />
                  استعادة الافتراضية
                </Button>
              )}
            </div>
          ) : null}

          {/* Optional override upload */}
          <details className="group">
            <summary className="cursor-pointer text-sm text-muted-foreground hover:text-foreground transition-colors select-none list-none flex items-center gap-2 w-fit">
              <span className="border rounded-full w-5 h-5 flex items-center justify-center text-xs group-open:rotate-90 transition-transform">›</span>
              رفع ملف فئات مخصص (اختياري — يستبدل الافتراضي)
            </summary>
            <div className="mt-3">
              <CategoryUpload onCategoriesParsed={handleCategoriesParsed} />
            </div>
          </details>
        </section>

        {/* Step 2: Products */}
        <section className="space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="flex items-center justify-center w-8 h-8 rounded-full bg-primary text-primary-foreground font-bold font-display">2</span>
              <h3 className="text-xl font-bold">إضافة المنتجات وتحليلها</h3>
            </div>
            <Button onClick={handleAddGroup} variant="outline" className="gap-2 border-primary text-primary hover:bg-primary/5">
              <Plus className="w-4 h-4" />
              منتج جديد
            </Button>
          </div>
          
          {groups.length === 0 ? (
            <div className="border-2 border-dashed rounded-2xl p-12 flex flex-col items-center justify-center text-center bg-muted/30">
              <LayoutList className="w-12 h-12 text-muted-foreground/50 mb-4" />
              <h4 className="text-lg font-bold mb-2">لا توجد منتجات حالياً</h4>
              <p className="text-muted-foreground mb-6 max-w-md">ابدأ بإضافة منتج جديد، ثم اسحب صوره لتتمكن من تحليلها واستخراج بياناتها.</p>
              <Button onClick={handleAddGroup} size="lg" className="rounded-full shadow-lg">
                <Plus className="w-5 h-5 ml-2" />
                إضافة أول منتج
              </Button>
            </div>
          ) : (
            <div className="space-y-6">
              <AnimatePresence>
                {groups.map((group, index) => (
                  <motion.div
                    key={group.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    transition={{ duration: 0.2 }}
                  >
                    <ProductGroupCard
                      group={group}
                      index={index}
                      onUpdateName={handleUpdateName}
                      onAddImages={handleAddImages}
                      onRemoveImage={handleRemoveImage}
                      onRemoveGroup={handleRemoveGroup}
                      onAnalyze={handleAnalyze}
                    />
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          )}
        </section>

        {/* Step 3: Results */}
        {hasCompleted && (
          <section className="space-y-4">
            <div className="flex items-center gap-3">
              <span className="flex items-center justify-center w-8 h-8 rounded-full bg-primary text-primary-foreground font-bold font-display">3</span>
              <h3 className="text-xl font-bold">المراجعة والتصدير</h3>
            </div>
            
            <ResultsTable 
              groups={groups} 
              onUpdateField={handleUpdateField} 
            />

            <div className="flex justify-center pt-8">
              <Button onClick={handleExport} size="lg" className="rounded-full px-12 h-14 text-lg shadow-xl shadow-primary/20 hover:-translate-y-1 transition-all">
                <Download className="w-5 h-5 ml-2" />
                تصدير الملف النهائي (Excel)
              </Button>
            </div>
          </section>
        )}

      </main>
    </div>
  );
}
