export interface Category {
  id: string;
  name: string;
  level1?: string | null;
  level2?: string | null;
  level3?: string | null;
  level4?: string | null;
  level5?: string | null;
}

export interface CategoriesResponse {
  categories: Category[];
  total: number;
}

export interface TrendyolProduct {
  barcode?: string | null;
  modelCode?: string | null;
  brandName?: string | null;
  categoryId?: string | null;
  categoryName?: string | null;
  title?: string | null;
  description?: string | null;
  originalPrice?: string | null;
  salePrice?: string | null;
  stock?: string | null;
  stockCode?: string | null;
  vatRate?: string | null;
  image1?: string | null;
  image2?: string | null;
  image3?: string | null;
  image4?: string | null;
  image5?: string | null;
  image6?: string | null;
  image7?: string | null;
  image8?: string | null;
  shippingDeadline?: string | null;
  color?: string | null;
  countryOfOrigin?: string | null;
  manufacturerName?: string | null;
  rgb?: string | null;
  usageInstructions?: string | null;
  ingredients?: string | null;
  webColor?: string | null;
  reviewNote?: string | null;
}

export type TrendyolProductField = keyof TrendyolProduct;

export interface GeneratedPhoto {
  key: string;
  label: string;
  prompt?: string;
  b64Image: string | null;
  imageDataUrl?: string | null;
  error?: string;
}

export interface GeneratePhotosResponse {
  productDescription?: string;
  photos: GeneratedPhoto[];
}

export interface ProductDataResponse {
  product: TrendyolProduct;
}

export type ProductGroupStatus = 'idle' | 'analyzing' | 'done' | 'error';
export type PublishStatus = 'idle' | 'uploading' | 'success' | 'error';

export interface PublishResult {
  success: boolean;
  batchRequestId?: string;
  barcode?: string;
  productSearchUrl?: string | null;
  batchStatusUrl?: string | null;
  partnerProductsUrl?: string;
  warning?: string;
  error?: string;
  details?: unknown;
  imagesUploaded?: number;
}

export interface TrendyolCredentials {
  supplierId: string;
  apiKey: string;
  apiSecret: string;
  integrationRef: string;
}

export interface ProductGroup {
  id: string;
  name: string;
  images: File[];
  status: ProductGroupStatus;
  data?: TrendyolProduct;
  error?: string;
  photos?: GeneratedPhoto[] | null;
  photosStatus?: 'idle' | 'generating' | 'done' | 'error';
  photosError?: string;
  publishStatus?: PublishStatus;
  publishResult?: PublishResult;
}

export interface SmartGroup {
  imageIndices: number[];
  suggestedName: string;
}

export interface SmartGroupResponse {
  groups: SmartGroup[];
  totalImages: number;
  truncated?: boolean;
}
