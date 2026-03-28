import { useMutation, useQuery } from "@tanstack/react-query";
import { CategoriesResponse, GeneratePhotosResponse, ProductDataResponse } from "@/types/trendyol";

// We use native fetch for multipart/form-data instead of generated hooks
// because swagger/orval generated hooks often struggle with File/Blob arrays properly

export function useBuiltinCategories() {
  return useQuery<CategoriesResponse>({
    queryKey: ["builtin-categories"],
    queryFn: async () => {
      const res = await fetch("/api/trendyol/categories");
      if (!res.ok) throw new Error("Failed to load categories");
      return res.json();
    },
    staleTime: Infinity,
  });
}

export function useParseCategories() {
  return useMutation<CategoriesResponse, Error, File>({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/trendyol/categories", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => null);
        throw new Error(errorData?.error || "Failed to parse categories file");
      }

      return res.json();
    },
  });
}

export function useAnalyzeProduct() {
  return useMutation<ProductDataResponse, Error, { images: File[], categoriesJson?: string }>({
    mutationFn: async ({ images, categoriesJson }) => {
      const formData = new FormData();
      images.forEach((img) => formData.append("images", img));
      
      if (categoriesJson) {
        formData.append("categories", categoriesJson);
      }

      const res = await fetch("/api/trendyol/analyze", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => null);
        throw new Error(errorData?.error || "Failed to analyze product");
      }

      return res.json();
    },
  });
}

export function useGeneratePhotos() {
  return useMutation<GeneratePhotosResponse, Error, File[]>({
    mutationFn: async (images: File[]) => {
      const formData = new FormData();
      images.slice(0, 8).forEach((img) => formData.append("images", img));

      const res = await fetch("/api/trendyol/generate-photos", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => null);
        throw new Error(errorData?.error || "Failed to generate photos");
      }

      const data: GeneratePhotosResponse = await res.json();

      // Convert raw base64 from backend to data URLs for direct use in <img>
      data.photos = data.photos.map((p) => ({
        ...p,
        imageDataUrl: p.b64Image ? `data:image/png;base64,${p.b64Image}` : null,
      }));

      return data;
    },
  });
}
