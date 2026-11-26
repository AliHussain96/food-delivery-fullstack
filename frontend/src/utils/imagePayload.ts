import type {
  ImageValue,
} from "../types/imageUpload";

import type {
  ManagedImageFields,
  CreateImagePayload,
  UpdateImagePayload,
} from "../types/imagePayload";

// Convert database image into uploader value
export function toImageValue(
  record: ManagedImageFields,
): ImageValue {
  return {
    url: record.image,
    imageId: record.imageId,
    publicId: record.imagePublicId,
  };
}

// Validate external image URL
function validateImageUrl(
  value: string,
): string {
  const trimmed = value.trim();

  if (!trimmed) {
    throw new Error("Image is required");
  }

  try {
    const url = new URL(trimmed);

    if (
      url.protocol !== "http:" &&
      url.protocol !== "https:"
    ) {
      throw new Error("Invalid protocol");
    }

    if (url.username || url.password) {
      throw new Error("Invalid URL");
    }

    return trimmed;
  } catch {
    throw new Error(
      "Please provide a valid image URL",
    );
  }
}

// Build payload for restaurant/menu creation
export function buildCreateImagePayload(
  value: ImageValue,
): CreateImagePayload {
  if (value.imageId) {
    return {
      imageId: value.imageId,
    };
  }

  return {
    image: validateImageUrl(value.url),
  };
}

// Build payload for restaurant/menu updates
export function buildUpdateImagePayload(
  value: ImageValue,
  original: ImageValue,
): UpdateImagePayload {
  // Existing image has not changed
  if (
    value.url === original.url &&
    value.imageId === original.imageId &&
    value.publicId === original.publicId
  ) {
    return {};
  }

  // Newly uploaded Cloudinary image
  if (value.imageId) {
    return {
      imageId: value.imageId,
    };
  }

  // Replace existing image with external URL
  return {
    image: validateImageUrl(value.url),
    imageId: null,
  };
}
