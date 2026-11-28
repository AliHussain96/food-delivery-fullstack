import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import request from "supertest";
import sharp from "sharp";

import app from "../../src/app";
import User from "../../src/models/User";
import UploadedImage from "../../src/models/UploadedImage";

import {
  connectTestDB,
  clearTestDB,
  disconnectTestDB,
} from "../setup/database";

import {
  createAuthenticatedUser,
  TEST_ORIGIN,
} from "../setup/authHelpers";

import {
  createTestImage,
  createCloudinaryResult,
  MAX_IMAGE_SIZE,
} from "../setup/imageHelpers";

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

const RESTAURANT_URL =
  "/api/uploads/restaurant";

const MENU_URL =
  "/api/uploads/menu-item";

let owner: Awaited<
  ReturnType<typeof createAuthenticatedUser>
>;

// ======================================
// TEST SETUP
// ======================================

beforeAll(async () => {
  await connectTestDB();

  await User.init();
  await UploadedImage.init();
});

beforeEach(async () => {
  vi.resetAllMocks();

  owner = await createAuthenticatedUser(
    "restaurant_owner",
  );

  cloudinaryMock.uploadStream.mockImplementation(
    (options, callback) => ({
      on: vi.fn(),

      end: (buffer: Buffer) => {
        callback(
          undefined,
          createCloudinaryResult({
            public_id: options.public_id,
            bytes: buffer.length,
          }),
        );
      },
    }),
  );

  cloudinaryMock.destroy.mockResolvedValue({
    result: "ok",
  });
});

afterEach(async () => {
  vi.restoreAllMocks();
  await clearTestDB();
});

afterAll(async () => {
  await disconnectTestDB();
});

// ======================================
// REQUEST HELPERS
// ======================================

function upload(
  buffer: Buffer,

  url = RESTAURANT_URL,

  filename = "restaurant.png",

  contentType = "image/png",

  cookie = owner.cookie,
) {
  return request(app)
    .post(url)
    .set("Cookie", cookie)
    .set("Origin", TEST_ORIGIN)
    .attach("image", buffer, {
      filename,
      contentType,
    });
}

async function expectNoUploadedImages() {
  expect(
    await UploadedImage.countDocuments(),
  ).toBe(0);
}

// ======================================
// SUCCESSFUL IMAGE UPLOAD
// ======================================

describe("Successful image uploads", () => {
  it.each([
    ["jpeg", "image/jpeg"],
    ["png", "image/png"],
    ["webp", "image/webp"],
  ] as const)(
    "should upload a valid %s image",
    async (format, contentType) => {
      const buffer = await createTestImage(format);

      const response = await upload(
        buffer,
        RESTAURANT_URL,
        `restaurant.${format}`,
        contentType,
      );

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);

      expect(response.body.data.format)
        .toBe("webp");

      expect(response.body.data.status)
        .toBe("pending");

      expect(response.body.data.category)
        .toBe("restaurants");
    },
  );

  it("should upload a menu item image", async () => {
    const buffer = await createTestImage();

    const response = await upload(
      buffer,
      MENU_URL,
    );

    expect(response.status).toBe(201);

    expect(response.body.data.category)
      .toBe("menu-items");

    expect(response.body.data.publicId)
      .toMatch(/^foodnest\/menu-items\//);
  });

  it("should allow an admin to upload images", async () => {
    const admin = await createAuthenticatedUser(
      "admin",
    );

    const buffer = await createTestImage();

    const response = await upload(
      buffer,
      RESTAURANT_URL,
      "restaurant.png",
      "image/png",
      admin.cookie,
    );

    expect(response.status).toBe(201);

    const image = await UploadedImage.findById(
      response.body.data.imageId,
    );

    expect(String(image?.uploadedBy))
      .toBe(admin.userId);
  });

  it("should persist image ownership", async () => {
    const buffer = await createTestImage();

    const response = await upload(buffer);

    expect(response.status).toBe(201);

    const image = await UploadedImage.findById(
      response.body.data.imageId,
    );

    expect(image).not.toBeNull();

    expect(String(image?.uploadedBy))
      .toBe(owner.userId);

    expect(image?.status).toBe("pending");

    expect(image?.attachedTo).toBeUndefined();
  });

  it("should persist image metadata", async () => {
    const buffer = await createTestImage();

    const response = await upload(buffer);

    expect(response.status).toBe(201);

    const image = await UploadedImage.findById(
      response.body.data.imageId,
    );

    expect(image?.publicId)
      .toBe(response.body.data.publicId);

    expect(image?.url)
      .toBe(response.body.data.url);

    expect(image?.width).toBe(300);
    expect(image?.height).toBe(200);
    expect(image?.format).toBe("webp");

    expect(image?.bytes).toBeGreaterThan(0);
    expect(image?.cleanupAttempts).toBe(0);
  });

  it("should generate unique IDs for multiple uploads", async () => {
    const buffer = await createTestImage();

    const first = await upload(buffer);
    const second = await upload(buffer);

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);

    expect(first.body.data.imageId)
      .not.toBe(second.body.data.imageId);

    expect(first.body.data.publicId)
      .not.toBe(second.body.data.publicId);

    expect(
      await UploadedImage.countDocuments(),
    ).toBe(2);
  });
});

// ======================================
// MULTIPART VALIDATION
// ======================================

describe("Image upload request validation", () => {
  it("should reject JSON upload requests", async () => {
    const response = await request(app)
      .post(RESTAURANT_URL)
      .set("Cookie", owner.cookie)
      .set("Origin", TEST_ORIGIN)
      .send({
        image: "invalid-image",
      });

    expect(response.status).toBe(415);

    await expectNoUploadedImages();
  });

  it("should reject missing images", async () => {
    const response = await request(app)
      .post(RESTAURANT_URL)
      .set("Cookie", owner.cookie)
      .set("Origin", TEST_ORIGIN)
      .field("description", "No image");

    expect(response.status).toBe(400);

    await expectNoUploadedImages();
  });

  it("should reject empty image files", async () => {
    const response = await upload(
      Buffer.alloc(0),
    );

    expect(response.status).toBe(400);

    await expectNoUploadedImages();
  });

  it("should reject incorrect file field names", async () => {
    const buffer = await createTestImage();

    const response = await request(app)
      .post(RESTAURANT_URL)
      .set("Cookie", owner.cookie)
      .set("Origin", TEST_ORIGIN)
      .attach("file", buffer, {
        filename: "restaurant.png",
        contentType: "image/png",
      });

    expect(response.status).toBe(400);

    await expectNoUploadedImages();
  });

  it("should reject multiple image files", async () => {
    const buffer = await createTestImage();

    const response = await request(app)
      .post(RESTAURANT_URL)
      .set("Cookie", owner.cookie)
      .set("Origin", TEST_ORIGIN)
      .attach("image", buffer, "first.png")
      .attach("image", buffer, "second.png");

    expect(response.status).toBe(400);

    await expectNoUploadedImages();
  });

  it("should reject images larger than 5 MB", async () => {
    const buffer = Buffer.alloc(
      MAX_IMAGE_SIZE + 1,
    );

    const response = await upload(buffer);

    expect(response.status).toBe(413);

    expect(response.body.message)
      .toBe("Image size cannot exceed 5 MB");

    expect(cloudinaryMock.uploadStream)
      .not.toHaveBeenCalled();

    await expectNoUploadedImages();
  });
});

// ======================================
// IMAGE FORMAT VALIDATION
// ======================================

describe("Image format validation", () => {
  it.each([
    ["image/gif", "image.gif"],
    ["image/svg+xml", "image.svg"],
    ["application/pdf", "file.pdf"],
    ["text/plain", "file.txt"],
    ["application/octet-stream", "file.bin"],
  ])(
    "should reject unsupported MIME type %s",
    async (contentType, filename) => {
      const buffer = Buffer.from(
        "Unsupported file content",
      );

      const response = await upload(
        buffer,
        RESTAURANT_URL,
        filename,
        contentType,
      );

      expect(response.status).toBe(400);

      expect(cloudinaryMock.uploadStream)
        .not.toHaveBeenCalled();

      await expectNoUploadedImages();
    },
  );

  it("should reject corrupted PNG images", async () => {
    const response = await upload(
      Buffer.from("Invalid PNG content"),
    );

    expect(response.status).toBe(400);

    expect(cloudinaryMock.uploadStream)
      .not.toHaveBeenCalled();

    await expectNoUploadedImages();
  });

  it("should reject GIF files disguised as PNG", async () => {
    const buffer = await createTestImage("gif");

    const response = await upload(
      buffer,
      RESTAURANT_URL,
      "fake.png",
      "image/png",
    );

    expect(response.status).toBe(400);

    expect(cloudinaryMock.uploadStream)
      .not.toHaveBeenCalled();

    await expectNoUploadedImages();
  });

  it("should reject SVG files disguised as PNG", async () => {
    const buffer = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg"
        width="100" height="100">
        <rect width="100" height="100"/>
      </svg>`,
    );

    const response = await upload(buffer);

    expect(response.status).toBe(400);

    await expectNoUploadedImages();
  });

  it("should reject excessive input dimensions", async () => {
    const buffer = await createTestImage(
      "png",
      5001,
      5000,
    );

    const response = await upload(buffer);

    expect(response.status).toBe(400);

    expect(cloudinaryMock.uploadStream)
      .not.toHaveBeenCalled();

    await expectNoUploadedImages();
  });

  it("should reject animated WebP images", async () => {
    // Two vertically stacked frames.
    const raw = Buffer.alloc(
      20 * 40 * 3,
      120,
    );

    raw.fill(
      220,
      20 * 20 * 3,
    );

    const animated = await sharp(raw, {
      raw: {
        width: 20,
        height: 40,
        channels: 3,
        pageHeight: 20,
      },
    })
      .webp({
        loop: 0,
        delay: [100, 100],
      })
      .toBuffer();

    const metadata = await sharp(animated)
      .metadata();

    expect(metadata.pages).toBeGreaterThan(1);

    const response = await upload(
      animated,
      RESTAURANT_URL,
      "animated.webp",
      "image/webp",
    );

    expect(response.status).toBe(400);

    expect(cloudinaryMock.uploadStream)
      .not.toHaveBeenCalled();

    await expectNoUploadedImages();
  });
});

// ======================================
// CLOUDINARY AND DATABASE FAILURES
// ======================================

describe("Image upload failure handling", () => {
  it("should handle Cloudinary upload failures", async () => {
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

    const response = await upload(buffer);

    expect(response.status).toBe(500);

    expect(response.body.message)
      .toBe("Unable to process or upload image");

    await expectNoUploadedImages();
  });

  it("should delete orphaned uploads after database failure", async () => {
    vi.spyOn(
      UploadedImage,
      "create",
    ).mockRejectedValueOnce(
      new Error("Database write failed"),
    );

    const buffer = await createTestImage();

    const response = await upload(buffer);

    expect(response.status).toBe(500);

    expect(cloudinaryMock.destroy)
      .toHaveBeenCalledTimes(1);

    expect(cloudinaryMock.destroy)
      .toHaveBeenCalledWith(
        expect.stringMatching(
          /^foodnest\/restaurants\//,
        ),
        {
          resource_type: "image",
          invalidate: true,
        },
      );

    await expectNoUploadedImages();
  });

  it("should handle orphan cleanup failures", async () => {
    vi.spyOn(
      UploadedImage,
      "create",
    ).mockRejectedValueOnce(
      new Error("Database write failed"),
    );

    cloudinaryMock.destroy.mockRejectedValueOnce(
      new Error("Cloudinary deletion failed"),
    );

    const buffer = await createTestImage();

    const response = await upload(buffer);

    expect(response.status).toBe(500);

    expect(cloudinaryMock.destroy)
      .toHaveBeenCalledTimes(1);

    await expectNoUploadedImages();
  });

  it("should allow another upload after failure", async () => {
    const buffer = await createTestImage();

    vi.spyOn(
      UploadedImage,
      "create",
    ).mockRejectedValueOnce(
      new Error("Temporary database failure"),
    );

    const failed = await upload(buffer);
    const retry = await upload(buffer);

    expect(failed.status).toBe(500);
    expect(retry.status).toBe(201);

    expect(
      await UploadedImage.countDocuments(),
    ).toBe(1);
  });
});
