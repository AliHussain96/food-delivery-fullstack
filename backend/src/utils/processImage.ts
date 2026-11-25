import sharp from "sharp";

const allowedFormats = new Set([
  "jpeg",
  "png",
  "webp",
]);

export async function processImage(
  buffer: Buffer,
): Promise<Buffer> {
  const image = sharp(buffer, {
    limitInputPixels: 25_000_000,
    failOn: "error",
  });

  const metadata = await image.metadata();

  // Validate actual image format
  if (
    !metadata.format ||
    !allowedFormats.has(metadata.format)
  ) {
    throw new Error(
      "Invalid or unsupported image format",
    );
  }

  // Reject animated images
  if ((metadata.pages ?? 1) > 1) {
    throw new Error(
      "Animated images are not supported",
    );
  }

  // Optimize image for website usage
  return image
    .rotate()
    .resize({
      width: 1600,
      height: 1600,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({
      quality: 85,
    })
    .toBuffer();
}
