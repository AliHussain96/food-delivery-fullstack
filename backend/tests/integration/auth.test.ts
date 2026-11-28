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
  AUTH_COOKIE_NAME,
} from "../../src/config/cookieConfig";

import {
  verifyAuthToken,
} from "../../src/utils/jwtUtils";

import {
  connectTestDB,
  clearTestDB,
  disconnectTestDB,
} from "../setup/database";

import {
  createAuthenticatedUser,
  createTestUser,
  TEST_ORIGIN,
  TEST_PASSWORD,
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
// REGISTRATION TESTS
// ======================================

describe("POST /api/auth/register", () => {
  it("should register a new customer securely", async () => {
    const response = await request(app)
      .post("/api/auth/register")
      .set("Origin", TEST_ORIGIN)
      .send({
        name: "  FoodNest Customer  ",
        email: "customer@example.com",
        password: TEST_PASSWORD,
      });

    expect(response.status).toBe(201);

    expect(response.body.success).toBe(true);

    expect(response.body.data).toMatchObject({
      name: "FoodNest Customer",
      email: "customer@example.com",
      role: "customer",
    });

    expect(response.body.data.password)
      .toBeUndefined();

    const user = await User.findOne({
      email: "customer@example.com",
    }).select("+password");

    expect(user).not.toBeNull();

    expect(user?.password)
      .not.toBe(TEST_PASSWORD);

    expect(
      await user?.comparePassword(
        TEST_PASSWORD,
      ),
    ).toBe(true);

    const cookies = response.get("Set-Cookie");

    expect(cookies).toBeDefined();

    const authCookie = cookies?.find(
      (cookie) =>
        cookie.startsWith(
          `${AUTH_COOKIE_NAME}=`,
        ),
    );

    expect(authCookie).toBeDefined();

    expect(authCookie).toContain("HttpOnly");

    expect(authCookie).toContain("SameSite=Lax");

    expect(authCookie).toContain("Path=/");

    expect(authCookie).toContain(
      "Max-Age=604800",
    );

    const token = authCookie!
      .split(";")[0]
      .slice(AUTH_COOKIE_NAME.length + 1);

    expect(
      verifyAuthToken(token).userId,
    ).toBe(response.body.data._id);
  });

  it("should reject duplicate email registration", async () => {
    const user = await createTestUser();

    const response = await request(app)
      .post("/api/auth/register")
      .set("Origin", TEST_ORIGIN)
      .send({
        name: "Duplicate User",
        email: user.email,
        password: TEST_PASSWORD,
      });

    expect(response.status).toBe(409);

    expect(response.body.message).toBe(
      "Email already registered",
    );

    expect(
      await User.countDocuments({
        email: user.email,
      }),
    ).toBe(1);
  });

  it("should reject invalid email addresses", async () => {
    const response = await request(app)
      .post("/api/auth/register")
      .set("Origin", TEST_ORIGIN)
      .send({
        name: "Test User",
        email: "invalid-email",
        password: TEST_PASSWORD,
      });

    expect(response.status).toBe(400);

    expect(response.body.success).toBe(false);

    expect(await User.countDocuments()).toBe(0);
  });

  it("should reject short passwords", async () => {
    const response = await request(app)
      .post("/api/auth/register")
      .set("Origin", TEST_ORIGIN)
      .send({
        name: "Test User",
        email: "test@example.com",
        password: "1234567",
      });

    expect(response.status).toBe(400);

    expect(await User.countDocuments()).toBe(0);
  });

  it("should prevent registration with an admin role", async () => {
    const response = await request(app)
      .post("/api/auth/register")
      .set("Origin", TEST_ORIGIN)
      .send({
        name: "Unauthorized Admin",
        email: "admin@example.com",
        password: TEST_PASSWORD,
        role: "admin",
      });

    expect(response.status).toBe(400);

    expect(await User.countDocuments()).toBe(0);
  });
});

// ======================================
// LOGIN TESTS
// ======================================

describe("POST /api/auth/login", () => {
  it("should authenticate valid credentials", async () => {
    const user = await createTestUser();

    const response = await request(app)
      .post("/api/auth/login")
      .set("Origin", TEST_ORIGIN)
      .send({
        email: user.email,
        password: TEST_PASSWORD,
      });

    expect(response.status).toBe(200);

    expect(response.body.success).toBe(true);

    expect(response.body.data).toMatchObject({
      _id: String(user._id),
      email: user.email,
      role: "customer",
    });

    expect(response.body.data.password)
      .toBeUndefined();

    expect(response.get("Set-Cookie"))
      .toBeDefined();
  });

  it("should reject incorrect passwords", async () => {
    const user = await createTestUser();

    const response = await request(app)
      .post("/api/auth/login")
      .set("Origin", TEST_ORIGIN)
      .send({
        email: user.email,
        password: "IncorrectPassword123",
      });

    expect(response.status).toBe(401);

    expect(response.body.message).toBe(
      "Invalid email or password",
    );

    expect(response.get("Set-Cookie"))
      .toBeUndefined();
  });

  it("should reject an unregistered email", async () => {
    const response = await request(app)
      .post("/api/auth/login")
      .set("Origin", TEST_ORIGIN)
      .send({
        email: "unknown@example.com",
        password: TEST_PASSWORD,
      });

    expect(response.status).toBe(401);

    expect(response.body.message).toBe(
      "Invalid email or password",
    );
  });

  it("should reject missing credentials", async () => {
    const response = await request(app)
      .post("/api/auth/login")
      .set("Origin", TEST_ORIGIN)
      .send({});

    expect(response.status).toBe(400);
  });

  it("should return the actual database role", async () => {
    const user = await createTestUser("admin");

    const response = await request(app)
      .post("/api/auth/login")
      .set("Origin", TEST_ORIGIN)
      .send({
        email: user.email,
        password: TEST_PASSWORD,
      });

    expect(response.status).toBe(200);

    expect(response.body.data.role).toBe(
      "admin",
    );
  });
});

// ======================================
// AUTHENTICATED USER TESTS
// ======================================

describe("GET /api/auth/me", () => {
  it("should return the authenticated user", async () => {
    const { user, cookie, userId } =
      await createAuthenticatedUser();

    const response = await request(app)
      .get("/api/auth/me")
      .set("Cookie", cookie);

    expect(response.status).toBe(200);

    expect(response.body.data).toMatchObject({
      _id: userId,
      name: user.name,
      email: user.email,
      role: "customer",
    });

    expect(response.body.data.password)
      .toBeUndefined();
  });

  it("should reject unauthenticated requests", async () => {
    const response = await request(app)
      .get("/api/auth/me");

    expect(response.status).toBe(401);
  });

  it("should reject invalid authentication cookies", async () => {
    const response = await request(app)
      .get("/api/auth/me")
      .set(
        "Cookie",
        `${AUTH_COOKIE_NAME}=invalid-token`,
      );

    expect(response.status).toBe(401);
  });

  it("should reject deleted user sessions", async () => {
    const { userId, cookie } =
      await createAuthenticatedUser();

    await User.findByIdAndDelete(userId);

    const response = await request(app)
      .get("/api/auth/me")
      .set("Cookie", cookie);

    expect(response.status).toBe(401);

    expect(response.body.message).toBe(
      "User no longer exists",
    );
  });

  it("should prevent authentication response caching", async () => {
    const { cookie } =
      await createAuthenticatedUser();

    const response = await request(app)
      .get("/api/auth/me")
      .set("Cookie", cookie);

    expect(response.status).toBe(200);

    expect(response.headers["cache-control"])
      .toBe("no-store");

    expect(response.headers["pragma"])
      .toBe("no-cache");

    expect(response.headers["expires"])
      .toBe("0");
  });
});

// ======================================
// LOGOUT TESTS
// ======================================

describe("POST /api/auth/logout", () => {
  it("should clear the authentication cookie", async () => {
    const { cookie } =
      await createAuthenticatedUser();

    const response = await request(app)
      .post("/api/auth/logout")
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send({});

    expect(response.status).toBe(200);

    expect(response.body.message).toBe(
      "Logged out successfully",
    );

    const cookies = response.get("Set-Cookie");

    const clearedCookie = cookies?.find(
      (value) =>
        value.startsWith(
          `${AUTH_COOKIE_NAME}=;`,
        ),
    );

    expect(clearedCookie).toBeDefined();

    expect(clearedCookie).toContain(
      "Expires=Thu, 01 Jan 1970",
    );
  });

  it("should allow logout without an existing session", async () => {
    const response = await request(app)
      .post("/api/auth/logout")
      .set("Origin", TEST_ORIGIN)
      .send({});

    expect(response.status).toBe(200);

    expect(response.body.success).toBe(true);
  });

  it("should allow logout with an invalid session", async () => {
    const response = await request(app)
      .post("/api/auth/logout")
      .set("Origin", TEST_ORIGIN)
      .set(
        "Cookie",
        `${AUTH_COOKIE_NAME}=invalid-token`,
      )
      .send({});

    expect(response.status).toBe(200);
  });

  it("should reject unexpected logout body fields", async () => {
    const response = await request(app)
      .post("/api/auth/logout")
      .set("Origin", TEST_ORIGIN)
      .send({
        userId: "unauthorized-user",
      });

    expect(response.status).toBe(400);
  });
});
