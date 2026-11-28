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
  createUploadedImageResult,
} from "../setup/imageHelpers";

import {
  uploadImage,
  deleteImage,
} from "../../src/services/imageUploadService";

vi.mock("../../src/services/imageUploadService", () => ({
  uploadImage: vi.fn(),
  deleteImage: vi.fn(),
}));

const URL = "/api/uploads/restaurant";

let owner: Awaited<
  ReturnType<typeof createAuthenticatedUser>
>;

let buffer: Buffer;

beforeAll(async () => {
  await connectTestDB();

  await User.init();
  await UploadedImage.init();

  buffer = await createTestImage();
});

beforeEach(async () => {
  vi.resetAllMocks();

  owner = await createAuthenticatedUser(
    "restaurant_owner",
  );

  vi.mocked(uploadImage).mockImplementation(
    async (_buffer, category) =>
      createUploadedImageResult(category),
  );

  vi.mocked(deleteImage).mockResolvedValue(
    undefined,
  );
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
  cookie = owner.cookie,
  origin = TEST_ORIGIN,
) {
  return request(app)
    .post(URL)
    .set("Cookie", cookie)
    .set("Origin", origin)
    .attach("image", buffer, {
      filename: "restaurant.png",
      contentType: "image/png",
    });
}

async function expectNoUploads() {
  expect(uploadImage)
    .not.toHaveBeenCalled();

  expect(
    await UploadedImage.countDocuments(),
  ).toBe(0);
}

// ======================================
// AUTHENTICATION
// ======================================

describe("Image upload authentication", () => {
  it("should reject unauthenticated uploads", async () => {
    const response = await request(app)
      .post(URL)
      .set("Origin", TEST_ORIGIN)
      .attach("image", buffer, "image.png");

    expect(response.status).toBe(401);

    await expectNoUploads();
  });

  it("should reject invalid authentication cookies", async () => {
    const response = await upload(
      "foodnest_token=invalid-token",
    );

    expect(response.status).toBe(401);

    await expectNoUploads();
  });

  it("should reject deleted users", async () => {
    await User.deleteOne({
      _id: owner.userId,
    });

    const response = await upload();

    expect(response.status).toBe(401);

    await expectNoUploads();
  });
});

// ======================================
// ROLE AUTHORIZATION
// ======================================

describe("Image upload role authorization", () => {
  it.each([
    "customer",
    "delivery_partner",
  ] as const)(
    "should reject users with %s role",
    async (role) => {
      const user = await createAuthenticatedUser(
        role,
      );

      const response = await upload(
        user.cookie,
      );

      expect(response.status).toBe(403);

      await expectNoUploads();
    },
  );

  it("should allow restaurant owners", async () => {
    const response = await upload();

    expect(response.status).toBe(201);
  });

  it("should allow administrators", async () => {
    const admin = await createAuthenticatedUser(
      "admin",
    );

    const response = await upload(
      admin.cookie,
    );

    expect(response.status).toBe(201);
  });

  it("should enforce current database roles", async () => {
    await User.updateOne(
      { _id: owner.userId },
      {
        $set: {
          role: "customer",
        },
      },
    );

    const response = await upload();

    expect(response.status).toBe(403);

    await expectNoUploads();
  });
});

// ======================================
// ORIGIN PROTECTION
// ======================================

describe("Image upload origin protection", () => {
  it("should reject missing origins", async () => {
    const response = await request(app)
      .post(URL)
      .set("Cookie", owner.cookie)
      .attach("image", buffer, "image.png");

    expect(response.status).toBe(403);

    await expectNoUploads();
  });

  it.each([
    "https://malicious.example.com",
    "http://localhost:3000.evil.example.com",
    "null",
  ])(
    "should reject untrusted origin %s",
    async (origin) => {
      const response = await upload(
        owner.cookie,
        origin,
      );

      expect(response.status).toBe(403);

      await expectNoUploads();
    },
  );
});

// ======================================
// REQUEST VALIDATION
// ======================================

describe("Image upload request security", () => {
  it("should reject unexpected query parameters", async () => {
    const response = await request(app)
      .post(`${URL}?unexpected=true`)
      .set("Cookie", owner.cookie)
      .set("Origin", TEST_ORIGIN)
      .attach("image", buffer, "image.png");

    expect(response.status).toBe(400);

    await expectNoUploads();
  });

  it("should reject excessive multipart field sizes", async () => {
    const response = await request(app)
      .post(URL)
      .set("Cookie", owner.cookie)
      .set("Origin", TEST_ORIGIN)
      .field("description", "a".repeat(1025))
      .attach("image", buffer, "image.png");

    expect(response.status).toBe(400);

    await expectNoUploads();
  });

  it("should reject excessive multipart fields", async () => {
    const response = await request(app)
      .post(URL)
      .set("Cookie", owner.cookie)
      .set("Origin", TEST_ORIGIN)
      .field("field1", "value")
      .field("field2", "value")
      .field("field3", "value")
      .field("field4", "value")
      .field("field5", "value")
      .field("field6", "value")
      .attach("image", buffer, "image.png");

    expect(response.status).toBe(400);

    await expectNoUploads();
  });
});

// ======================================
// CONCURRENCY TEST HELPERS
// ======================================

function holdUploads(expectedCount: number) {
  let enteredCount = 0;

  let signalEntered!: () => void;
  let release!: () => void;

  const entered = new Promise<void>((resolve) => {
    signalEntered = resolve;
  });

  const released = new Promise<void>((resolve) => {
    release = resolve;
  });

  vi.mocked(uploadImage).mockImplementation(
    async (_buffer, category) => {
      enteredCount++;

      if (enteredCount === expectedCount) {
        signalEntered();
      }

      await released;

      return createUploadedImageResult(category);
    },
  );

  return {
    entered,
    release,
  };
}

async function waitForUploads(
  entered: Promise<void>,
) {
  let timer: ReturnType<typeof setTimeout>;

  try {
    await Promise.race([
      entered,

      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(
            new Error(
              "Expected uploads did not reach the service",
            ),
          );
        }, 10000);
      }),
    ]);
  } finally {
    clearTimeout(timer!);
  }
}

// ======================================
// PER-USER CONCURRENCY LIMIT
// ======================================

describe("Per-user upload concurrency", () => {
  it("should reject a third simultaneous upload", async () => {
    const gate = holdUploads(2);

    const activeRequests = Promise.all([
      upload(),
      upload(),
    ]);

    try {
      await waitForUploads(gate.entered);

      const rejected = await upload();

      expect(rejected.status).toBe(429);

      expect(rejected.headers["retry-after"])
        .toBe("5");

      expect(rejected.body.message).toBe(
        "Image upload service is busy. Please try again.",
      );

      expect(uploadImage)
        .toHaveBeenCalledTimes(2);
    } finally {
      gate.release();

      await activeRequests;
    }

    const completed = await activeRequests;

    expect(
      completed.map((response) => response.status),
    ).toEqual([201, 201]);

    expect(
      await UploadedImage.countDocuments(),
    ).toBe(2);
  });

  it("should release slots after successful uploads", async () => {
    const first = await upload();
    const second = await upload();
    const third = await upload();

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(third.status).toBe(201);
  });

  it("should release slots after upload failures", async () => {
    vi.mocked(uploadImage)
      .mockRejectedValueOnce(
        new Error("Temporary failure"),
      )
      .mockRejectedValueOnce(
        new Error("Temporary failure"),
      );

    const first = await upload();
    const second = await upload();
    const retry = await upload();

    expect(first.status).toBe(500);
    expect(second.status).toBe(500);
    expect(retry.status).toBe(201);

    expect(
      await UploadedImage.countDocuments(),
    ).toBe(1);
  });
});

// ======================================
// GLOBAL CONCURRENCY LIMIT
// ======================================

describe("Global upload concurrency", () => {
  it("should reject a fifth simultaneous upload", async () => {
    const secondOwner =
      await createAuthenticatedUser(
        "restaurant_owner",
      );

    const thirdOwner =
      await createAuthenticatedUser(
        "restaurant_owner",
      );

    const gate = holdUploads(4);

    const activeRequests = Promise.all([
      upload(owner.cookie),
      upload(owner.cookie),
      upload(secondOwner.cookie),
      upload(secondOwner.cookie),
    ]);

    try {
      await waitForUploads(gate.entered);

      const rejected = await upload(
        thirdOwner.cookie,
      );

      expect(rejected.status).toBe(429);

      expect(rejected.headers["retry-after"])
        .toBe("5");

      expect(rejected.body.message).toBe(
        "Image upload service is busy. Please try again.",
      );

      expect(uploadImage)
        .toHaveBeenCalledTimes(4);
    } finally {
      gate.release();

      await activeRequests;
    }

    const completed = await activeRequests;

    expect(
      completed.map((response) => response.status),
    ).toEqual([201, 201, 201, 201]);

    expect(
      await UploadedImage.countDocuments(),
    ).toBe(4);
  });
});
