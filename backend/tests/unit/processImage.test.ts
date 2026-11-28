import {
  describe,
  expect,
  it,
} from "vitest";

import sharp from "sharp";

import {
  processImage,
  ImageProcessingError,
} from "../../src/utils/processImage";

async function createTestImage(
  width = 200,
  height = 200,
  format: "png" | "jpeg" | "webp" = "png",
): Promise<Buffer> {
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: "#f97316",
    },
  })
    .toFormat(format)
    .toBuffer();
}

describe("Image processing utility", () => {
  it("should process a valid PNG image", async () => {
    const input = await createTestImage();

    const output = await processImage(input);

    expect(Buffer.isBuffer(output)).toBe(true);

    expect(output.length).toBeGreaterThan(0);
  });

  it("should process a valid JPEG image", async () => {
    const input = await createTestImage(
      200,
      200,
      "jpeg",
    );

    const output = await processImage(input);

    const metadata = await sharp(output).metadata();

    expect(metadata.format).toBe("webp");
  });

  it("should process a valid WebP image", async () => {
    const input = await createTestImage(
      200,
      200,
      "webp",
    );

    const output = await processImage(input);

    const metadata = await sharp(output).metadata();

    expect(metadata.format).toBe("webp");
  });

  it("should convert PNG images into WebP", async () => {
    const input = await createTestImage();

    const output = await processImage(input);

    const metadata = await sharp(output).metadata();

    expect(metadata.format).toBe("webp");
  });

  it("should resize large images to the allowed dimensions", async () => {
    const input = await createTestImage(2400, 1800);

    const output = await processImage(input);

    const metadata = await sharp(output).metadata();

    expect(metadata.width).toBe(1600);

    expect(metadata.height).toBe(1200);
  });

  it("should not enlarge smaller images", async () => {
    const input = await createTestImage(100, 150);

    const output = await processImage(input);

    const metadata = await sharp(output).metadata();

    expect(metadata.width).toBe(100);

    expect(metadata.height).toBe(150);
  });

  it("should reject an empty image buffer", async () => {
    await expect(
      processImage(Buffer.alloc(0)),
    ).rejects.toThrow(ImageProcessingError);
  });

  it("should reject images exceeding 5 MB", async () => {
    const input = Buffer.alloc(
      5 * 1024 * 1024 + 1,
    );

    await expect(
      processImage(input),
    ).rejects.toThrow("Invalid image size");
  });

  it("should reject corrupted images", async () => {
    const input = Buffer.from(
      "This is not a valid image",
    );

    await expect(
      processImage(input),
    ).rejects.toThrow(ImageProcessingError);
  });

  it("should reject unsupported image formats", async () => {
    const input = await sharp({
      create: {
        width: 100,
        height: 100,
        channels: 3,
        background: "#ffffff",
      },
    })
      .tiff()
      .toBuffer();

    await expect(
      processImage(input),
    ).rejects.toThrow(ImageProcessingError);
  });

  it("should keep optimized output within 5 MB", async () => {
    const input = await createTestImage(1600, 1600);

    const output = await processImage(input);

    expect(output.length).toBeLessThanOrEqual(
      5 * 1024 * 1024,
    );
  });

  it("should remove embedded EXIF metadata", async () => {
    const input = await sharp({
      create: {
        width: 100,
        height: 100,
        channels: 3,
        background: "#ffffff",
      },
    })
      .jpeg()
      .withMetadata()
      .toBuffer();

    const output = await processImage(input);

    const metadata = await sharp(output).metadata();

    expect(metadata.exif).toBeUndefined();
  });
});
