import React, { useState, useEffect, useRef } from "react";
import { v4 as uuidv4 } from "uuid";
import * as XLSX from "xlsx";
import { motion, AnimatePresence } from "framer-motion";
import {
  Plus,
  Download,
  ShoppingBag,
  Sparkles,
  FolderTree,
  RefreshCw,
  Loader2,
  Camera,
  PackageOpen,
  ChevronDown,
  ChevronUp,
  Layers,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { CategoryUpload } from "@/components/trendyol/CategoryUpload";
import { ProductGroupCard } from "@/components/trendyol/ProductGroup";
import { ResultsTable } from "@/components/trendyol/ResultsTable";
import { useAnalyzeProduct, useBuiltinCategories, fetchGeneratePhotos, fetchSmartGroup, compressAllForGrouping } from "@/hooks/use-trendyol";
import { PhotoGeneratorDialog } from "@/components/trendyol/PhotoGenerator";
import { BulkUploadZone } from "@/components/trendyol/BulkUploadZone";
import { GroupingPreview } from "@/components/trendyol/GroupingPreview";
import { ManualGroupingView } from "@/components/trendyol/ManualGroupingView";
import { Category, ProductGroup, TrendyolProduct, SmartGroup } from "@/types/trendyol";
import JSZip from "jszip";
import { useToast } from "@/hooks/use-toast";

export default function Home() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [groups, setGroups] = useState<ProductGroup[]>([]);
  const [customCategoryLoaded, setCustomCategoryLoaded] = useState(false);
  const [analyzingAll, setAnalyzingAll] = useState(false);
  const [photoDialogOpen, setPhotoDialogOpen] = useState(false);
  const [generatingAllPhotos, setGeneratingAllPhotos] = useState(false);

  // Bulk upload state
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkFiles, setBulkFiles] = useState<File[]>([]);
  const [discovering, setDiscovering] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const [discoverElapsed, setDiscoverElapsed] = useState(0);
  const discoverTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [discoveredGroups, setDiscoveredGroups] = useState<SmartGroup[] | null>(null);
  const [discoveredTotal, setDiscoveredTotal] = useState(0);
  const [discoveredTruncated, setDiscoveredTruncated] = useState(false);

  // Manual grouping mode
  const [manualFiles, setManualFiles] = useState<File[] | null>(null);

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
    setGroups(prev => [...prev, { id: uuidv4(), name: "", images: [], status: 'idle' }]);
  };

  const handleRemoveGroup = (id: string) => {
    setGroups(prev => prev.filter(g => g.id !== id));
  };

  const handleAddImages = (id: string, newFiles: File[]) => {
    setGroups(prev => prev.map(g =>
      g.id === id ? { ...g, images: [...g.images, ...newFiles].slice(0, 8) } : g
    ));
  };

  const handleRemoveImage = (id: string, indexToRemove: number) => {
    setGroups(prev => prev.map(g =>
      g.id === id ? { ...g, images: g.images.filter((_, i) => i !== indexToRemove) } : g
    ));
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

  const analyzeOne = async (id: string) => {
    const group = groups.find(g => g.id === id);
    if (!group || group.images.length === 0) return;

    setGroups(prev => prev.map(g => g.id === id ? { ...g, status: 'analyzing', error: undefined } : g));

    try {
      const result = await analyzeMutation.mutateAsync({
        images: group.images,
        categoriesJson: categories.length > 0 ? JSON.stringify(categories) : undefined,
      });

      setGroups(prev => prev.map(g => {
        if (g.id !== id) return g;
        const data: TrendyolProduct = { ...result.product };
        if (!data.barcode) data.barcode = "BARCODE_REQUIRED";
        const imageKeys: (keyof TrendyolProduct)[] = ['image1','image2','image3','image4','image5','image6','image7','image8'];
        const uploadedCount = Math.min(g.images.length, 8);
        imageKeys.forEach((key, i) => {
          if (i < uploadedCount && !data[key]) data[key] = `[أضف رابط الصورة ${i + 1}]`;
        });
        return { ...g, status: 'done', data };
      }));
    } catch (error) {
      setGroups(prev => prev.map(g =>
        g.id === id ? { ...g, status: 'error', error: (error as Error).message } : g
      ));
    }
  };

  /** Manual grouping: skip AI, open the fast manual sorter */
  const handleManual = (files: File[]) => {
    setBulkFiles(files);
    setManualFiles(files);
    setDiscoveredGroups(null);
  };

  /** Bulk discovery: two-phase (compress → API) with elapsed timer */
  const handleDiscover = async (files: File[]) => {
    setBulkFiles(files);
    setDiscoveredGroups(null);
    setDiscoverElapsed(0);

    // Start elapsed timer
    if (discoverTimerRef.current) clearInterval(discoverTimerRef.current);
    discoverTimerRef.current = setInterval(() => setDiscoverElapsed((s) => s + 1), 1000);

    // Phase 1: client-side compression (10 concurrent for speed)
    setCompressing(true);
    let blobs: Blob[];
    try {
      blobs = await compressAllForGrouping(files, 10);
    } catch (err) {
      toast({ title: "فشل ضغط الصور", description: (err as Error).message, variant: "destructive" });
      setCompressing(false);
      if (discoverTimerRef.current) { clearInterval(discoverTimerRef.current); discoverTimerRef.current = null; }
      return;
    }
    setCompressing(false);

    // Phase 2: call AI grouping API with pre-compressed blobs
    setDiscovering(true);
    try {
      const result = await fetchSmartGroup(files, blobs);
      setDiscoveredGroups(result.groups);
      setDiscoveredTotal(result.totalImages);
      setDiscoveredTruncated(result.truncated ?? false);
    } catch (err) {
      toast({ title: "فشل الاكتشاف", description: (err as Error).message, variant: "destructive" });
    } finally {
      setDiscovering(false);
      if (discoverTimerRef.current) { clearInterval(discoverTimerRef.current); discoverTimerRef.current = null; }
    }
  };

  /** Confirm groups: add them to the main products list */
  const handleConfirmGroups = (confirmedGroups: SmartGroup[]) => {
    const newProductGroups: ProductGroup[] = confirmedGroups.map((sg) => ({
      id: uuidv4(),
      name: sg.suggestedName,
      images: sg.imageIndices.map((i) => bulkFiles[i]).filter(Boolean),
      status: "idle" as const,
    }));
    setGroups((prev) => [...prev, ...newProductGroups]);
    setDiscoveredGroups(null);
    setBulkFiles([]);
    setBulkOpen(false);
    toast({
      title: "تمت الإضافة",
      description: `تمت إضافة ${newProductGroups.length} مجموعة منتجات. اضغط "تحليل جميع المنتجات" للبدء.`,
    });
  };

  const handleAnalyzeAll = async () => {
    const pending = groups.filter(g => g.images.length > 0 && g.status !== 'done' && g.status !== 'analyzing');
    if (pending.length === 0) return;

    setAnalyzingAll(true);

    setGroups(prev => prev.map(g =>
      pending.find(p => p.id === g.id) ? { ...g, status: 'analyzing', error: undefined } : g
    ));

    // Analyze up to 5 products simultaneously instead of one-at-a-time
    const CONCURRENCY = 5;
    let done = 0;
    for (let i = 0; i < pending.length; i += CONCURRENCY) {
      const chunk = pending.slice(i, i + CONCURRENCY);
      await Promise.all(chunk.map(group => analyzeOne(group.id)));
      done += chunk.length;
    }

    setAnalyzingAll(false);
    toast({
      title: "اكتمل التحليل",
      description: `تم تحليل ${done} منتج بنجاح.`,
    });
  };

  const handleDownloadAllPhotos = async () => {
    const groupsWithPhotos = groups.filter(g => g.photosStatus === 'done' && g.photos?.length);
    if (groupsWithPhotos.length === 0) return;

    const zip = new JSZip();
    groupsWithPhotos.forEach(group => {
      const folderName = (group.data?.title ?? group.name).replace(/[^a-zA-Z0-9\u0600-\u06FF\s-]/g, "").trim().slice(0, 40);
      const folder = zip.folder(folderName);
      group.photos!.forEach((photo, i) => {
        if (photo.b64Image) {
          folder!.file(`${i + 1}-${photo.label}.png`, photo.b64Image, { base64: true });
        }
      });
    });

    const blob = await zip.generateAsync({ type: "blob" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "trendyol-photos.zip";
    a.click();
    URL.revokeObjectURL(url);
    toast({ title: "تم تحميل الصور", description: `تم تجميع صور ${groupsWithPhotos.length} منتج في ملف ZIP.` });
  };

  const handleGenerateAllPhotos = async () => {
    const withImages = groups.filter(g => g.images.length > 0);
    if (withImages.length === 0) return;

    setGeneratingAllPhotos(true);
    setGroups(prev => prev.map(g =>
      g.images.length > 0 ? { ...g, photosStatus: 'generating', photos: null, photosError: undefined } : g
    ));

    for (const group of withImages) {
      try {
        const result = await fetchGeneratePhotos(group.images);
        setGroups(prev => prev.map(g =>
          g.id === group.id ? { ...g, photosStatus: 'done', photos: result.photos } : g
        ));
      } catch (err) {
        const msg = (err as Error)?.message ?? "فشل التوليد";
        setGroups(prev => prev.map(g =>
          g.id === group.id ? { ...g, photosStatus: 'error', photosError: msg } : g
        ));
      }
    }

    setGeneratingAllPhotos(false);
    toast({ title: "اكتمل توليد الصور", description: `تم توليد صور ${withImages.length} منتج.` });
  };

  const buildExportRows = (completedGroups: ProductGroup[]) =>
    completedGroups.map(group => {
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

  const warnPlaceholders = (completedGroups: ProductGroup[]) => {
    const hasPlaceholders = completedGroups.some(g => {
      const d = g.data!;
      return [d.image1,d.image2,d.image3,d.image4,d.image5,d.image6,d.image7,d.image8]
        .some(v => v && v.startsWith("[أضف رابط"));
    });
    if (hasPlaceholders) {
      toast({
        title: "تنبيه: روابط الصور غير مكتملة",
        description: "بعض أعمدة الصور تحتوي على نصوص بديلة. يجب استبدالها بروابط HTTP فعلية قبل رفع الملف على Trendyol.",
      });
    }
  };

  const handleExport = () => {
    const completedGroups = groups.filter(g => g.status === 'done' && g.data);
    if (completedGroups.length === 0) {
      toast({ title: "لا يوجد بيانات للتصدير", variant: "destructive" });
      return;
    }
    warnPlaceholders(completedGroups);
    const exportData = buildExportRows(completedGroups);
    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Products");
    worksheet['!cols'] = Object.keys(exportData[0]).map(w => ({ wch: Math.max(w.length, 15) }));
    XLSX.writeFile(workbook, "Trendyol_Products_Export.xlsx");
    toast({ title: "تم التصدير بنجاح", description: "تم تنزيل ملف Excel جاهز للرفع على Trendyol." });
  };

  const handleExportCsv = () => {
    const completedGroups = groups.filter(g => g.status === 'done' && g.data);
    if (completedGroups.length === 0) {
      toast({ title: "لا يوجد بيانات للتصدير", variant: "destructive" });
      return;
    }
    warnPlaceholders(completedGroups);
    const exportData = buildExportRows(completedGroups);
    const headers = Object.keys(exportData[0]);
    const escape = (v: string) => `"${String(v).replace(/"/g, '""')}"`;
    const rows = [
      headers.map(escape).join(","),
      ...exportData.map(row => headers.map(h => escape(row[h as keyof typeof row])).join(",")),
    ];
    const blob = new Blob(["\uFEFF" + rows.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "Trendyol_Products_Export.csv";
    a.click();
    URL.revokeObjectURL(url);
    toast({ title: "تم تصدير CSV بنجاح", description: "تم تنزيل ملف CSV بترميز UTF-8." });
  };

  const hasCompleted = groups.some(g => g.status === 'done');
  const hasReadyToAnalyze = groups.some(g => g.images.length > 0 && g.status !== 'done' && g.status !== 'analyzing');
  const anyAnalyzing = groups.some(g => g.status === 'analyzing');
  const allImages = groups.flatMap(g => g.images);
  const hasAnyImages = allImages.length > 0;

  return (
    <div className="min-h-screen bg-background pb-20">
      {/* Header */}
      <header className="bg-white border-b sticky top-0 z-50 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-primary/10 p-2 rounded-xl">
              <ShoppingBag className="w-6 h-6 text-primary" />
            </div>
            <h1 className="font-display font-bold text-xl">مساعد <span className="text-primary">Trendyol</span></h1>
          </div>

          {hasCompleted && (
            <div className="flex gap-2">
              <Button onClick={handleExport} className="gap-2 shadow-lg hover:shadow-xl transition-all">
                <Download className="w-4 h-4" />
                تصدير Excel
              </Button>
              <Button onClick={handleExportCsv} variant="outline" className="gap-2">
                <Download className="w-4 h-4" />
                تصدير CSV
              </Button>
            </div>
          )}
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-10">

        {/* Category status */}
        <section className="space-y-3">
          {loadingBuiltin ? (
            <div className="flex items-center gap-3 p-4 rounded-2xl bg-muted/50 border text-muted-foreground text-sm">
              <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
              جارٍ تحميل شجرة الفئات...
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

          <details className="group">
            <summary className="cursor-pointer text-sm text-muted-foreground hover:text-foreground transition-colors select-none list-none flex items-center gap-2 w-fit">
              <span className="border rounded-full w-5 h-5 flex items-center justify-center text-xs group-open:rotate-90 transition-transform">›</span>
              رفع ملف فئات مخصص (اختياري)
            </summary>
            <div className="mt-3">
              <CategoryUpload onCategoriesParsed={handleCategoriesParsed} />
            </div>
          </details>
        </section>

        {/* Bulk Upload Section */}
        <section className="rounded-2xl border-2 border-dashed border-[#FF6000]/30 bg-[#FF6000]/5 overflow-hidden">
          <button
            onClick={() => setBulkOpen(!bulkOpen)}
            className="w-full flex items-center justify-between gap-3 px-5 py-4 hover:bg-[#FF6000]/5 transition-colors"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#FF6000] text-white flex items-center justify-center shrink-0">
                <Layers className="w-5 h-5" />
              </div>
              <div className="text-right">
                <p className="font-bold text-base">رفع جماعي مع تجميع ذكي</p>
                <p className="text-xs text-muted-foreground">ارفع حتى 1000 صورة والذكاء الاصطناعي يجمع المتشابهة تلقائياً</p>
              </div>
            </div>
            {bulkOpen ? <ChevronUp className="w-5 h-5 text-muted-foreground" /> : <ChevronDown className="w-5 h-5 text-muted-foreground" />}
          </button>

          {bulkOpen && (
            <div className="px-5 pb-5 border-t border-[#FF6000]/20 pt-4 space-y-5">
              {manualFiles ? (
                <ManualGroupingView
                  allImages={manualFiles}
                  onConfirm={(groups) => {
                    handleConfirmGroups(groups);
                    setManualFiles(null);
                  }}
                  onCancel={() => setManualFiles(null)}
                />
              ) : !discoveredGroups ? (
                <BulkUploadZone
                  onDiscover={handleDiscover}
                  onManual={handleManual}
                  discovering={discovering}
                  compressing={compressing}
                  elapsedSeconds={discoverElapsed}
                />
              ) : (
                <GroupingPreview
                  groups={discoveredGroups}
                  allImages={bulkFiles}
                  truncated={discoveredTruncated}
                  totalImages={discoveredTotal}
                  onConfirm={handleConfirmGroups}
                  onCancel={() => setDiscoveredGroups(null)}
                />
              )}
            </div>
          )}
        </section>

        {/* Products Grid */}
        <section className="space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">منتجاتك</h2>
            <span className="text-sm text-muted-foreground">{groups.length} منتج</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            <AnimatePresence>
              {groups.map((group, index) => (
                <motion.div
                  key={group.id}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.85 }}
                  transition={{ duration: 0.18 }}
                >
                  <ProductGroupCard
                    group={group}
                    index={index}
                    onAddImages={handleAddImages}
                    onRemoveImage={handleRemoveImage}
                    onRemoveGroup={handleRemoveGroup}
                  />
                </motion.div>
              ))}
            </AnimatePresence>

            {/* Add product box */}
            <motion.button
              onClick={handleAddGroup}
              className="rounded-2xl border-2 border-dashed border-muted-foreground/25 flex flex-col items-center justify-center gap-2 text-muted-foreground hover:border-primary hover:text-primary hover:bg-primary/5 transition-all"
              style={{ minHeight: 220 }}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              <div className="w-12 h-12 rounded-full border-2 border-dashed border-current flex items-center justify-center">
                <Plus className="w-6 h-6" />
              </div>
              <span className="text-sm font-medium">منتج جديد</span>
            </motion.button>
          </div>

          {/* Action buttons row */}
          {(hasReadyToAnalyze || anyAnalyzing || hasAnyImages) && (
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              {(hasReadyToAnalyze || anyAnalyzing) && (
                <Button
                  size="lg"
                  onClick={handleAnalyzeAll}
                  disabled={analyzingAll || anyAnalyzing || !hasReadyToAnalyze}
                  className="rounded-full px-10 h-12 text-base shadow-xl shadow-primary/20 hover:-translate-y-0.5 transition-all gap-3"
                >
                  {analyzingAll || anyAnalyzing ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      جاري تحليل المنتجات...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-5 h-5" />
                      تحليل جميع المنتجات بالذكاء الاصطناعي
                    </>
                  )}
                </Button>
              )}
              {hasAnyImages && (
                <Button
                  size="lg"
                  variant="outline"
                  onClick={handleGenerateAllPhotos}
                  disabled={generatingAllPhotos}
                  className="rounded-full px-8 h-12 text-base hover:-translate-y-0.5 transition-all gap-3 border-2"
                >
                  {generatingAllPhotos ? (
                    <><Loader2 className="w-5 h-5 animate-spin" />جاري توليد الصور...</>
                  ) : (
                    <><Camera className="w-5 h-5" />توليد صور احترافية لجميع المنتجات</>
                  )}
                </Button>
              )}
            </div>
          )}
        </section>

        {/* Batch photo results */}
        {groups.some(g => g.photosStatus === 'generating' || g.photosStatus === 'done' || g.photosStatus === 'error') && (
          <section className="space-y-5">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-3">
                <span className="flex items-center justify-center w-8 h-8 rounded-full bg-primary text-primary-foreground font-bold font-display text-sm">
                  <Camera className="w-4 h-4" />
                </span>
                <h3 className="text-xl font-bold">الصور الاحترافية المولّدة</h3>
              </div>
              {groups.some(g => g.photosStatus === 'done' && g.photos?.length) && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleDownloadAllPhotos}
                  className="gap-2 rounded-full px-5 border-2"
                >
                  <PackageOpen className="w-4 h-4" />
                  تحميل جميع الصور (ZIP)
                </Button>
              )}
            </div>
            <div className="space-y-6">
              {groups.filter(g => g.photosStatus).map(group => (
                <div key={group.id} className="rounded-2xl border bg-card p-4 space-y-3">
                  <p className="font-semibold text-sm">{group.data?.title ?? group.name}</p>
                  {group.photosStatus === 'generating' && (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      جاري التوليد...
                    </div>
                  )}
                  {group.photosStatus === 'error' && (
                    <p className="text-xs text-destructive">{group.photosError}</p>
                  )}
                  {group.photosStatus === 'done' && group.photos && (
                    <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                      {group.photos.map(photo => (
                        <div key={photo.key} className="space-y-1">
                          {photo.imageDataUrl ? (
                            <a href={photo.imageDataUrl} download={`${group.name}-${photo.label}.png`}>
                              <img src={photo.imageDataUrl} alt={photo.label} className="w-full aspect-[9/16] object-cover rounded-xl border hover:opacity-90 transition-opacity cursor-pointer" />
                            </a>
                          ) : (
                            <div className="w-full aspect-[9/16] rounded-xl border bg-muted flex items-center justify-center text-xs text-muted-foreground text-center p-2">فشل</div>
                          )}
                          <p className="text-xs text-center text-muted-foreground truncate">{photo.label}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Results table & export */}
        {hasCompleted && (
          <section className="space-y-4">
            <div className="flex items-center gap-3">
              <span className="flex items-center justify-center w-8 h-8 rounded-full bg-primary text-primary-foreground font-bold font-display text-sm">✓</span>
              <h3 className="text-xl font-bold">المراجعة والتصدير</h3>
            </div>

            <ResultsTable groups={groups} onUpdateField={handleUpdateField} />

            <div className="flex justify-center gap-3 pt-6">
              <Button onClick={handleExport} size="lg" className="rounded-full px-10 h-12 shadow-xl shadow-primary/20 hover:-translate-y-0.5 transition-all">
                <Download className="w-5 h-5 ml-2" />
                تصدير Excel
              </Button>
              <Button onClick={handleExportCsv} size="lg" variant="outline" className="rounded-full px-10 h-12">
                <Download className="w-5 h-5 ml-2" />
                تصدير CSV
              </Button>
            </div>
          </section>
        )}

      </main>

      {/* Global photo generation dialog */}
      <PhotoGeneratorDialog
        open={photoDialogOpen}
        onOpenChange={setPhotoDialogOpen}
        images={allImages}
      />
    </div>
  );
}
