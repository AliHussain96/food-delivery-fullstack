import { randomUUID } from "node:crypto";
import sharp from "sharp";

import UploadedImage, {
  type IUploadedImage,
  type ImageCategory,
} from "../../src/models/UploadedImage";

export const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

export type TestImageFormat =
  | "jpeg"
  | "png"
  | "webp"
  | "gif"
  | "tiff";

export async function createTestImage(
  format: TestImageFormat = "png",
  width = 300,
  height = 200,
): Promise<Buffer> {
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: {
        r: 120,
        g: 180,
        b: 90,
      },
    },
  })
    .toFormat(format)
    .toBuffer();
}

export function createPublicId(
  category: ImageCategory = "restaurants",
) {
  return `foodnest/${category}/${randomUUID()}`;
}

export function createCloudinaryResult(
  overrides: Record<string, unknown> = {},
) {
  const publicId = createPublicId();

  return {
    secure_url:
      `https://res.cloudinary.com/foodnest-test/image/upload/${publicId}.webp`,

    public_id: publicId,

    width: 300,
    height: 200,
    format: "webp",
    bytes: 1024,

    ...overrides,
  };
}

export function createUploadedImageResult(
  category: ImageCategory = "restaurants",
) {
  const publicId = createPublicId(category);

  return {
    url: `https://res.cloudinary.com/foodnest-test/image/upload/${publicId}.webp`,

    publicId,

    width: 300,
    height: 200,
    format: "webp",
    bytes: 1024,
  };
}

export async function createTestUploadedImage(
  userId: string,
  category: ImageCategory = "restaurants",
  overrides: Partial<IUploadedImage> = {},
) {
  if (
    process.env.NODE_ENV !== "test" ||
    UploadedImage.db.name !== "foodnest_test"
  ) {
    throw new Error("Test database required");
  }

  return UploadedImage.create({
    uploadedBy: userId,

    category,

    status: "pending",

    ...createUploadedImageResult(category),

    ...overrides,
  });
}
