import React, { useState, useCallback } from "react";
import { Wand2, Download, Loader2, AlertTriangle, CheckCircle2, ImageOff, X, Camera } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useGeneratePhotos } from "@/hooks/use-trendyol";
import { GeneratedPhoto } from "@/types/trendyol";
import { cn } from "@/lib/utils";

const CONCEPT_COLORS: Record<string, string> = {
  "amazon-front":  "bg-yellow-100 text-yellow-800 border-yellow-200",
  "amazon-angle":  "bg-orange-100 text-orange-800 border-orange-200",
  "amazon-side":   "bg-amber-100  text-amber-800  border-amber-200",
  "amazon-top":    "bg-lime-100   text-lime-800   border-lime-200",
  "amazon-detail": "bg-cyan-100   text-cyan-800   border-cyan-200",
};

function downloadImage(dataUrl: string, label: string) {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = `photo-${label}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

interface PhotoCardProps {
  photo: GeneratedPhoto;
  index: number;
}

function PhotoCard({ photo, index }: PhotoCardProps) {
  const badgeClass = CONCEPT_COLORS[photo.key] ?? "bg-gray-100 text-gray-700 border-gray-200";

  return (
    <div className="flex flex-col gap-2">
      <div className="relative aspect-square rounded-xl overflow-hidden border bg-muted shadow-sm group">
        {photo.imageDataUrl ? (
          <>
            <img
              src={photo.imageDataUrl}
              alt={photo.label}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
            <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-center justify-center opacity-0 group-hover:opacity-100">
              <Button
                size="sm"
                className="gap-1.5 text-xs shadow-lg"
                onClick={() => downloadImage(photo.imageDataUrl!, photo.label)}
              >
                <Download className="w-3.5 h-3.5" />
                تنزيل
              </Button>
            </div>
            <div className="absolute top-2 right-2">
              <CheckCircle2 className="w-4 h-4 text-green-500 drop-shadow" />
            </div>
          </>
        ) : (
          <div className="flex flex-col items-center justify-center h-full gap-2 text-muted-foreground p-4">
            {photo.error ? (
              <>
                <AlertTriangle className="w-8 h-8 text-red-400" />
                <p className="text-xs text-center text-red-500 leading-tight">{photo.error}</p>
              </>
            ) : (
              <>
                <ImageOff className="w-8 h-8" />
                <p className="text-xs text-center">لم يُولَّد</p>
              </>
            )}
          </div>
        )}

        {/* Loading skeleton overlay */}
        {!photo.imageDataUrl && !photo.error && (
          <div className="absolute inset-0 bg-gradient-to-br from-muted to-muted/50 animate-pulse rounded-xl" />
        )}
      </div>

      <div className="flex items-center justify-between gap-2">
        <Badge variant="outline" className={cn("text-xs font-semibold px-2 py-0.5 border", badgeClass)}>
          {photo.label}
        </Badge>
        {photo.imageDataUrl && (
          <button
            onClick={() => downloadImage(photo.imageDataUrl!, photo.label)}
            className="flex items-center gap-1 text-xs text-muted-foreground hover:text-primary transition-colors"
          >
            <Download className="w-3 h-3" />
            PNG
          </button>
        )}
      </div>
    </div>
  );
}

interface LoadingCardProps {
  label: string;
  conceptKey: string;
}

function LoadingCard({ label, conceptKey }: LoadingCardProps) {
  const badgeClass = CONCEPT_COLORS[conceptKey] ?? "bg-gray-100 text-gray-700 border-gray-200";
  return (
    <div className="flex flex-col gap-2">
      <div className="relative aspect-square rounded-xl overflow-hidden border bg-muted shadow-sm">
        <div className="absolute inset-0 bg-gradient-to-br from-muted to-muted/30 animate-pulse" />
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
          <Loader2 className="w-8 h-8 text-muted-foreground/60 animate-spin" />
          <p className="text-xs text-muted-foreground/60">جارٍ التوليد...</p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Badge variant="outline" className={cn("text-xs font-semibold px-2 py-0.5 border", badgeClass)}>
          {label}
        </Badge>
      </div>
    </div>
  );
}

const CONCEPTS = [
  { key: "amazon-front",  label: "Amazon — أمامي" },
  { key: "amazon-angle",  label: "Amazon — زاوية 3/4" },
  { key: "amazon-side",   label: "Amazon — جانبي" },
  { key: "amazon-top",    label: "Amazon — علوي" },
  { key: "amazon-detail", label: "Amazon — تفاصيل" },
];

interface PhotoGeneratorProps {
  images: File[];
  productTitle?: string | null;
}

export function PhotoGeneratorButton({ images, productTitle }: PhotoGeneratorProps) {
  const [open, setOpen] = useState(false);

  if (images.length === 0) return null;

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="w-full flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium text-primary hover:bg-primary/5 rounded-b-xl border-t border-border/40 transition-colors"
      >
        <Camera className="w-3.5 h-3.5" />
        توليد صور احترافية
      </button>

      <PhotoGeneratorDialog
        open={open}
        onOpenChange={setOpen}
        images={images}
        productTitle={productTitle}
      />
    </>
  );
}

interface PhotoGeneratorDialogProps {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  images: File[];
  productTitle?: string | null;
}

export function PhotoGeneratorDialog({ open, onOpenChange, images, productTitle }: PhotoGeneratorDialogProps) {
  const [photos, setPhotos] = useState<GeneratedPhoto[] | null>(null);
  const [productDescription, setProductDescription] = useState<string>("");
  const generateMutation = useGeneratePhotos();

  const handleGenerate = useCallback(async () => {
    setPhotos(null);
    setProductDescription("");
    try {
      const result = await generateMutation.mutateAsync(images);
      setPhotos(result.photos);
      setProductDescription(result.productDescription);
    } catch {
      // error shown via mutation.error
    }
  }, [images, generateMutation]);

  const handleClose = () => {
    onOpenChange(false);
    // Reset state when closing so next open is fresh
    setTimeout(() => {
      setPhotos(null);
      setProductDescription("");
      generateMutation.reset();
    }, 300);
  };

  const isLoading = generateMutation.isPending;
  const hasResult = !!photos;
  const successCount = photos?.filter(p => p.imageDataUrl).length ?? 0;

  const handleDownloadAll = () => {
    photos?.forEach(p => {
      if (p.imageDataUrl) downloadImage(p.imageDataUrl, p.label);
    });
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-3xl w-full" dir="rtl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Wand2 className="w-5 h-5 text-primary" />
            توليد صور احترافية بالذكاء الاصطناعي
            {productTitle && (
              <span className="text-muted-foreground font-normal text-sm truncate max-w-48">— {productTitle}</span>
            )}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-5 pt-1">
          {/* Info / action row */}
          {!hasResult && !isLoading && (
            <div className="rounded-xl bg-muted/50 border p-4 text-sm text-muted-foreground leading-relaxed space-y-2">
              <p>سيقوم الذكاء الاصطناعي بتحليل صورة منتجك وتوليد <strong className="text-foreground">5 صور Amazon استوديو احترافية</strong> بخلفية بيضاء من زوايا مختلفة — جاهزة للنشر على Trendyol.</p>
              <div className="flex flex-wrap gap-2 pt-1">
                {CONCEPTS.map(c => (
                  <Badge key={c.key} variant="outline" className={cn("text-xs border", CONCEPT_COLORS[c.key])}>
                    {c.label}
                  </Badge>
                ))}
              </div>
              <p className="text-xs text-amber-600 mt-1">قد يستغرق التوليد 60-90 ثانية. جودة الصور تعتمد على وضوح صورة المنتج الأصلية.</p>
            </div>
          )}

          {/* Loading state */}
          {isLoading && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-sm text-blue-600 font-medium">
                <Loader2 className="w-4 h-4 animate-spin" />
                جاري تحليل المنتج وتوليد الصور... قد يستغرق هذا دقيقة.
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                {CONCEPTS.map(c => (
                  <LoadingCard key={c.key} label={c.label} conceptKey={c.key} />
                ))}
              </div>
            </div>
          )}

          {/* Error state */}
          {generateMutation.isError && !isLoading && (
            <div className="flex items-start gap-3 p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium">فشل توليد الصور</p>
                <p className="text-xs mt-0.5 opacity-80">{generateMutation.error?.message}</p>
              </div>
            </div>
          )}

          {/* Results */}
          {hasResult && !isLoading && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm text-green-600 font-medium">
                  <CheckCircle2 className="w-4 h-4" />
                  تم توليد {successCount} من 5 صور بنجاح
                </div>
                {successCount > 1 && (
                  <Button size="sm" variant="outline" className="text-xs gap-1.5" onClick={handleDownloadAll}>
                    <Download className="w-3.5 h-3.5" />
                    تنزيل الكل
                  </Button>
                )}
              </div>

              {productDescription && (
                <details className="text-xs text-muted-foreground">
                  <summary className="cursor-pointer hover:text-foreground transition-colors">وصف المنتج المُستخدَم للتوليد</summary>
                  <p className="mt-1.5 p-3 rounded-lg bg-muted/50 border leading-relaxed">{productDescription}</p>
                </details>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                {photos!.map((photo, i) => (
                  <PhotoCard key={photo.key} photo={photo} index={i} />
                ))}
              </div>
            </div>
          )}

          {/* Action buttons */}
          <div className="flex items-center justify-between pt-2 border-t border-border/50">
            <Button
              variant="ghost"
              size="sm"
              onClick={handleClose}
              className="text-muted-foreground gap-1.5"
            >
              <X className="w-4 h-4" />
              إغلاق
            </Button>

            <Button
              onClick={handleGenerate}
              disabled={isLoading}
              className="gap-2"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  جارٍ التوليد...
                </>
              ) : hasResult ? (
                <>
                  <Wand2 className="w-4 h-4" />
                  إعادة التوليد
                </>
              ) : (
                <>
                  <Wand2 className="w-4 h-4" />
                  توليد الصور
                </>
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
