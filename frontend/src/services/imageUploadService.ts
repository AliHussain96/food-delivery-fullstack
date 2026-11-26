import type {
  ImageCategory,
  UploadedImage,
  ImageUploadResponse,
} from "../types/imageUpload";

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:5000"
).replace(/\/+$/, "");

export const MAX_IMAGE_SIZE =
  5 * 1024 * 1024;

export const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

// Client-side image validation
export function validateImage(
  file: File,
): string | null {
  if (
    !ALLOWED_IMAGE_TYPES.includes(
      file.type,
    )
  ) {
    return "Only JPG, PNG and WebP images are allowed.";
  }

  if (file.size === 0) {
    return "The selected image is empty.";
  }

  if (file.size > MAX_IMAGE_SIZE) {
    return "Image size cannot exceed 5 MB.";
  }

  return null;
}

// Upload image to backend
export async function uploadImage(
  file: File,
  category: ImageCategory,
  signal?: AbortSignal,
): Promise<UploadedImage> {
  const validationError =
    validateImage(file);

  if (validationError) {
    throw new Error(validationError);
  }

  const formData = new FormData();

  formData.append("image", file);

  const response = await fetch(
    `${API_URL}/api/uploads/${category}`,
    {
      method: "POST",

      credentials: "include",

      body: formData,

      cache: "no-store",

      signal,
    },
  );

  let result: ImageUploadResponse;

  try {
    result = await response.json();
  } catch (error) {
    if (
      error instanceof Error &&
      error.name === "AbortError"
    ) {
      throw error;
    }

    throw new Error(
      "Invalid response from upload server.",
    );
  }

  if (
    !response.ok ||
    !result?.success
  ) {
    throw new Error(
      result?.message ||
        "Image upload failed.",
    );
  }

  if (
    !result.data?.url ||
    !result.data?.publicId ||
    !result.data?.imageId
  ) {
    throw new Error(
      "Incomplete image upload response.",
    );
  }

  return result.data;
}
