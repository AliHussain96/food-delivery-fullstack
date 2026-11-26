import type { Response } from "express";

import type {
  AuthRequest,
} from "../middleware/authMiddleware";

import UploadedImage from "../models/UploadedImage";

import {
  uploadImage,
  deleteImage,
  type ImageCategory,
  type UploadedImage as UploadedImageResult,
} from "../services/imageUploadService";

// Common image upload handler
async function handleImageUpload(
  req: AuthRequest,
  res: Response,
  category: ImageCategory,
): Promise<void> {
  if (!req.userId) {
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

  let uploadedImage:
    | UploadedImageResult
    | undefined;

  try {
    // Upload the validated image
    uploadedImage = await uploadImage(
      req.file.buffer,
      category,
    );

    // Track upload ownership in MongoDB
    const imageRecord =
      await UploadedImage.create({
        uploadedBy: req.userId,
        publicId: uploadedImage.publicId,
        url: uploadedImage.url,
        category,
        status: "pending",
        width: uploadedImage.width,
        height: uploadedImage.height,
        format: uploadedImage.format,
        bytes: uploadedImage.bytes,
      });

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
    console.error(
      "Image upload error:",
      error,
    );

    // If Cloudinary succeeded but MongoDB failed,
    // verify that no upload record exists before cleanup.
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
        console.error(
          "Uploaded image cleanup failed:",
          uploadedImage.publicId,
          cleanupError,
        );
      }
    }

    res.status(500).json({
      success: false,
      message:
        "Unable to process or upload image",
    });
  }
}

// Upload restaurant image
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

// Upload menu item image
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
