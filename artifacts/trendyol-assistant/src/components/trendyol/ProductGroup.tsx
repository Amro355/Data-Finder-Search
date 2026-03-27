import React, { useCallback } from "react";
import { useDropzone } from "react-dropzone";
import { X, Image as ImageIcon, Sparkles, Loader2, CheckCircle2, AlertTriangle, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ProductGroup as ProductGroupType } from "@/types/trendyol";
import { cn } from "@/lib/utils";

interface ProductGroupProps {
  group: ProductGroupType;
  index: number;
  onUpdateName: (id: string, name: string) => void;
  onAddImages: (id: string, files: File[]) => void;
  onRemoveImage: (id: string, index: number) => void;
  onRemoveGroup: (id: string) => void;
  onAnalyze: (id: string) => void;
}

export function ProductGroupCard({ 
  group, 
  index, 
  onUpdateName, 
  onAddImages, 
  onRemoveImage, 
  onRemoveGroup,
  onAnalyze 
}: ProductGroupProps) {
  
  const onDrop = useCallback((acceptedFiles: File[]) => {
    // Only keep up to 8 images total (Trendyol template limit)
    const remainingSlots = 8 - group.images.length;
    if (remainingSlots > 0) {
      onAddImages(group.id, acceptedFiles.slice(0, remainingSlots));
    }
  }, [group.images.length, group.id, onAddImages]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'image/*': [] },
    disabled: group.status === 'analyzing' || group.images.length >= 8
  });

  const getStatusBadge = () => {
    switch (group.status) {
      case 'analyzing': return <Badge className="bg-blue-500 animate-pulse">جاري التحليل...</Badge>;
      case 'done': return <Badge variant="success"><CheckCircle2 className="w-3 h-3 ml-1"/> مكتمل</Badge>;
      case 'error': return <Badge variant="destructive"><AlertTriangle className="w-3 h-3 ml-1"/> خطأ</Badge>;
      default: return <Badge variant="secondary">في الانتظار</Badge>;
    }
  };

  return (
    <Card className={cn(
      "overflow-hidden transition-all duration-300",
      group.status === 'analyzing' ? "border-blue-300 shadow-blue-500/10" : 
      group.status === 'done' ? "border-green-300 shadow-green-500/10" : ""
    )}>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 bg-muted/30 py-4 border-b border-border/50">
        <div className="flex items-center gap-4 w-full max-w-md">
          <div className="flex items-center justify-center w-8 h-8 rounded-full bg-background border shadow-sm font-bold text-muted-foreground">
            {index + 1}
          </div>
          <Input 
            value={group.name} 
            onChange={(e) => onUpdateName(group.id, e.target.value)}
            placeholder="اسم أو إشارة للمنتج (اختياري)"
            className="h-9 border-transparent hover:border-input focus-visible:border-primary bg-transparent hover:bg-background focus-visible:bg-background transition-all"
            disabled={group.status === 'analyzing'}
          />
        </div>
        <div className="flex items-center gap-3">
          {getStatusBadge()}
          <Button 
            variant="ghost" 
            size="icon" 
            onClick={() => onRemoveGroup(group.id)}
            disabled={group.status === 'analyzing'}
            className="text-muted-foreground hover:text-destructive hover:bg-destructive/10"
          >
            <Trash2 className="w-4 h-4" />
          </Button>
        </div>
      </CardHeader>
      
      <CardContent className="p-6">
        <div className="grid grid-cols-1 md:grid-cols-[1fr_300px] gap-6">
          {/* Images Area */}
          <div className="space-y-4">
            {group.images.length > 0 && (
              <div className="flex flex-wrap gap-3">
                {group.images.map((file, i) => (
                  <div key={i} className="relative group w-20 h-20 rounded-xl overflow-hidden border shadow-sm">
                    <img 
                      src={URL.createObjectURL(file)} 
                      alt={`Preview ${i}`} 
                      className="w-full h-full object-cover"
                    />
                    <button
                      onClick={() => onRemoveImage(group.id, i)}
                      disabled={group.status === 'analyzing'}
                      className="absolute top-1 right-1 bg-black/60 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity disabled:opacity-0"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
                
                {group.images.length < 8 && group.status !== 'analyzing' && (
                  <div 
                    {...getRootProps()} 
                    className="w-20 h-20 rounded-xl border-2 border-dashed border-muted-foreground/30 flex items-center justify-center cursor-pointer hover:border-primary hover:bg-primary/5 transition-colors"
                  >
                    <input {...getInputProps()} />
                    <ImageIcon className="w-6 h-6 text-muted-foreground" />
                  </div>
                )}
              </div>
            )}
            
            {group.images.length === 0 && (
              <div 
                {...getRootProps()} 
                className={cn(
                  "border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all h-full flex flex-col items-center justify-center min-h-[160px]",
                  isDragActive ? "border-primary bg-primary/5" : "border-muted-foreground/30 hover:border-primary/50 hover:bg-muted/50"
                )}
              >
                <input {...getInputProps()} />
                <div className="w-12 h-12 rounded-full bg-secondary flex items-center justify-center mb-3">
                  <ImageIcon className="w-6 h-6 text-muted-foreground" />
                </div>
                <p className="font-semibold">اسحب صور المنتج هنا (الحد الأقصى 8)</p>
                <p className="text-xs text-muted-foreground mt-1">أو انقر لاختيار الصور</p>
              </div>
            )}
          </div>
          
          {/* Action Area */}
          <div className="flex flex-col justify-end border-r border-border/50 pr-6 h-full">
            {group.error && (
              <p className="text-xs text-destructive mb-3 font-medium bg-destructive/10 p-2 rounded-lg">{group.error}</p>
            )}
            <p className="text-sm text-muted-foreground mb-4">
              سيقوم الذكاء الاصطناعي بتحليل الصور لاستخراج تفاصيل المنتج وربطها مع الفئة المناسبة.
            </p>
            <Button 
              className="w-full shadow-lg hover:-translate-y-1 transition-transform"
              disabled={group.images.length === 0 || group.status === 'analyzing'}
              onClick={() => onAnalyze(group.id)}
            >
              {group.status === 'analyzing' ? (
                <>
                  <Loader2 className="w-4 h-4 ml-2 animate-spin" />
                  جاري التحليل...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 ml-2" />
                  تحليل المنتج بالذكاء الاصطناعي
                </>
              )}
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
