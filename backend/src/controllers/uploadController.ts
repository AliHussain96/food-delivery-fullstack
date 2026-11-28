import type { Response } from "express";

import type {
  AuthRequest,
} from "../middleware/authMiddleware";

import logger from "../config/logger";

import UploadedImage from "../models/UploadedImage";

import {
  uploadImage,
  deleteImage,
  type ImageCategory,
  type UploadedImage as UploadedImageResult,
} from "../services/imageUploadService";

import {
  ImageProcessingError,
} from "../utils/processImage";

// ======================================
// CONCURRENT UPLOAD LIMITS
// ======================================

const MAX_CONCURRENT_UPLOADS = 4;

const MAX_UPLOADS_PER_USER = 2;

let activeUploads = 0;

const userUploads = new Map<string, number>();

// ======================================
// RESERVE UPLOAD SLOT
// ======================================

function reserveUpload(userId: string): boolean {
  const current = userUploads.get(userId) ?? 0;

  if (
    activeUploads >= MAX_CONCURRENT_UPLOADS ||
    current >= MAX_UPLOADS_PER_USER
  ) {
    return false;
  }

  activeUploads++;

  userUploads.set(userId, current + 1);

  return true;
}

// ======================================
// RELEASE UPLOAD SLOT
// ======================================

function releaseUpload(userId: string): void {
  activeUploads = Math.max(0, activeUploads - 1);

  const current = userUploads.get(userId) ?? 0;

  if (current <= 1) {
    userUploads.delete(userId);
  } else {
    userUploads.set(userId, current - 1);
  }
}

// ======================================
// SAFE ERROR METADATA
// ======================================

function getErrorMetadata(error: unknown) {
  return {
    errorName:
      error instanceof Error
        ? error.name
        : "UnknownError",
  };
}

// ======================================
// COMMON IMAGE UPLOAD HANDLER
// ======================================

async function handleImageUpload(
  req: AuthRequest,
  res: Response,
  category: ImageCategory,
): Promise<void> {
  const userId = req.userId;

  if (!userId) {
    res.status(401).json({
      success: false,
      message: "Authentication required",
    });

    return;
  }

  if (!req.file?.buffer?.length) {
    res.status(400).json({
      success: false,
      message: "Please select an image",
    });

    return;
  }

  // Limit simultaneous image processing.

  if (!reserveUpload(userId)) {
    res.setHeader("Retry-After", "5");

    res.status(429).json({
      success: false,
      message:
        "Image upload service is busy. Please try again.",
    });

    return;
  }

  let uploadedImage:
    | UploadedImageResult
    | undefined;

  try {
    // Validate, optimize and upload image.

    uploadedImage = await uploadImage(
      req.file.buffer,
      category,
    );

    // Store image ownership and metadata.

    const imageRecord = await UploadedImage.create({
      uploadedBy: userId,

      publicId: uploadedImage.publicId,

      url: uploadedImage.url,

      category,

      status: "pending",

      width: uploadedImage.width,

      height: uploadedImage.height,

      format: uploadedImage.format,

      bytes: uploadedImage.bytes,
    });

    logger.info(
      {
        imageId: String(imageRecord._id),
        category,
      },
      "Image uploaded successfully",
    );

    res.status(201).json({
      success: true,

      message: "Image uploaded successfully",

      data: {
        imageId: imageRecord._id,

        ...uploadedImage,

        category,

        status: imageRecord.status,
      },
    });
  } catch (error) {
    // Invalid images are client errors.

    if (error instanceof ImageProcessingError) {
      res.status(400).json({
        success: false,
        message: error.message,
      });

      return;
    }

    logger.error(
      {
        category,
        ...getErrorMetadata(error),
      },
      "Image upload failed",
    );

    // Preserve existing orphan image cleanup.

    if (uploadedImage) {
      try {
        const existingRecord =
          await UploadedImage.exists({
            publicId: uploadedImage.publicId,
          });

        if (!existingRecord) {
          await deleteImage(
            uploadedImage.publicId,
          );
        }
      } catch (cleanupError) {
        logger.error(
          {
            category,
            publicId: uploadedImage.publicId,
            ...getErrorMetadata(cleanupError),
          },
          "Uploaded image cleanup failed",
        );
      }
    }

    res.status(500).json({
      success: false,
      message: "Unable to process or upload image",
    });
  } finally {
    // Always release the processing slot.

    releaseUpload(userId);
  }
}

// ======================================
// RESTAURANT IMAGE UPLOAD
// ======================================

export async function uploadRestaurantImage(
  req: AuthRequest,
  res: Response,
): Promise<void> {
  await handleImageUpload(
    req,
    res,
    "restaurants",
  );
}

// ======================================
// MENU ITEM IMAGE UPLOAD
// ======================================

export async function uploadMenuItemImage(
  req: AuthRequest,
  res: Response,
): Promise<void> {
  await handleImageUpload(
    req,
    res,
    "menu-items",
  );
}
