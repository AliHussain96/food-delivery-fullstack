import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import sharp from "sharp";

import {
  createTestImage,
  createPublicId,
  createCloudinaryResult,
} from "../setup/imageHelpers";

import {
  uploadImage,
  deleteImage,
} from "../../src/services/imageUploadService";

import {
  ImageProcessingError,
} from "../../src/utils/processImage";

// ======================================
// MOCK CLOUDINARY
// ======================================

const cloudinaryMock = vi.hoisted(() => ({
  configure: vi.fn(),
  uploadStream: vi.fn(),
  destroy: vi.fn(),
}));

vi.mock("../../src/config/cloudinary", () => ({
  default: {
    uploader: {
      upload_stream: cloudinaryMock.uploadStream,
      destroy: cloudinaryMock.destroy,
    },
  },

  configureCloudinary: cloudinaryMock.configure,
}));

let uploadedBuffer: Buffer | undefined;

beforeEach(() => {
  vi.resetAllMocks();

  uploadedBuffer = undefined;

  cloudinaryMock.uploadStream.mockImplementation(
    (options, callback) => ({
      on: vi.fn(),

      end: (buffer: Buffer) => {
        uploadedBuffer = buffer;

        callback(
          undefined,
          createCloudinaryResult({
            public_id: options.public_id,
          }),
        );
      },
    }),
  );

  cloudinaryMock.destroy.mockResolvedValue({
    result: "ok",
  });
});

// ======================================
// SUCCESSFUL IMAGE UPLOAD
// ======================================

describe("Cloudinary image upload service", () => {
  it.each([
    "jpeg",
    "png",
    "webp",
  ] as const)(
    "should upload a valid %s image",
    async (format) => {
      const buffer = await createTestImage(format);

      const result = await uploadImage(
        buffer,
        "restaurants",
      );

      expect(result.format).toBe("webp");

      expect(result.width).toBe(300);
      expect(result.height).toBe(200);

      expect(result.bytes).toBe(1024);

      expect(result.publicId).toMatch(
        /^foodnest\/restaurants\//,
      );

      expect(cloudinaryMock.configure)
        .toHaveBeenCalledTimes(1);

      expect(cloudinaryMock.uploadStream)
        .toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    "restaurants",
    "menu-items",
  ] as const)(
    "should use the correct category %s",
    async (category) => {
      const buffer = await createTestImage();

      const result = await uploadImage(
        buffer,
        category,
      );

      expect(result.publicId).toMatch(
        new RegExp(`^foodnest/${category}/`),
      );
    },
  );

  it("should generate unique public IDs", async () => {
    const buffer = await createTestImage();

    const first = await uploadImage(
      buffer,
      "restaurants",
    );

    const second = await uploadImage(
      buffer,
      "restaurants",
    );

    expect(first.publicId)
      .not.toBe(second.publicId);
  });

  it("should configure secure upload options", async () => {
    const buffer = await createTestImage();

    await uploadImage(buffer, "restaurants");

    expect(cloudinaryMock.uploadStream)
      .toHaveBeenCalledWith(
        expect.objectContaining({
          resource_type: "image",
          overwrite: false,
          format: "webp",
          timeout: 60000,
        }),
        expect.any(Function),
      );
  });

  it("should upload an optimized WebP buffer", async () => {
    const buffer = await createTestImage("png");

    await uploadImage(buffer, "restaurants");

    expect(uploadedBuffer).toBeDefined();

    const metadata = await sharp(
      uploadedBuffer!,
    ).metadata();

    expect(metadata.format).toBe("webp");
  });

  it("should resize oversized image dimensions", async () => {
    const buffer = await createTestImage(
      "png",
      3200,
      1600,
    );

    await uploadImage(buffer, "restaurants");

    const metadata = await sharp(
      uploadedBuffer!,
    ).metadata();

    expect(metadata.width).toBe(1600);
    expect(metadata.height).toBe(800);
  });

  it("should not enlarge small images", async () => {
    const buffer = await createTestImage(
      "png",
      100,
      50,
    );

    await uploadImage(buffer, "restaurants");

    const metadata = await sharp(
      uploadedBuffer!,
    ).metadata();

    expect(metadata.width).toBe(100);
    expect(metadata.height).toBe(50);
  });
});

// ======================================
// INVALID IMAGE PROCESSING
// ======================================

describe("Image validation before Cloudinary upload", () => {
  it("should reject an empty image", async () => {
    await expect(
      uploadImage(
        Buffer.alloc(0),
        "restaurants",
      ),
    ).rejects.toBeInstanceOf(
      ImageProcessingError,
    );

    expect(cloudinaryMock.uploadStream)
      .not.toHaveBeenCalled();
  });

  it("should reject corrupted images", async () => {
    await expect(
      uploadImage(
        Buffer.from("Invalid image content"),
        "restaurants",
      ),
    ).rejects.toBeInstanceOf(
      ImageProcessingError,
    );

    expect(cloudinaryMock.uploadStream)
      .not.toHaveBeenCalled();
  });

  it.each(["gif", "tiff"] as const)(
    "should reject unsupported %s images",
    async (format) => {
      const buffer = await createTestImage(format);

      await expect(
        uploadImage(buffer, "restaurants"),
      ).rejects.toBeInstanceOf(
        ImageProcessingError,
      );

      expect(cloudinaryMock.uploadStream)
        .not.toHaveBeenCalled();
    },
  );

  it("should reject files larger than 5 MB", async () => {
    const buffer = Buffer.alloc(
      5 * 1024 * 1024 + 1,
    );

    await expect(
      uploadImage(buffer, "restaurants"),
    ).rejects.toThrow("Invalid image size");

    expect(cloudinaryMock.uploadStream)
      .not.toHaveBeenCalled();
  });

  it("should reject excessive image dimensions", async () => {
    const buffer = await createTestImage(
      "png",
      5001,
      5000,
    );

    await expect(
      uploadImage(buffer, "restaurants"),
    ).rejects.toBeInstanceOf(
      ImageProcessingError,
    );

    expect(cloudinaryMock.uploadStream)
      .not.toHaveBeenCalled();
  });
});

// ======================================
// CLOUDINARY FAILURES
// ======================================

describe("Cloudinary upload failures", () => {
  it("should propagate gateway errors", async () => {
    cloudinaryMock.uploadStream.mockImplementation(
      (_options, callback) => ({
        on: vi.fn(),

        end: () => {
          callback(
            new Error("Cloudinary unavailable"),
          );
        },
      }),
    );

    const buffer = await createTestImage();

    await expect(
      uploadImage(buffer, "restaurants"),
    ).rejects.toThrow("Cloudinary unavailable");
  });

  it("should reject missing upload results", async () => {
    cloudinaryMock.uploadStream.mockImplementation(
      (_options, callback) => ({
        on: vi.fn(),

        end: () => {
          callback(undefined, undefined);
        },
      }),
    );

    const buffer = await createTestImage();

    await expect(
      uploadImage(buffer, "restaurants"),
    ).rejects.toThrow(
      "Cloudinary returned no upload result",
    );
  });

  it("should handle upload stream errors", async () => {
    cloudinaryMock.uploadStream.mockImplementation(
      () => {
        let errorHandler:
          | ((error: Error) => void)
          | undefined;

        return {
          on: (
            event: string,
            handler: (error: Error) => void,
          ) => {
            if (event === "error") {
              errorHandler = handler;
            }
          },

          end: () => {
            errorHandler?.(
              new Error("Stream failure"),
            );
          },
        };
      },
    );

    const buffer = await createTestImage();

    await expect(
      uploadImage(buffer, "restaurants"),
    ).rejects.toThrow("Stream failure");
  });
});

// ======================================
// MANAGED IMAGE DELETION
// ======================================

describe("Cloudinary image deletion", () => {
  it.each([
    "restaurants",
    "menu-items",
  ] as const)(
    "should delete managed %s images",
    async (category) => {
      const publicId = createPublicId(category);

      await deleteImage(publicId);

      expect(cloudinaryMock.destroy)
        .toHaveBeenCalledWith(
          publicId,
          {
            resource_type: "image",
            invalidate: true,
          },
        );
    },
  );

  it("should accept already deleted images", async () => {
    cloudinaryMock.destroy.mockResolvedValue({
      result: "not found",
    });

    await expect(
      deleteImage(createPublicId()),
    ).resolves.toBeUndefined();
  });

  it.each([
    "",
    "external/image",
    "foodnest/restaurants/invalid-id",
    "foodnest/users/123",
    "../restaurants/image",
    "https://example.com/image.webp",
  ])(
    "should reject unmanaged public ID %s",
    async (publicId) => {
      await expect(
        deleteImage(publicId),
      ).rejects.toThrow(
        "Invalid FoodNest image public ID",
      );

      expect(cloudinaryMock.destroy)
        .not.toHaveBeenCalled();
    },
  );

  it("should reject unsuccessful deletion results", async () => {
    cloudinaryMock.destroy.mockResolvedValue({
      result: "error",
    });

    await expect(
      deleteImage(createPublicId()),
    ).rejects.toThrow(
      "Failed to delete Cloudinary image",
    );
  });

  it("should propagate deletion API failures", async () => {
    cloudinaryMock.destroy.mockRejectedValue(
      new Error("Cloudinary unavailable"),
    );

    await expect(
      deleteImage(createPublicId()),
    ).rejects.toThrow(
      "Cloudinary unavailable",
    );
  });
});
