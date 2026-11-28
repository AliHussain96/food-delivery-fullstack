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

import mongoose from "mongoose";

import User from "../../src/models/User";
import Restaurant from "../../src/models/Restaurant";
import MenuItem from "../../src/models/MenuItem";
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
  getImageCleanupConfig,
  findCleanupCandidates,
  runImageCleanup,
} from "../../src/services/imageCleanupService";

import {
  deleteImage,
} from "../../src/services/imageUploadService";

vi.mock("../../src/services/imageUploadService", () => ({
  uploadImage: vi.fn(),
  deleteImage: vi.fn(),
}));

const HOUR = 60 * 60 * 1000;

let owner: Awaited<
  ReturnType<typeof createAuthenticatedUser>
>;

beforeAll(async () => {
  await connectTestDB();

  await Promise.all([
    User.init(),
    Restaurant.init(),
    MenuItem.init(),
    UploadedImage.init(),
  ]);
});

beforeEach(async () => {
  vi.stubEnv("IMAGE_CLEANUP_ENABLED", "true");
  vi.stubEnv("IMAGE_CLEANUP_DRY_RUN", "false");
  vi.stubEnv("IMAGE_CLEANUP_DELAY_HOURS", "24");
  vi.stubEnv("IMAGE_CLEANUP_BATCH_SIZE", "50");

  vi.mocked(deleteImage).mockReset();
  vi.mocked(deleteImage).mockResolvedValue(undefined);

  owner = await createAuthenticatedUser(
    "restaurant_owner",
  );
});

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();

  await clearTestDB();
});

afterAll(async () => {
  await disconnectTestDB();
});

// ======================================
// TEST HELPERS
// ======================================

async function createOldImage() {
  const image = await createTestUploadedImage(
    owner.userId,
  );

  await UploadedImage.collection.updateOne(
    { _id: image._id },
    {
      $set: {
        createdAt: new Date(Date.now() - 48 * HOUR),
      },
    },
  );

  return image;
}

function executeCleanup(limit = 50) {
  return runImageCleanup({
    dryRun: false,
    limit,
  });
}

// ======================================
// CLEANUP CONFIGURATION
// ======================================

describe("Image cleanup configuration", () => {
  it("should enforce minimum retention of 24 hours", () => {
    vi.stubEnv("IMAGE_CLEANUP_DELAY_HOURS", "1");

    expect(
      getImageCleanupConfig().delayHours,
    ).toBe(24);
  });

  it("should enforce maximum retention of 720 hours", () => {
    vi.stubEnv("IMAGE_CLEANUP_DELAY_HOURS", "1000");

    expect(
      getImageCleanupConfig().delayHours,
    ).toBe(720);
  });

  it("should use default retention for invalid configuration", () => {
    vi.stubEnv("IMAGE_CLEANUP_DELAY_HOURS", "invalid");

    expect(
      getImageCleanupConfig().delayHours,
    ).toBe(24);
  });

  it("should limit the cleanup batch size to 100", () => {
    vi.stubEnv("IMAGE_CLEANUP_BATCH_SIZE", "500");

    expect(
      getImageCleanupConfig().batchSize,
    ).toBe(100);
  });

  it("should enable dry-run for invalid configuration", () => {
    vi.stubEnv("IMAGE_CLEANUP_DRY_RUN", "invalid");

    expect(
      getImageCleanupConfig().dryRun,
    ).toBe(true);
  });

  it("should recognize disabled cleanup configuration", () => {
    vi.stubEnv("IMAGE_CLEANUP_ENABLED", "false");

    expect(
      getImageCleanupConfig().enabled,
    ).toBe(false);
  });
});

// ======================================
// CLEANUP ELIGIBILITY
// ======================================

describe("Image cleanup eligibility", () => {
  it("should find expired pending images", async () => {
    const image = await createOldImage();

    const candidates = await findCleanupCandidates();

    expect(
      candidates.map((item) => String(item._id)),
    ).toContain(String(image._id));
  });

  it("should preserve recent pending images", async () => {
    const image = await createTestUploadedImage(
      owner.userId,
    );

    const result = await executeCleanup();

    expect(result.deleted).toBe(0);

    expect(
      await UploadedImage.findById(image._id),
    ).not.toBeNull();
  });

  it("should delete expired pending images", async () => {
    const image = await createOldImage();

    const result = await executeCleanup();

    expect(result.deleted).toBe(1);

    expect(deleteImage)
      .toHaveBeenCalledWith(image.publicId);

    expect(
      await UploadedImage.findById(image._id),
    ).toBeNull();
  });

  it("should delete expired detached images", async () => {
    const image = await createTestUploadedImage(
      owner.userId,
      "restaurants",
      {
        status: "detached",
        detachedAt: new Date(
          Date.now() - 48 * HOUR,
        ),
      },
    );

    const result = await executeCleanup();

    expect(result.deleted).toBe(1);

    expect(
      await UploadedImage.findById(image._id),
    ).toBeNull();
  });

  it("should preserve recently detached images", async () => {
    await createTestUploadedImage(
      owner.userId,
      "restaurants",
      {
        status: "detached",
        detachedAt: new Date(),
      },
    );

    const result = await executeCleanup();

    expect(result.deleted).toBe(0);
    expect(deleteImage).not.toHaveBeenCalled();
  });

  it("should preserve attached images", async () => {
    const image = await createOldImage();

    await UploadedImage.updateOne(
      { _id: image._id },
      {
        $set: {
          status: "attached",
          attachedTo: new mongoose.Types.ObjectId(),
        },
      },
    );

    const result = await executeCleanup();

    expect(result.deleted).toBe(0);
    expect(deleteImage).not.toHaveBeenCalled();
  });

  it("should preserve images with attachment pointers", async () => {
    const image = await createOldImage();

    await UploadedImage.updateOne(
      { _id: image._id },
      {
        $set: {
          attachedTo: new mongoose.Types.ObjectId(),
        },
      },
    );

    const result = await executeCleanup();

    expect(result.deleted).toBe(0);
    expect(deleteImage).not.toHaveBeenCalled();
  });

  it("should respect the cleanup batch limit", async () => {
    await createOldImage();
    await createOldImage();
    await createOldImage();

    const result = await executeCleanup(2);

    expect(result.scanned).toBe(2);
    expect(result.deleted).toBe(2);

    expect(
      await UploadedImage.countDocuments(),
    ).toBe(1);
  });
});

// ======================================
// REFERENCE PROTECTION
// ======================================

describe("Image reference protection", () => {
  it.each([
    "imageId",
    "imagePublicId",
    "image",
    "transformedUrl",
  ])(
    "should protect restaurant references using %s",
    async (referenceType) => {
      const image = await createOldImage();

      const references: Record<string, unknown> = {
        image: "https://example.com/external.png",
      };

      if (referenceType === "imageId") {
        references.imageId = image._id;
      }

      if (referenceType === "imagePublicId") {
        references.imagePublicId = image.publicId;
      }

      if (referenceType === "image") {
        references.image = image.url;
      }

      if (referenceType === "transformedUrl") {
        references.image =
          `https://res.cloudinary.com/foodnest-test/image/upload/w_300/${image.publicId}.webp`;
      }

      await Restaurant.create({
        ownerId: owner.userId,
        name: "Protected Restaurant",
        cuisine: "Indian",
        description: "Fresh Indian food",
        deliveryTime: "25-35 mins",
        city: "Udaipur",
        area: "Hiran Magri",
        deliveryAreas: ["Hiran Magri"],
        ...references,
      });

      const result = await executeCleanup();

      expect(result.skipped).toBe(1);
      expect(result.deleted).toBe(0);

      expect(deleteImage)
        .not.toHaveBeenCalled();

      expect(
        await UploadedImage.findById(image._id),
      ).not.toBeNull();
    },
  );

  it("should protect menu item image references", async () => {
    const image = await createOldImage();

    const restaurant = await Restaurant.create({
      ownerId: owner.userId,
      name: "Test Restaurant",
      cuisine: "Indian",
      description: "Fresh food",
      deliveryTime: "25-35 mins",
      city: "Udaipur",
      area: "Hiran Magri",
      deliveryAreas: ["Hiran Magri"],
      image: "https://example.com/restaurant.png",
    });

    await MenuItem.create({
      restaurantId: restaurant._id,
      name: "Paneer Tikka",
      description: "Grilled paneer",
      price: 200,
      category: "Starters",
      isAvailable: true,
      image: image.url,
    });

    const result = await executeCleanup();

    expect(result.skipped).toBe(1);
    expect(result.deleted).toBe(0);

    expect(deleteImage)
      .not.toHaveBeenCalled();
  });
});

// ======================================
// DRY-RUN SAFETY
// ======================================

describe("Image cleanup dry-run safety", () => {
  it("should not delete images during dry-run", async () => {
    const image = await createOldImage();

    const result = await runImageCleanup({
      dryRun: true,
    });

    expect(result.dryRun).toBe(true);
    expect(result.candidates).toBe(1);
    expect(result.deleted).toBe(0);

    expect(deleteImage)
      .not.toHaveBeenCalled();

    const saved = await UploadedImage.findById(
      image._id,
    );

    expect(saved?.status).toBe("pending");
    expect(saved?.cleanupAttempts).toBe(0);
  });

  it("should prevent overriding configured dry-run", async () => {
    vi.stubEnv("IMAGE_CLEANUP_DRY_RUN", "true");

    await createOldImage();

    const result = await executeCleanup();

    expect(result.dryRun).toBe(true);
    expect(result.deleted).toBe(0);

    expect(deleteImage)
      .not.toHaveBeenCalled();
  });

  it("should default to dry-run without explicit options", async () => {
    await createOldImage();

    const result = await runImageCleanup();

    expect(result.dryRun).toBe(true);
    expect(result.deleted).toBe(0);
  });
});

// ======================================
// CLEANUP LEASES
// ======================================

describe("Image cleanup leases", () => {
  it("should preserve images with active cleanup leases", async () => {
    await createTestUploadedImage(
      owner.userId,
      "restaurants",
      {
        status: "deleting",
        cleanupLeaseUntil: new Date(
          Date.now() + HOUR,
        ),
      },
    );

    const result = await executeCleanup();

    expect(result.deleted).toBe(0);
    expect(deleteImage).not.toHaveBeenCalled();
  });

  it("should recover expired cleanup leases", async () => {
    const image = await createTestUploadedImage(
      owner.userId,
      "restaurants",
      {
        status: "deleting",
        cleanupLeaseUntil: new Date(
          Date.now() - HOUR,
        ),
      },
    );

    const result = await executeCleanup();

    expect(result.deleted).toBe(1);

    expect(
      await UploadedImage.findById(image._id),
    ).toBeNull();
  });

  it("should recover deleting images without lease metadata", async () => {
    await createTestUploadedImage(
      owner.userId,
      "restaurants",
      {
        status: "deleting",
      },
    );

    const result = await executeCleanup();

    expect(result.deleted).toBe(1);
  });
});

// ======================================
// FAILURE AND RETRY
// ======================================

describe("Image cleanup failure and retry", () => {
  it("should preserve metadata after Cloudinary failure", async () => {
    const image = await createOldImage();

    vi.mocked(deleteImage).mockRejectedValueOnce(
      new Error("Cloudinary unavailable"),
    );

    const result = await executeCleanup();

    expect(result.failed).toBe(1);
    expect(result.deleted).toBe(0);

    const saved = await UploadedImage.findById(
      image._id,
    );

    expect(saved?.status).toBe("deleting");
    expect(saved?.cleanupAttempts).toBe(1);

    expect(saved?.cleanupError)
      .toBe("Cloudinary unavailable");

    expect(saved?.cleanupToken)
      .toBeUndefined();

    expect(
      saved!.cleanupLeaseUntil!.getTime(),
    ).toBeGreaterThan(Date.now());
  });

  it("should prevent immediate retries", async () => {
    await createOldImage();

    vi.mocked(deleteImage).mockRejectedValueOnce(
      new Error("Temporary failure"),
    );

    await executeCleanup();

    const retry = await executeCleanup();

    expect(retry.deleted).toBe(0);
    expect(deleteImage).toHaveBeenCalledTimes(1);
  });

  it("should retry after the lease expires", async () => {
    const image = await createOldImage();

    vi.mocked(deleteImage).mockRejectedValueOnce(
      new Error("Temporary failure"),
    );

    await executeCleanup();

    await UploadedImage.updateOne(
      { _id: image._id },
      {
        $set: {
          cleanupLeaseUntil: new Date(
            Date.now() - 1000,
          ),
        },
      },
    );

    const retry = await executeCleanup();

    expect(retry.deleted).toBe(1);
    expect(deleteImage).toHaveBeenCalledTimes(2);

    expect(
      await UploadedImage.findById(image._id),
    ).toBeNull();
  });

  it("should continue cleanup after an individual failure", async () => {
    await createOldImage();
    await createOldImage();

    vi.mocked(deleteImage).mockRejectedValueOnce(
      new Error("Temporary failure"),
    );

    const result = await executeCleanup();

    expect(result.failed).toBe(1);
    expect(result.deleted).toBe(1);

    expect(
      await UploadedImage.countDocuments(),
    ).toBe(1);
  });
});

// ======================================
// CONCURRENT CLEANUP
// ======================================

describe("Concurrent image cleanup", () => {
  it("should prevent overlapping cleanup executions", async () => {
    await createOldImage();

    const results = await Promise.all([
      executeCleanup(),
      executeCleanup(),
    ]);

    expect(
      results.filter(
        (result) => result.alreadyRunning,
      ),
    ).toHaveLength(1);

    expect(deleteImage)
      .toHaveBeenCalledTimes(1);

    expect(
      await UploadedImage.countDocuments(),
    ).toBe(0);
  });
});
