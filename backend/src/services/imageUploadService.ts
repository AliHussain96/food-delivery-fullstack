import { randomUUID } from "node:crypto";

import type {
  UploadApiResponse,
} from "cloudinary";

import cloudinary, {
  configureCloudinary,
} from "../config/cloudinary";

import {
  processImage,
} from "../utils/processImage";

// ======================================
// IMAGE TYPES
// ======================================

export type ImageCategory =
  | "restaurants"
  | "menu-items";

export interface UploadedImage {
  url: string;
  publicId: string;
  width: number;
  height: number;
  format: string;
  bytes: number;
}

// ======================================
// UPLOAD IMAGE TO CLOUDINARY
// ======================================

export async function uploadImage(
  buffer: Buffer,
  category: ImageCategory,
): Promise<UploadedImage> {
  // Initialize Cloudinary

  configureCloudinary();

  // Validate and optimize original image

  const optimizedBuffer =
    await processImage(buffer);

  // Generate unique Cloudinary public ID

  const publicId =
    `foodnest/${category}/${randomUUID()}`;

  // Upload optimized image

  const result =
    await new Promise<UploadApiResponse>(
      (resolve, reject) => {
        const stream =
          cloudinary.uploader.upload_stream(
            {
              resource_type: "image",

              public_id: publicId,

              overwrite: false,

              format: "webp",

              timeout: 60000,
            },
            (error, result) => {
              if (error) {
                reject(error);

                return;
              }

              if (!result) {
                reject(
                  new Error(
                    "Cloudinary returned no upload result",
                  ),
                );

                return;
              }

              resolve(result);
            },
          );

        stream.on("error", reject);

        stream.end(optimizedBuffer);
      },
    );

  // Return trusted image metadata

  return {
    url: result.secure_url,

    publicId: result.public_id,

    width: result.width,

    height: result.height,

    format: result.format,

    bytes: result.bytes,
  };
}

// ======================================
// DELETE MANAGED CLOUDINARY IMAGE
// ======================================

// Only call this function after
// server-side ownership and database
// reference verification.

export async function deleteImage(
  publicId: string,
): Promise<void> {
  // Validate managed FoodNest public ID

  const validPublicId =
    /^foodnest\/(restaurants|menu-items)\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

  if (!validPublicId.test(publicId)) {
    throw new Error(
      "Invalid FoodNest image public ID",
    );
  }

  // Initialize Cloudinary

  configureCloudinary();

  // Delete Cloudinary asset

  const result =
    await cloudinary.uploader.destroy(
      publicId,
      {
        resource_type: "image",

        invalidate: true,
      },
    );

  // Accept successful deletion and
  // already deleted images.

  if (
    result.result !== "ok" &&
    result.result !== "not found"
  ) {
    throw new Error(
      "Failed to delete Cloudinary image",
    );
  }
}
