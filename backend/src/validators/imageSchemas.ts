import {
  objectIdSchema,
  imageUrlSchema,
} from "./commonSchemas";

// Reusable image fields
export const imageFields = {
  image: imageUrlSchema.optional(),

  imageId: objectIdSchema
    .nullable()
    .optional(),
};

interface ImageInput {
  image?: string;

  imageId?: string | null;
}

// Creating a record requires an image
export function hasCreateImage(
  data: ImageInput,
): boolean {
  return Boolean(
    data.imageId || data.image,
  );
}

// Validate image replacement requests
export function hasValidImageUpdate(
  data: ImageInput,
): boolean {
  // Clearing an image ID requires
  // a replacement external image URL.

  if (
    data.imageId === null &&
    !data.image
  ) {
    return false;
  }

  return true;
}
