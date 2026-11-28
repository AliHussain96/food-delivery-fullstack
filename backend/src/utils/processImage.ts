import sharp from "sharp";

// ======================================
// IMAGE SECURITY CONFIGURATION
// ======================================

const MAX_FILE_SIZE = 5 * 1024 * 1024;

const MAX_INPUT_PIXELS = 25_000_000;

const MAX_OUTPUT_DIMENSION = 1600;

const MAX_OUTPUT_SIZE = 5 * 1024 * 1024;

const allowedFormats = new Set([
  "jpeg",
  "png",
  "webp",
]);

// ======================================
// CUSTOM VALIDATION ERROR
// ======================================

export class ImageProcessingError extends Error {
  constructor(message: string) {
    super(message);

    this.name = "ImageProcessingError";
  }
}

// ======================================
// PROCESS AND OPTIMIZE IMAGE
// ======================================

export async function processImage(
  buffer: Buffer,
): Promise<Buffer> {
  if (
    !Buffer.isBuffer(buffer) ||
    buffer.length === 0 ||
    buffer.length > MAX_FILE_SIZE
  ) {
    throw new ImageProcessingError(
      "Invalid image size",
    );
  }

  try {
    const image = sharp(buffer, {
      limitInputPixels: MAX_INPUT_PIXELS,

      failOn: "warning",

      sequentialRead: true,
    });

    const metadata = await image.metadata();

    // Validate actual image format.

    if (
      !metadata.format ||
      !allowedFormats.has(metadata.format)
    ) {
      throw new ImageProcessingError(
        "Only JPG, PNG and WebP images are supported",
      );
    }

    // Validate image dimensions.

    if (
      !metadata.width ||
      !metadata.height ||
      metadata.width < 1 ||
      metadata.height < 1 ||
      metadata.width * metadata.height >
        MAX_INPUT_PIXELS
    ) {
      throw new ImageProcessingError(
        "Invalid or excessive image dimensions",
      );
    }

    // Reject animated images.

    if ((metadata.pages ?? 1) > 1) {
      throw new ImageProcessingError(
        "Animated images are not supported",
      );
    }

    // Normalize and optimize image.
    // Sharp removes metadata by default.

    const optimizedBuffer = await image
      .rotate()
      .resize({
        width: MAX_OUTPUT_DIMENSION,
        height: MAX_OUTPUT_DIMENSION,

        fit: "inside",

        withoutEnlargement: true,
      })
      .webp({
        quality: 85,
        effort: 4,
      })
      .toBuffer();

    // Validate final output.

    if (
      optimizedBuffer.length === 0 ||
      optimizedBuffer.length > MAX_OUTPUT_SIZE
    ) {
      throw new ImageProcessingError(
        "Unable to optimize image within size limits",
      );
    }

    return optimizedBuffer;
  } catch (error) {
    if (error instanceof ImageProcessingError) {
      throw error;
    }

    throw new ImageProcessingError(
      "Invalid, corrupted or unsupported image",
    );
  }
}
