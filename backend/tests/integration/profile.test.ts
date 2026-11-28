import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
} from "vitest";

import request from "supertest";

import app from "../../src/app";

import User from "../../src/models/User";

import {
  connectTestDB,
  clearTestDB,
  disconnectTestDB,
} from "../setup/database";

import {
  createAuthenticatedUser,
  createTestUser,
  TEST_ORIGIN,
} from "../setup/authHelpers";

// ======================================
// DATABASE SETUP
// ======================================

beforeAll(async () => {
  await connectTestDB();

  await User.init();
});

afterEach(async () => {
  await clearTestDB();
});

afterAll(async () => {
  await disconnectTestDB();
});

// ======================================
// GET USER PROFILE
// ======================================

describe("GET /api/profile", () => {
  it("should return the authenticated user profile", async () => {
    const { user, userId, cookie } =
      await createAuthenticatedUser();

    const response = await request(app)
      .get("/api/profile")
      .set("Cookie", cookie);

    expect(response.status).toBe(200);

    expect(response.body.success).toBe(true);

    expect(response.body.data).toMatchObject({
      _id: userId,
      name: user.name,
      email: user.email,
      role: "customer",
    });

    expect(response.body.data.createdAt)
      .toBeDefined();

    expect(response.body.data.updatedAt)
      .toBeDefined();

    expect(response.body.data.password)
      .toBeUndefined();
  });

  it("should reject unauthenticated requests", async () => {
    const response = await request(app)
      .get("/api/profile");

    expect(response.status).toBe(401);

    expect(response.body.success).toBe(false);
  });

  it("should reject invalid authentication cookies", async () => {
    const response = await request(app)
      .get("/api/profile")
      .set(
        "Cookie",
        "foodnest_token=invalid-token",
      );

    expect(response.status).toBe(401);
  });

  it("should reject deleted user sessions", async () => {
    const { userId, cookie } =
      await createAuthenticatedUser();

    await User.findByIdAndDelete(userId);

    const response = await request(app)
      .get("/api/profile")
      .set("Cookie", cookie);

    expect(response.status).toBe(401);
  });

  it.each([
    "customer",
    "restaurant_owner",
    "delivery_partner",
    "admin",
  ] as const)(
    "should allow %s to access their own profile",
    async (role) => {
      const { cookie, userId } =
        await createAuthenticatedUser(role);

      const response = await request(app)
        .get("/api/profile")
        .set("Cookie", cookie);

      expect(response.status).toBe(200);

      expect(response.body.data._id)
        .toBe(userId);

      expect(response.body.data.role)
        .toBe(role);
    },
  );

  it("should not return another user's profile", async () => {
    const { cookie, userId } =
      await createAuthenticatedUser();

    const anotherUser =
      await createTestUser();

    const response = await request(app)
      .get("/api/profile")
      .query({
        userId: String(anotherUser._id),
      })
      .set("Cookie", cookie);

    expect(response.status).toBe(200);

    expect(response.body.data._id)
      .toBe(userId);

    expect(response.body.data._id)
      .not.toBe(String(anotherUser._id));
  });
});

// ======================================
// UPDATE USER PROFILE
// ======================================

describe("PATCH /api/profile", () => {
  it("should update the authenticated user's name", async () => {
    const { userId, cookie } =
      await createAuthenticatedUser();

    const response = await request(app)
      .patch("/api/profile")
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send({
        name: "Updated Customer",
      });

    expect(response.status).toBe(200);

    expect(response.body.success).toBe(true);

    expect(response.body.message).toBe(
      "Profile updated successfully",
    );

    expect(response.body.data.name).toBe(
      "Updated Customer",
    );

    const updatedUser =
      await User.findById(userId);

    expect(updatedUser?.name).toBe(
      "Updated Customer",
    );
  });

  it("should trim whitespace from the name", async () => {
    const { cookie } =
      await createAuthenticatedUser();

    const response = await request(app)
      .patch("/api/profile")
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send({
        name: "  Updated Name  ",
      });

    expect(response.status).toBe(200);

    expect(response.body.data.name).toBe(
      "Updated Name",
    );
  });

  it.each([
    "AB",
    "a".repeat(100),
  ])(
    "should accept valid boundary name lengths",
    async (name) => {
      const { cookie } =
        await createAuthenticatedUser();

      const response = await request(app)
        .patch("/api/profile")
        .set("Origin", TEST_ORIGIN)
        .set("Cookie", cookie)
        .send({ name });

      expect(response.status).toBe(200);

      expect(response.body.data.name)
        .toBe(name);
    },
  );

  it.each([
    "",
    "A",
    "   ",
    "a".repeat(101),
    12345,
    null,
  ])(
    "should reject invalid name: %s",
    async (name) => {
      const { cookie } =
        await createAuthenticatedUser();

      const response = await request(app)
        .patch("/api/profile")
        .set("Origin", TEST_ORIGIN)
        .set("Cookie", cookie)
        .send({ name });

      expect(response.status).toBe(400);

      expect(response.body.success)
        .toBe(false);
    },
  );

  it("should reject a missing name", async () => {
    const { cookie } =
      await createAuthenticatedUser();

    const response = await request(app)
      .patch("/api/profile")
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send({});

    expect(response.status).toBe(400);
  });

  it("should prevent unauthorized role changes", async () => {
    const { userId, cookie } =
      await createAuthenticatedUser();

    const response = await request(app)
      .patch("/api/profile")
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send({
        name: "Updated Name",
        role: "admin",
      });

    expect(response.status).toBe(400);

    const user = await User.findById(userId);

    expect(user?.role).toBe("customer");
  });

  it("should prevent unauthorized email changes", async () => {
    const { user, userId, cookie } =
      await createAuthenticatedUser();

    const response = await request(app)
      .patch("/api/profile")
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send({
        name: "Updated Name",
        email: "changed@example.com",
      });

    expect(response.status).toBe(400);

    const updatedUser =
      await User.findById(userId);

    expect(updatedUser?.email)
      .toBe(user.email);
  });

  it("should prevent password changes through the profile API", async () => {
    const { userId, cookie, password } =
      await createAuthenticatedUser();

    const response = await request(app)
      .patch("/api/profile")
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send({
        name: "Updated Name",
        password: "ChangedPassword123",
      });

    expect(response.status).toBe(400);

    const user = await User.findById(
      userId,
    ).select("+password");

    expect(user).not.toBeNull();

    expect(
      await user?.comparePassword(password),
    ).toBe(true);
  });

  it("should reject unauthenticated profile updates", async () => {
    const response = await request(app)
      .patch("/api/profile")
      .set("Origin", TEST_ORIGIN)
      .send({
        name: "Unauthorized Update",
      });

    expect(response.status).toBe(401);
  });

  it("should reject profile updates without a trusted origin", async () => {
    const { cookie } =
      await createAuthenticatedUser();

    const response = await request(app)
      .patch("/api/profile")
      .set("Cookie", cookie)
      .send({
        name: "Updated Name",
      });

    expect(response.status).toBe(403);
  });

  it("should reject profile updates from an untrusted origin", async () => {
    const { cookie } =
      await createAuthenticatedUser();

    const response = await request(app)
      .patch("/api/profile")
      .set("Cookie", cookie)
      .set(
        "Origin",
        "https://untrusted.example.com",
      )
      .send({
        name: "Updated Name",
      });

    expect(response.status).toBe(403);
  });

  it("should reject attempts to update another user's profile", async () => {
    const { cookie } =
      await createAuthenticatedUser();

    const anotherUser =
      await createTestUser();

    const response = await request(app)
      .patch("/api/profile")
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send({
        userId: String(anotherUser._id),
        name: "Unauthorized Name",
      });

    expect(response.status).toBe(400);

    const unchangedUser =
      await User.findById(anotherUser._id);

    expect(unchangedUser?.name)
      .toBe(anotherUser.name);
  });

  it("should reject NoSQL injection in profile updates", async () => {
    const { cookie } =
      await createAuthenticatedUser();

    const response = await request(app)
      .patch("/api/profile")
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send({
        name: {
          $ne: null,
        },
      });

    expect(response.status).toBe(400);

    expect(response.body.message).toBe(
      "Request contains invalid or unsafe input",
    );
  });
});
  