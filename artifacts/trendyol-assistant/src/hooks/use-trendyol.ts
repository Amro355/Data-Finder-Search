import { useMutation, useQuery } from "@tanstack/react-query";
import { CategoriesResponse, GeneratePhotosResponse, ProductDataResponse, SmartGroupResponse } from "@/types/trendyol";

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

export async function fetchGeneratePhotos(images: File[]): Promise<GeneratePhotosResponse> {
  const formData = new FormData();
  images.slice(0, 13).forEach((img) => formData.append("images", img));

  const res = await fetch("/api/trendyol/generate-photos", {
    method: "POST",
    body: formData,
  });

  if (!res.ok) {
    const errorData = await res.json().catch(() => null);
    throw new Error(errorData?.error || "Failed to generate photos");
  }

  const data: GeneratePhotosResponse = await res.json();
  data.photos = data.photos.map((p) => ({
    ...p,
    imageDataUrl: p.b64Image ? `data:image/png;base64,${p.b64Image}` : null,
  }));
  return data;
}

export function useGeneratePhotos() {
  return useMutation<GeneratePhotosResponse, Error, File[]>({
    mutationFn: fetchGeneratePhotos,
  });
}

export async function fetchRegeneratePhoto(
  images: File[],
  photo: { key: string; label: string; prompt: string },
): Promise<GeneratedPhoto> {
  const formData = new FormData();
  images.slice(0, 13).forEach((img) => formData.append("images", img));
  formData.append("prompt", photo.prompt);
  formData.append("key", photo.key);
  formData.append("label", photo.label);

  const res = await fetch("/api/trendyol/regenerate-photo", {
    method: "POST",
    body: formData,
  });

  if (!res.ok) {
    const errorData = await res.json().catch(() => null);
    throw new Error(errorData?.error || "Failed to regenerate photo");
  }

  const data = await res.json() as { photo: GeneratedPhoto };
  return {
    ...data.photo,
    imageDataUrl: data.photo.b64Image ? `data:image/png;base64,${data.photo.b64Image}` : null,
  };
}

export function useRegeneratePhoto() {
  return useMutation<
    GeneratedPhoto,
    Error,
    { images: File[]; photo: { key: string; label: string; prompt: string } }
  >({
    mutationFn: ({ images, photo }) => fetchRegeneratePhoto(images, photo),
  });
}

/** Client-side image compression to max 512px JPEG 0.80 for AI grouping.
 *  512px aligns with GPT-4o detail:"low" (85 tokens/image, 9x fewer than "high").
 *  Enough resolution to identify product type, color, and shape. */
export function compressForGrouping(file: File, maxPx = 512, quality = 0.80): Promise<Blob> {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const { width, height } = img;
      const scale = Math.min(1, maxPx / Math.max(width, height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) { resolve(file); return; }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        (blob) => resolve(blob ?? file),
        "image/jpeg",
        quality,
      );
    };
    img.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
    img.src = url;
  });
}

/** Compress images in bounded parallel batches to reduce total preprocessing time */
export async function compressAllForGrouping(
  images: File[],
  concurrency = 6,
): Promise<Blob[]> {
  const results: Blob[] = new Array(images.length);
  for (let i = 0; i < images.length; i += concurrency) {
    const batch = images.slice(i, i + concurrency);
    const compressed = await Promise.all(batch.map((f) => compressForGrouping(f)));
    compressed.forEach((blob, j) => { results[i + j] = blob; });
  }
  return results;
}

export async function fetchSmartGroup(
  images: File[],
  preCompressed?: Blob[],
): Promise<SmartGroupResponse> {
  const formData = new FormData();
  const blobs = preCompressed ?? (await compressAllForGrouping(images));
  blobs.forEach((blob, i) => {
    // Preserve original filename so the server can pass it to the AI as context
    formData.append("images", blob, images[i]?.name ?? `img_${i}.jpg`);
  });
  const res = await fetch("/api/trendyol/smart-group", {
    method: "POST",
    body: formData,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => null);
    throw new Error(err?.error ?? "فشل تجميع الصور");
  }
  return res.json();
}
