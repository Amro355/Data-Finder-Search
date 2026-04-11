import React, { useRef, useEffect, useState, useCallback } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { RotateCcw, RotateCw, FlipHorizontal, FlipVertical, Check, X, RefreshCcw } from "lucide-react";

interface ImageEditorModalProps {
  file: File | null;
  onClose: () => void;
  onSave: (editedFile: File) => void;
}

export function ImageEditorModal({ file, onClose, onSave }: ImageEditorModalProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [rotation, setRotation] = useState(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [imageEl, setImageEl] = useState<HTMLImageElement | null>(null);

  useEffect(() => {
    if (!file) return;
    setRotation(0);
    setFlipH(false);
    setFlipV(false);
    setBrightness(100);
    setContrast(100);
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setImageEl(img);
    };
    img.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    if (!imageEl || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const sw = imageEl.naturalWidth;
    const sh = imageEl.naturalHeight;
    const rotated = rotation % 180 !== 0;
    canvas.width = rotated ? sh : sw;
    canvas.height = rotated ? sw : sh;
    ctx.save();
    ctx.filter = `brightness(${brightness}%) contrast(${contrast}%)`;
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
    ctx.drawImage(imageEl, -sw / 2, -sh / 2, sw, sh);
    ctx.restore();
  }, [imageEl, rotation, flipH, flipV, brightness, contrast]);

  const handleReset = () => {
    setRotation(0);
    setFlipH(false);
    setFlipV(false);
    setBrightness(100);
    setContrast(100);
  };

  const handleSave = useCallback(() => {
    if (!canvasRef.current || !file) return;
    canvasRef.current.toBlob(
      (blob) => {
        if (!blob) return;
        const base = file.name.replace(/\.[^.]+$/, "");
        const edited = new File([blob], `${base}_edited.jpg`, { type: "image/jpeg" });
        onSave(edited);
      },
      "image/jpeg",
      0.92,
    );
  }, [file, onSave]);

  return (
    <Dialog open={!!file} onOpenChange={() => onClose()}>
      <DialogContent className="max-w-2xl p-6" dir="rtl">
        <DialogHeader>
          <DialogTitle className="text-lg">تعديل الصورة</DialogTitle>
        </DialogHeader>

        <div className="space-y-5 mt-2">
          {/* Canvas preview */}
          <div
            className="flex items-center justify-center bg-muted/50 rounded-xl overflow-hidden border"
            style={{ minHeight: 200, maxHeight: 380 }}
          >
            <canvas
              ref={canvasRef}
              className="max-w-full object-contain"
              style={{ maxHeight: 380 }}
            />
          </div>

          {/* Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            {/* Rotate & Flip */}
            <div className="space-y-2">
              <p className="text-sm font-semibold text-muted-foreground">تدوير وانعكاس</p>
              <div className="flex gap-2 flex-wrap">
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5"
                  onClick={() => setRotation((r) => (r - 90 + 360) % 360)}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  يسار
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5"
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  يمين
                </Button>
                <Button
                  size="sm"
                  variant={flipH ? "default" : "outline"}
                  className="gap-1.5"
                  onClick={() => setFlipH((f) => !f)}
                >
                  <FlipHorizontal className="w-3.5 h-3.5" />
                  أفقي
                </Button>
                <Button
                  size="sm"
                  variant={flipV ? "default" : "outline"}
                  className="gap-1.5"
                  onClick={() => setFlipV((f) => !f)}
                >
                  <FlipVertical className="w-3.5 h-3.5" />
                  رأسي
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                التدوير الحالي: {rotation}°
                {(flipH || flipV) && ` · ${flipH ? "مقلوب أفقي" : ""}${flipH && flipV ? " + " : ""}${flipV ? "مقلوب رأسي" : ""}`}
              </p>
            </div>

            {/* Brightness & Contrast */}
            <div className="space-y-3">
              <div className="space-y-1.5">
                <div className="flex justify-between text-sm">
                  <span className="font-semibold text-muted-foreground">السطوع</span>
                  <span className="text-primary font-mono">{brightness}%</span>
                </div>
                <Slider
                  min={30}
                  max={200}
                  step={5}
                  value={[brightness]}
                  onValueChange={([v]) => setBrightness(v)}
                />
              </div>
              <div className="space-y-1.5">
                <div className="flex justify-between text-sm">
                  <span className="font-semibold text-muted-foreground">التباين</span>
                  <span className="text-primary font-mono">{contrast}%</span>
                </div>
                <Slider
                  min={30}
                  max={200}
                  step={5}
                  value={[contrast]}
                  onValueChange={([v]) => setContrast(v)}
                />
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex gap-2 justify-between items-center pt-2 border-t">
            <Button variant="ghost" size="sm" onClick={handleReset} className="gap-1.5 text-muted-foreground">
              <RefreshCcw className="w-3.5 h-3.5" />
              إعادة تعيين
            </Button>
            <div className="flex gap-2">
              <Button variant="outline" onClick={onClose} className="gap-1.5">
                <X className="w-3.5 h-3.5" />
                إلغاء
              </Button>
              <Button
                onClick={handleSave}
                className="gap-1.5 bg-[#FF6000] hover:bg-[#e55500] text-white"
              >
                <Check className="w-3.5 h-3.5" />
                تطبيق التعديلات
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
