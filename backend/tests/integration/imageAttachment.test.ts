import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";

import mongoose from "mongoose";

import User from "../../src/models/User";
import UploadedImage from "../../src/models/UploadedImage";

import {
  connectTestDB,
  clearTestDB,
  disconnectTestDB,
} from "../setup/database";

import {
  createAuthenticatedUser,
} from "../setup/authHelpers";

import {
  createTestUploadedImage,
} from "../setup/imageHelpers";

import {
  resolveImageFields,
  withImageTransaction,
  buildImageUpdate,
  detachImage,
} from "../../src/services/imageAttachmentService";

type TestUser = Awaited<
  ReturnType<typeof createAuthenticatedUser>
>;

let owner: TestUser;
let otherOwner: TestUser;
let recordId: mongoose.Types.ObjectId;

beforeAll(async () => {
  await connectTestDB();

  await User.init();
  await UploadedImage.init();
});

beforeEach(async () => {
  owner = await createAuthenticatedUser(
    "restaurant_owner",
  );

  otherOwner = await createAuthenticatedUser(
    "restaurant_owner",
  );

  recordId = new mongoose.Types.ObjectId();
});

afterEach(async () => {
  await clearTestDB();
});

afterAll(async () => {
  await disconnectTestDB();
});

// ======================================
// TEST HELPER
// ======================================

function resolve(
  body: Record<string, unknown>,
  userId = owner.userId,
  category: "restaurants" | "menu-items" =
    "restaurants",
) {
  return withImageTransaction((session) =>
    resolveImageFields({
      userId,
      category,
      recordId,
      body,
      session,
    }),
  );
}

// ======================================
// SUCCESSFUL IMAGE ATTACHMENT
// ======================================

describe("Successful image attachment", () => {
  it("should attach a pending restaurant image", async () => {
    const image = await createTestUploadedImage(
      owner.userId,
    );

    const result = await resolve({
      imageId: String(image._id),
    });

    expect(result.image).toBe(image.url);

    expect(result.imagePublicId)
      .toBe(image.publicId);

    expect(String(result.imageId))
      .toBe(String(image._id));

    const updated = await UploadedImage.findById(
      image._id,
    );

    expect(updated?.status).toBe("attached");

    expect(String(updated?.attachedTo))
      .toBe(String(recordId));
  });

  it("should attach a menu item image", async () => {
    const image = await createTestUploadedImage(
      owner.userId,
      "menu-items",
    );

    const result = await resolve(
      {
        imageId: String(image._id),
      },
      owner.userId,
      "menu-items",
    );

    expect(result.image).toBe(image.url);

    const updated = await UploadedImage.findById(
      image._id,
    );

    expect(updated?.status).toBe("attached");
  });

  it("should use trusted database image metadata", async () => {
    const image = await createTestUploadedImage(
      owner.userId,
    );

    const result = await resolve({
      imageId: String(image._id),

      image: "https://example.com/fake.png",

      imagePublicId: "fake-public-id",
    });

    expect(result.image).toBe(image.url);

    expect(result.imagePublicId)
      .toBe(image.publicId);
  });

  it("should remove stale detachedAt metadata", async () => {
    const image = await createTestUploadedImage(
      owner.userId,
      "restaurants",
      {
        detachedAt: new Date(),
      },
    );

    await resolve({
      imageId: String(image._id),
    });

    const updated = await UploadedImage.findById(
      image._id,
    );

    expect(updated?.detachedAt).toBeUndefined();
  });
});

// ======================================
// OWNERSHIP AND AUTHORIZATION
// ======================================

describe("Image attachment ownership", () => {
  it("should reject another user's image", async () => {
    const image = await createTestUploadedImage(
      otherOwner.userId,
    );

    await expect(
      resolve({
        imageId: String(image._id),
      }),
    ).rejects.toMatchObject({
      name: "ImageAttachmentError",
      statusCode: 409,
    });

    const updated = await UploadedImage.findById(
      image._id,
    );

    expect(updated?.status).toBe("pending");
  });

  it("should reject an incorrect image category", async () => {
    const image = await createTestUploadedImage(
      owner.userId,
      "menu-items",
    );

    await expect(
      resolve({
        imageId: String(image._id),
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
    });
  });

  it("should reject nonexistent images", async () => {
    await expect(
      resolve({
        imageId: String(
          new mongoose.Types.ObjectId(),
        ),
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
    });
  });

  it.each([
    "",
    "invalid-user",
    "123",
  ])(
    "should reject invalid user ID %s",
    async (userId) => {
      await expect(
        resolve(
          {
            image: "https://example.com/image.png",
          },
          userId,
        ),
      ).rejects.toMatchObject({
        statusCode: 401,
      });
    },
  );

  it.each([
    "",
    "invalid-id",
    123,
    {},
    undefined,
  ])(
    "should reject invalid image ID %j",
    async (imageId) => {
      await expect(
        resolve({ imageId }),
      ).rejects.toMatchObject({
        statusCode: 400,
        message: "Invalid uploaded image ID",
      });
    },
  );
});

// ======================================
// IMAGE STATUS RESTRICTIONS
// ======================================

describe("Image status restrictions", () => {
  it.each([
    "attached",
    "detached",
    "deleting",
  ] as const)(
    "should reject images with %s status",
    async (status) => {
      const image = await createTestUploadedImage(
        owner.userId,
        "restaurants",
        { status },
      );

      await expect(
        resolve({
          imageId: String(image._id),
        }),
      ).rejects.toMatchObject({
        statusCode: 409,
      });

      const updated = await UploadedImage.findById(
        image._id,
      );

      expect(updated?.status).toBe(status);
    },
  );
});

// ======================================
// EXTERNAL IMAGE URL VALIDATION
// ======================================

describe("External image URL validation", () => {
  it.each([
    "https://example.com/image.png",
    "http://example.com/image.jpg",
  ])(
    "should accept external URL %s",
    async (image) => {
      const result = await resolve({ image });

      expect(result).toEqual({ image });
    },
  );

  it("should trim external image URLs", async () => {
    const result = await resolve({
      image: "  https://example.com/image.png  ",
    });

    expect(result.image)
      .toBe("https://example.com/image.png");
  });

  it.each([
    "",
    "   ",
    null,
    undefined,
    123,
    "invalid-url",
    "ftp://example.com/image.png",
    "javascript:alert(1)",
    "data:image/png;base64,abc",
    "https://user:password@example.com/image.png",
  ])(
    "should reject invalid external URL %j",
    async (image) => {
      await expect(
        resolve({ image }),
      ).rejects.toMatchObject({
        statusCode: 400,
      });
    },
  );

  it("should reject managed image URLs", async () => {
    const image = await createTestUploadedImage(
      owner.userId,
    );

    await expect(
      resolve({
        image: image.url,
      }),
    ).rejects.toMatchObject({
      statusCode: 400,

      message:
        "Managed FoodNest images must be attached using their image ID",
    });
  });

  it.each([
    "foodnest/restaurants/test.webp",
    "foodnest/menu-items/test.webp",
    "FOODNEST/RESTAURANTS/test.webp",
    "foodnest%2Frestaurants%2Ftest.webp",
    "foodnest%252Frestaurants%252Ftest.webp",
    "foodnest%25252Frestaurants%25252Ftest.webp",
  ])(
    "should reject managed image path %s",
    async (path) => {
      await expect(
        resolve({
          image: `https://example.com/${path}`,
        }),
      ).rejects.toMatchObject({
        statusCode: 400,
      });
    },
  );

  it("should reject managed URLs stored in the database", async () => {
    const url =
      "https://example.com/custom-image.webp";

    await createTestUploadedImage(
      owner.userId,
      "restaurants",
      { url },
    );

    await expect(
      resolve({ image: url }),
    ).rejects.toMatchObject({
      statusCode: 400,

      message:
        "Use the uploaded image ID for managed images",
    });
  });
});

// ======================================
// IMAGE DETACHMENT
// ======================================

describe("Image detachment", () => {
  it("should detach an attached image", async () => {
    const image = await createTestUploadedImage(
      owner.userId,
      "restaurants",
      {
        status: "attached",
        attachedTo: recordId,
      },
    );

    await withImageTransaction((session) =>
      detachImage(
        new mongoose.Types.ObjectId(
          String(image._id),
        ),
        "restaurants",
        recordId,
        session,
      ),
    );

    const updated = await UploadedImage.findById(
      image._id,
    );

    expect(updated?.status).toBe("detached");
    expect(updated?.detachedAt).toBeInstanceOf(Date);
    expect(updated?.attachedTo).toBeUndefined();
  });

  it("should not detach an image from another record", async () => {
    const image = await createTestUploadedImage(
      owner.userId,
      "restaurants",
      {
        status: "attached",
        attachedTo: new mongoose.Types.ObjectId(),
      },
    );

    await withImageTransaction((session) =>
      detachImage(
        new mongoose.Types.ObjectId(
          String(image._id),
        ),
        "restaurants",
        recordId,
        session,
      ),
    );

    const updated = await UploadedImage.findById(
      image._id,
    );

    expect(updated?.status).toBe("attached");
  });

  it("should not detach an incorrect category", async () => {
    const image = await createTestUploadedImage(
      owner.userId,
      "menu-items",
      {
        status: "attached",
        attachedTo: recordId,
      },
    );

    await withImageTransaction((session) =>
      detachImage(
        new mongoose.Types.ObjectId(
          String(image._id),
        ),
        "restaurants",
        recordId,
        session,
      ),
    );

    const updated = await UploadedImage.findById(
      image._id,
    );

    expect(updated?.status).toBe("attached");
  });

  it("should safely ignore an undefined image ID", async () => {
    await expect(
      withImageTransaction((session) =>
        detachImage(
          undefined,
          "restaurants",
          recordId,
          session,
        ),
      ),
    ).resolves.toBeUndefined();
  });
});

// ======================================
// IMAGE UPDATE GENERATION
// ======================================

describe("Image update generation", () => {
  it("should generate managed image fields", () => {
    const imageId =
      new mongoose.Types.ObjectId();

    const fields = {
      image: "https://example.com/image.webp",
      imageId,
      imagePublicId: "managed-public-id",
    };

    expect(buildImageUpdate(fields)).toEqual({
      $set: fields,
      $unset: {},
    });
  });

  it("should remove managed metadata for external URLs", () => {
    const image =
      "https://example.com/external.png";

    expect(
      buildImageUpdate({ image }),
    ).toEqual({
      $set: { image },

      $unset: {
        imageId: 1,
        imagePublicId: 1,
      },
    });
  });
});
