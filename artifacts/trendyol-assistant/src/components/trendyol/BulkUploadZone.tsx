import React, { useCallback, useRef, useState } from "react";
import { Upload, ImagePlus, X, Loader2, Sparkles, Pencil, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ImageEditorModal } from "./ImageEditorModal";

const MAX_FILES = 1000;

interface BulkUploadZoneProps {
  onDiscover: (files: File[]) => void;
  onManual: (files: File[]) => void;
  discovering: boolean;
  compressing: boolean;
  elapsedSeconds?: number;
}

function formatElapsed(sec: number) {
  if (sec < 60) return `${sec}ث`;
  return `${Math.floor(sec / 60)}د ${sec % 60}ث`;
}

export function BulkUploadZone({ onDiscover, onManual, discovering, compressing, elapsedSeconds = 0 }: BulkUploadZoneProps) {
  const [files, setFiles] = useState<File[]>([]);
  const [dragging, setDragging] = useState(false);
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const addFiles = (incoming: FileList | File[]) => {
    const imgs = Array.from(incoming).filter((f) => f.type.startsWith("image/"));
    setFiles((prev) => {
      const existing = new Set(prev.map((f) => f.name + f.size));
      const fresh = imgs.filter((f) => !existing.has(f.name + f.size));
      return [...prev, ...fresh].slice(0, MAX_FILES);
    });
  };

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files) addFiles(e.dataTransfer.files);
  }, []);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(true);
  };
  const handleDragLeave = () => setDragging(false);

  const removeFile = (idx: number) =>
    setFiles((prev) => prev.filter((_, i) => i !== idx));

  const clearAll = () => setFiles([]);

  const handleEditorSave = (editedFile: File) => {
    if (editingIdx === null) return;
    setFiles((prev) => {
      const next = [...prev];
      next[editingIdx] = editedFile;
      return next;
    });
    setEditingIdx(null);
  };

  const busy = discovering || compressing;

  return (
    <div className="space-y-4">
      {/* Drop zone */}
      <div
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onClick={() => !busy && inputRef.current?.click()}
        className={`relative rounded-2xl border-2 border-dashed transition-all cursor-pointer select-none
          ${dragging ? "border-primary bg-primary/5 scale-[1.01]" : "border-muted-foreground/25 hover:border-primary/60 hover:bg-muted/30"}
          ${busy ? "pointer-events-none opacity-70" : ""}`}
        style={{ minHeight: 160 }}
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => e.target.files && addFiles(e.target.files)}
        />
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6">
          {files.length === 0 ? (
            <>
              <div className="w-14 h-14 rounded-full bg-primary/10 flex items-center justify-center">
                <ImagePlus className="w-7 h-7 text-primary" />
              </div>
              <div className="text-center">
                <p className="font-semibold text-base">اسحب وأفلت الصور هنا</p>
                <p className="text-sm text-muted-foreground mt-1">
                  أو انقر للاختيار · حتى {MAX_FILES.toLocaleString("ar")} صورة
                </p>
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center gap-2">
              <div className="flex items-center gap-2 text-primary">
                <Upload className="w-5 h-5" />
                <span className="font-bold text-lg">{files.length} صورة محددة</span>
                {files.length === MAX_FILES && (
                  <span className="text-xs bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full">
                    الحد الأقصى
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground">انقر لإضافة المزيد</p>
            </div>
          )}
        </div>
      </div>

      {/* Thumbnails grid */}
      {files.length > 0 && (
        <div className="space-y-3">
          <div className="grid grid-cols-6 sm:grid-cols-8 md:grid-cols-10 lg:grid-cols-12 gap-1.5 max-h-52 overflow-y-auto p-1">
            {files.map((f, i) => {
              const url = URL.createObjectURL(f);
              return (
                <div key={`${f.name}-${f.size}-${i}`} className="relative group aspect-square">
                  <img
                    src={url}
                    alt={f.name}
                    className="w-full h-full object-cover rounded-lg border"
                    onLoad={() => URL.revokeObjectURL(url)}
                  />
                  {!busy && (
                    <>
                      {/* Remove button */}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          removeFile(i);
                        }}
                        className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-destructive text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity z-10"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                      {/* Edit button */}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingIdx(i);
                        }}
                        className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-[#FF6000] text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity z-10 shadow"
                        title="تعديل الصورة"
                      >
                        <Pencil className="w-2.5 h-2.5" />
                      </button>
                    </>
                  )}
                </div>
              );
            })}
          </div>

          {/* Actions */}
          <div className="flex items-center gap-3 flex-wrap">
            <Button
              onClick={() => onDiscover(files)}
              disabled={busy || files.length === 0}
              size="lg"
              className="gap-2 rounded-full px-8 h-11 bg-[#FF6000] hover:bg-[#e55500] text-white shadow-lg shadow-orange-200 hover:-translate-y-0.5 transition-all"
            >
              {busy ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>
                    {compressing
                      ? `جاري ضغط الصور... (${formatElapsed(elapsedSeconds)})`
                      : `جاري تحليل ${files.length} صورة في ${Math.ceil(files.length / 30)} دفعة... (${formatElapsed(elapsedSeconds)})`}
                  </span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  تجميع ذكي تلقائي ({files.length} صورة)
                </>
              )}
            </Button>

            {!busy && files.length > 0 && (
              <Button
                onClick={() => onManual(files)}
                variant="outline"
                size="lg"
                className="gap-2 rounded-full px-6 h-11 hover:-translate-y-0.5 transition-all border-2"
              >
                <SlidersHorizontal className="w-4 h-4" />
                فرز يدوي سريع
              </Button>
            )}

            {!busy && (
              <Button
                variant="ghost"
                size="sm"
                onClick={clearAll}
                className="text-muted-foreground gap-1"
              >
                <X className="w-3.5 h-3.5" />
                مسح الكل
              </Button>
            )}
          </div>

          {busy ? (
            <div className="space-y-1.5">
              {/* Progress bar (approximate based on elapsed vs estimated) */}
              {discovering && files.length > 20 && (() => {
                const totalBatches = Math.ceil(files.length / 20);
                const estimatedSecs = Math.ceil(totalBatches / 5) * 12; // ~12s per concurrency round
                const pct = Math.min(95, Math.round((elapsedSeconds / estimatedSecs) * 100));
                return (
                  <div className="w-full bg-muted rounded-full h-1.5 overflow-hidden">
                    <div
                      className="h-full bg-[#FF6000] rounded-full transition-all duration-1000"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                );
              })()}
              <p className="text-xs text-muted-foreground text-center">
                {compressing
                  ? `يتم ضغط ${files.length} صورة بالتوازي لتسريع الرفع...`
                  : `يعمل الذكاء الاصطناعي على ${Math.ceil(files.length / 20)} دفعة · 5 دفعات بالتوازي · يُرجى الانتظار`}
              </p>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              سيقوم الذكاء الاصطناعي بمراجعة الصور وتجميع المتشابهة منها تلقائياً. مرر فوق أي صورة
              لتعديلها أو حذفها.
            </p>
          )}
        </div>
      )}

      {/* Image editor modal */}
      <ImageEditorModal
        file={editingIdx !== null ? files[editingIdx] : null}
        onClose={() => setEditingIdx(null)}
        onSave={handleEditorSave}
      />
    </div>
  );
}
