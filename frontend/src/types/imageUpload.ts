export type ImageCategory =
  | "restaurant"
  | "menu-item";

export interface UploadedImage {
  imageId: string;
  url: string;
  publicId: string;
  width: number;
  height: number;
  format: string;
  bytes: number;

  category:
    | "restaurants"
    | "menu-items";

  status:
    | "pending"
    | "attached";
}

export interface ImageUploadResponse {
  success: boolean;
  message: string;
  data: UploadedImage;
}

export interface ImageValue {
  url: string;
  publicId?: string;
  imageId?: string;
}
