import React, { useCallback, useState } from "react";
import { useDropzone } from "react-dropzone";
import { UploadCloud, FileSpreadsheet, CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { useParseCategories } from "@/hooks/use-trendyol";
import { Category } from "@/types/trendyol";
import { cn } from "@/lib/utils";

interface CategoryUploadProps {
  onCategoriesParsed: (categories: Category[]) => void;
}

export function CategoryUpload({ onCategoriesParsed }: CategoryUploadProps) {
  const [file, setFile] = useState<File | null>(null);
  const parseMutation = useParseCategories();

  const onDrop = useCallback((acceptedFiles: File[]) => {
    if (acceptedFiles.length > 0) {
      const selectedFile = acceptedFiles[0];
      setFile(selectedFile);
      
      parseMutation.mutate(selectedFile, {
        onSuccess: (data) => {
          onCategoriesParsed(data.categories);
        }
      });
    }
  }, [parseMutation, onCategoriesParsed]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
      'application/vnd.ms-excel': ['.xls'],
      'text/csv': ['.csv']
    },
    maxFiles: 1
  });

  return (
    <Card className="overflow-hidden border-dashed border-2">
      <CardContent className="p-0">
        <div 
          {...getRootProps()} 
          className={cn(
            "p-10 text-center cursor-pointer transition-all duration-300 flex flex-col items-center justify-center min-h-[200px]",
            isDragActive ? "bg-primary/5 border-primary" : "hover:bg-muted/50",
            parseMutation.isSuccess && "bg-green-50/50"
          )}
        >
          <input {...getInputProps()} />
          
          {parseMutation.isPending ? (
            <div className="flex flex-col items-center text-primary animate-pulse">
              <Loader2 className="w-12 h-12 animate-spin mb-4" />
              <p className="font-bold text-lg">جاري تحليل ملف الفئات...</p>
              <p className="text-sm text-muted-foreground mt-2">يرجى الانتظار قليلاً</p>
            </div>
          ) : parseMutation.isSuccess ? (
            <div className="flex flex-col items-center text-green-600">
              <CheckCircle2 className="w-12 h-12 mb-4" />
              <p className="font-bold text-lg">تم تحميل الفئات بنجاح!</p>
              <p className="text-sm text-green-600/70 mt-2">{file?.name}</p>
            </div>
          ) : parseMutation.isError ? (
            <div className="flex flex-col items-center text-destructive">
              <AlertCircle className="w-12 h-12 mb-4" />
              <p className="font-bold text-lg">حدث خطأ أثناء رفع الملف</p>
              <p className="text-sm text-destructive/70 mt-2">{parseMutation.error?.message || "تأكد من صيغة الملف (Excel/CSV)"}</p>
              <p className="text-sm underline mt-4 cursor-pointer">انقر للمحاولة مرة أخرى</p>
            </div>
          ) : (
            <div className="flex flex-col items-center text-muted-foreground">
              <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mb-4 text-primary">
                <FileSpreadsheet className="w-8 h-8" />
              </div>
              <p className="font-bold text-lg text-foreground">اسحب وأفلت ملف شجرة الفئات هنا</p>
              <p className="text-sm mt-2">أو انقر لاختيار ملف من جهازك (Excel أو CSV)</p>
              <div className="mt-4 flex items-center gap-2 text-xs opacity-70">
                <UploadCloud className="w-4 h-4" />
                <span>الخطوة 1: ضروري لمطابقة الفئات بدقة</span>
              </div>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
