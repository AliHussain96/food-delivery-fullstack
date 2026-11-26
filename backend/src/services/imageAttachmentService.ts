import mongoose, {
  type ClientSession,
} from "mongoose";

import UploadedImage, {
  type ImageCategory,
} from "../models/UploadedImage";

// ======================================
// CUSTOM IMAGE ATTACHMENT ERROR
// ======================================

export class ImageAttachmentError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number = 400,
  ) {
    super(message);

    this.name = "ImageAttachmentError";
  }
}

// ======================================
// IMAGE INTERFACES
// ======================================

export interface ImageFields {
  image: string;
  imagePublicId?: string;
  imageId?: mongoose.Types.ObjectId;
}

interface CurrentImage {
  image: string;
  imagePublicId?: string;
  imageId?: mongoose.Types.ObjectId;
}

interface ResolveImageOptions {
  userId: string;

  category: ImageCategory;

  recordId: mongoose.Types.ObjectId;

  body: Record<string, unknown>;

  currentImage?: CurrentImage;

  session: ClientSession;
}

// ======================================
// VALIDATE MONGODB OBJECT ID
// ======================================

function validId(
  value: unknown,
): value is string {
  return (
    typeof value === "string" &&
    /^[a-f0-9]{24}$/i.test(value)
  );
}

// ======================================
// VALIDATE EXTERNAL IMAGE URL
// ======================================

function validateExternalUrl(
  value: unknown,
): string {
  if (
    typeof value !== "string" ||
    !value.trim()
  ) {
    throw new ImageAttachmentError(
      "Image URL is required",
    );
  }

  const trimmed = value.trim();

  try {
    const url = new URL(trimmed);

    if (
      url.protocol !== "http:" &&
      url.protocol !== "https:"
    ) {
      throw new Error("Invalid protocol");
    }

    if (url.username || url.password) {
      throw new Error(
        "URL credentials are not allowed",
      );
    }

    return trimmed;
  } catch {
    throw new ImageAttachmentError(
      "Invalid image URL",
    );
  }
}

// ======================================
// REJECT MANAGED IMAGE URLS
// ======================================

// Step 36 - Phase D.18
// Prevent managed FoodNest images from
// being reused as external image URLs.

function rejectManagedImageUrl(
  value: string,
): void {
  let normalized = value;

  try {
    // Handle URL-encoded Cloudinary paths
    for (
      let attempt = 0;
      attempt < 3;
      attempt++
    ) {
      const decoded =
        decodeURIComponent(normalized);

      if (decoded === normalized) {
        break;
      }

      normalized = decoded;
    }
  } catch {
    throw new ImageAttachmentError(
      "Invalid image URL",
    );
  }

  const managedPath =
    /foodnest[\\/]+(?:restaurants|menu-items)[\\/]+/i;

  if (managedPath.test(normalized)) {
    throw new ImageAttachmentError(
      "Managed FoodNest images must be attached using their image ID",
    );
  }
}

// ======================================
// EXECUTE DATABASE TRANSACTION
// ======================================

export async function withImageTransaction<T>(
  operation: (
    session: ClientSession,
  ) => Promise<T>,
): Promise<T> {
  const session =
    await mongoose.startSession();

  try {
    let result: T | undefined;

    await session.withTransaction(
      async () => {
        result = await operation(session);
      },
    );

    return result as T;
  } finally {
    await session.endSession();
  }
}

// ======================================
// RESOLVE TRUSTED IMAGE INFORMATION
// ======================================

export async function resolveImageFields({
  userId,
  category,
  recordId,
  body,
  currentImage,
  session,
}: ResolveImageOptions): Promise<ImageFields> {
  // Validate authenticated user

  if (!validId(userId)) {
    throw new ImageAttachmentError(
      "Authentication required",
      401,
    );
  }

  const hasImageId =
    Object.prototype.hasOwnProperty.call(
      body,
      "imageId",
    );

  const hasImage =
    Object.prototype.hasOwnProperty.call(
      body,
      "image",
    );

  // Reject invalid upload identifiers

  if (
    hasImageId &&
    body.imageId !== null &&
    !validId(body.imageId)
  ) {
    throw new ImageAttachmentError(
      "Invalid uploaded image ID",
    );
  }

  // ======================================
  // CASE 1: USE CLOUDINARY UPLOADED IMAGE
  // ======================================

  if (validId(body.imageId)) {
    const imageId = body.imageId;

    // Preserve an image already attached
    // to this exact record.

    if (
      currentImage?.imageId?.toString() ===
      imageId
    ) {
      const existing =
        await UploadedImage.findOne({
          _id: imageId,
          category,
          status: "attached",
          attachedTo: recordId,
        }).session(session);

      if (!existing) {
        throw new ImageAttachmentError(
          "Existing image association is invalid",
          409,
        );
      }

      return {
        image: existing.url,

        imagePublicId: existing.publicId,

        imageId:
          new mongoose.Types.ObjectId(
            imageId,
          ),
      };
    }

    // Atomically claim a pending image.
    // Images marked as deleting cannot
    // be attached to a new record.

    const uploadedImage =
      await UploadedImage.findOneAndUpdate(
        {
          _id: imageId,

          uploadedBy: userId,

          category,

          status: "pending",
        },
        {
          $set: {
            status: "attached",

            attachedTo: recordId,
          },

          $unset: {
            detachedAt: 1,
          },
        },
        {
          new: true,

          runValidators: true,

          session,
        },
      );

    if (!uploadedImage) {
      throw new ImageAttachmentError(
        "Uploaded image is unavailable or you do not have permission to use it",
        409,
      );
    }

    return {
      image: uploadedImage.url,

      imagePublicId:
        uploadedImage.publicId,

      imageId:
        new mongoose.Types.ObjectId(
          imageId,
        ),
    };
  }

  // ======================================
  // CASE 2: NO IMAGE CHANGE
  // ======================================

  if (
    !hasImage &&
    !hasImageId &&
    currentImage
  ) {
    return {
      image: currentImage.image,

      imagePublicId:
        currentImage.imagePublicId,

      imageId:
        currentImage.imageId,
    };
  }

  // ======================================
  // CASE 3: PRESERVE EXISTING LEGACY URL
  // ======================================

  if (
    !hasImageId &&
    currentImage &&
    body.image === currentImage.image
  ) {
    return {
      image: currentImage.image,

      imagePublicId:
        currentImage.imagePublicId,

      imageId:
        currentImage.imageId,
    };
  }

  // ======================================
  // CASE 4: USE EXTERNAL IMAGE URL
  // ======================================

  const externalUrl =
    validateExternalUrl(body.image);

  // Reject managed image paths,
  // including common transformed URLs.

  rejectManagedImageUrl(externalUrl);

  // Additional database verification

  const managedImage =
    await UploadedImage.exists({
      url: externalUrl,
    }).session(session);

  if (managedImage) {
    throw new ImageAttachmentError(
      "Use the uploaded image ID for managed images",
    );
  }

  return {
    image: externalUrl,
  };
}

// ======================================
// DETACH PREVIOUS IMAGE
// ======================================

export async function detachImage(
  imageId:
    | mongoose.Types.ObjectId
    | undefined,

  category: ImageCategory,

  recordId: mongoose.Types.ObjectId,

  session: ClientSession,
): Promise<void> {
  if (!imageId) {
    return;
  }

  await UploadedImage.updateOne(
    {
      _id: imageId,

      category,

      attachedTo: recordId,

      status: "attached",
    },
    {
      $set: {
        status: "detached",

        detachedAt: new Date(),
      },

      $unset: {
        attachedTo: 1,
      },
    },
    {
      session,

      runValidators: true,
    },
  );
}

// ======================================
// GENERATE MONGODB IMAGE UPDATE
// ======================================

export function buildImageUpdate(
  fields: ImageFields,
) {
  const $set: Record<string, unknown> = {
    image: fields.image,
  };

  const $unset: Record<string, number> = {};

  if (fields.imageId) {
    $set.imageId = fields.imageId;
  } else {
    $unset.imageId = 1;
  }

  if (fields.imagePublicId) {
    $set.imagePublicId =
      fields.imagePublicId;
  } else {
    $unset.imagePublicId = 1;
  }

  return {
    $set,
    $unset,
  };
}
