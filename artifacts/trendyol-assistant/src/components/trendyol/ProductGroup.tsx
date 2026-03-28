import React, { useCallback } from "react";
import { useDropzone } from "react-dropzone";
import { X, Image as ImageIcon, CheckCircle2, AlertTriangle, Loader2, Trash2 } from "lucide-react";
import { ProductGroup as ProductGroupType } from "@/types/trendyol";
import { cn } from "@/lib/utils";
import { PhotoGeneratorButton } from "./PhotoGenerator";

interface ProductGroupProps {
  group: ProductGroupType;
  index: number;
  onAddImages: (id: string, files: File[]) => void;
  onRemoveImage: (id: string, index: number) => void;
  onRemoveGroup: (id: string) => void;
}

export function ProductGroupCard({
  group,
  index,
  onAddImages,
  onRemoveImage,
  onRemoveGroup,
}: ProductGroupProps) {

  const onDrop = useCallback((acceptedFiles: File[]) => {
    const remainingSlots = 8 - group.images.length;
    if (remainingSlots > 0) {
      onAddImages(group.id, acceptedFiles.slice(0, remainingSlots));
    }
  }, [group.images.length, group.id, onAddImages]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'image/*': [] },
    disabled: group.status === 'analyzing' || group.images.length >= 8,
    noClick: group.images.length > 0,
  });

  const statusColor = {
    idle: "border-border",
    analyzing: "border-blue-400 ring-2 ring-blue-100",
    done: "border-green-400 ring-2 ring-green-100",
    error: "border-red-400 ring-2 ring-red-100",
  }[group.status];

  return (
    <div
      className={cn(
        "relative rounded-2xl border-2 bg-white shadow-sm transition-all duration-300 overflow-hidden",
        statusColor
      )}
      style={{ minHeight: 220 }}
    >
      {/* Header bar */}
      <div className="flex items-center justify-between px-3 py-2 bg-muted/30 border-b border-border/40">
        <span className="w-6 h-6 rounded-full bg-primary text-primary-foreground text-xs font-bold flex items-center justify-center shrink-0">
          {index + 1}
        </span>

        <div className="flex items-center gap-1.5 mr-auto">
          {group.status === 'analyzing' && (
            <span className="flex items-center gap-1 text-xs text-blue-600 font-medium">
              <Loader2 className="w-3 h-3 animate-spin" /> يُحلَّل...
            </span>
          )}
          {group.status === 'done' && (
            <span className="flex items-center gap-1 text-xs text-green-600 font-medium">
              <CheckCircle2 className="w-3 h-3" /> مكتمل
            </span>
          )}
          {group.status === 'error' && (
            <span className="flex items-center gap-1 text-xs text-red-500 font-medium">
              <AlertTriangle className="w-3 h-3" /> خطأ
            </span>
          )}
          {group.status === 'idle' && group.images.length > 0 && (
            <span className="text-xs text-muted-foreground">{group.images.length} صورة</span>
          )}
        </div>

        <button
          onClick={() => onRemoveGroup(group.id)}
          disabled={group.status === 'analyzing'}
          className="p-1 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors disabled:opacity-30 mr-1"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Drop zone / images grid */}
      <div
        {...(group.images.length === 0 ? getRootProps() : {})}
        className={cn(
          "p-3 flex-1",
          group.images.length === 0 && "cursor-pointer"
        )}
      >
        {group.images.length === 0 && (
          <>
            <input {...getInputProps()} />
            <div className={cn(
              "flex flex-col items-center justify-center rounded-xl border-2 border-dashed h-36 gap-2 transition-colors",
              isDragActive ? "border-primary bg-primary/5" : "border-muted-foreground/25 hover:border-primary/40 hover:bg-muted/30"
            )}>
              <div className="w-10 h-10 rounded-full bg-muted flex items-center justify-center">
                <ImageIcon className="w-5 h-5 text-muted-foreground" />
              </div>
              <p className="text-xs text-muted-foreground text-center leading-relaxed">
                اسحب صور المنتج هنا<br />أو <span className="text-primary font-medium">انقر للاختيار</span>
              </p>
            </div>
          </>
        )}

        {group.images.length > 0 && (
          <div className="grid grid-cols-4 gap-1.5">
            {group.images.map((file, i) => (
              <div key={i} className="relative group aspect-square rounded-lg overflow-hidden border shadow-sm bg-muted">
                <img
                  src={URL.createObjectURL(file)}
                  alt=""
                  className="w-full h-full object-cover"
                />
                {group.status !== 'analyzing' && (
                  <button
                    onClick={() => onRemoveImage(group.id, i)}
                    className="absolute top-0.5 right-0.5 bg-black/60 text-white rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                )}
              </div>
            ))}
            {/* Add more slot */}
            {group.images.length < 8 && group.status !== 'analyzing' && (
              <div
                {...getRootProps()}
                className="aspect-square rounded-lg border-2 border-dashed border-muted-foreground/25 flex items-center justify-center cursor-pointer hover:border-primary hover:bg-primary/5 transition-colors"
              >
                <input {...getInputProps()} />
                <ImageIcon className="w-4 h-4 text-muted-foreground" />
              </div>
            )}
          </div>
        )}
      </div>

      {group.error && (
        <p className="text-xs text-destructive px-3 pb-2 truncate">{group.error}</p>
      )}

      {/* Photo generation — only shown when images are present */}
      {group.images.length > 0 && group.status !== 'analyzing' && (
        <PhotoGeneratorButton
          images={group.images}
          productTitle={group.data?.title ?? null}
        />
      )}
    </div>
  );
}
