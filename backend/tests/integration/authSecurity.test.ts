import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
} from "vitest";

import request from "supertest";

import jwt from "jsonwebtoken";

import app from "../../src/app";

import User from "../../src/models/User";

import {
  AUTH_COOKIE_NAME,
} from "../../src/config/cookieConfig";

import {
  getJwtSecret,
} from "../../src/config/jwtConfig";

import {
  connectTestDB,
  clearTestDB,
  disconnectTestDB,
} from "../setup/database";

import {
  createAuthenticatedUser,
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
// CSRF PROTECTION TESTS
// ======================================

describe("Authentication CSRF protection", () => {
  it("should reject registration without an origin", async () => {
    const response = await request(app)
      .post("/api/auth/register")
      .send({
        name: "Test User",
        email: "test@example.com",
        password: TEST_PASSWORD,
      });

    expect(response.status).toBe(403);

    expect(response.body.message).toBe(
      "Request origin is not allowed",
    );
  });

  it("should reject registration from an untrusted origin", async () => {
    const response = await request(app)
      .post("/api/auth/register")
      .set(
        "Origin",
        "https://untrusted.example.com",
      )
      .send({
        name: "Test User",
        email: "test@example.com",
        password: TEST_PASSWORD,
      });

    expect(response.status).toBe(403);

    expect(await User.countDocuments())
      .toBe(0);
  });

  it("should reject login without an origin", async () => {
    const response = await request(app)
      .post("/api/auth/login")
      .send({
        email: "test@example.com",
        password: TEST_PASSWORD,
      });

    expect(response.status).toBe(403);
  });

  it("should reject logout from an untrusted origin", async () => {
    const { cookie } =
      await createAuthenticatedUser();

    const response = await request(app)
      .post("/api/auth/logout")
      .set("Cookie", cookie)
      .set(
        "Origin",
        "https://untrusted.example.com",
      )
      .send({});

    expect(response.status).toBe(403);

    expect(response.get("Set-Cookie"))
      .toBeUndefined();
  });

  it("should allow authenticated GET requests without an origin", async () => {
    const { cookie } =
      await createAuthenticatedUser();

    const response = await request(app)
      .get("/api/auth/me")
      .set("Cookie", cookie);

    expect(response.status).toBe(200);
  });

  it("should allow trusted CORS preflight requests", async () => {
    const response = await request(app)
      .options("/api/auth/login")
      .set("Origin", TEST_ORIGIN)
      .set(
        "Access-Control-Request-Method",
        "POST",
      );

    expect(response.status).toBe(204);

    expect(
      response.headers[
        "access-control-allow-origin"
      ],
    ).toBe(TEST_ORIGIN);

    expect(
      response.headers[
        "access-control-allow-credentials"
      ],
    ).toBe("true");
  });
});

// ======================================
// NOSQL INJECTION TESTS
// ======================================

describe("Authentication injection protection", () => {
  it("should reject NoSQL injection in login credentials", async () => {
    const response = await request(app)
      .post("/api/auth/login")
      .set("Origin", TEST_ORIGIN)
      .send({
        email: {
          $ne: null,
        },
        password: {
          $ne: null,
        },
      });

    expect(response.status).toBe(400);

    expect(response.body.message).toBe(
      "Request contains invalid or unsafe input",
    );
  });

  it("should reject NoSQL injection during registration", async () => {
    const response = await request(app)
      .post("/api/auth/register")
      .set("Origin", TEST_ORIGIN)
      .send({
        name: "Test User",
        email: {
          $regex: ".*",
        },
        password: TEST_PASSWORD,
      });

    expect(response.status).toBe(400);

    expect(await User.countDocuments())
      .toBe(0);
  });
});

// ======================================
// JWT SECURITY TESTS
// ======================================

describe("JWT authentication security", () => {
  it("should reject expired authentication tokens", async () => {
    const { userId } =
      await createAuthenticatedUser();

    const token = jwt.sign(
      {
        userId,
      },

      getJwtSecret(),

      {
        algorithm: "HS256",
        expiresIn: -1,
      },
    );

    const response = await request(app)
      .get("/api/auth/me")
      .set(
        "Cookie",
        `${AUTH_COOKIE_NAME}=${token}`,
      );

    expect(response.status).toBe(401);

    expect(response.body.message).toBe(
      "Invalid or expired session",
    );
  });

  it("should reject tokens signed with another secret", async () => {
    const { userId } =
      await createAuthenticatedUser();

    const token = jwt.sign(
      {
        userId,
      },

      "b".repeat(64),

      {
        algorithm: "HS256",
        expiresIn: 3600,
      },
    );

    const response = await request(app)
      .get("/api/auth/me")
      .set(
        "Cookie",
        `${AUTH_COOKIE_NAME}=${token}`,
      );

    expect(response.status).toBe(401);
  });

  it("should reject tokens using an unsupported algorithm", async () => {
    const { userId } =
      await createAuthenticatedUser();

    const token = jwt.sign(
      {
        userId,
      },

      getJwtSecret(),

      {
        algorithm: "HS384",
        expiresIn: 3600,
      },
    );

    const response = await request(app)
      .get("/api/auth/me")
      .set(
        "Cookie",
        `${AUTH_COOKIE_NAME}=${token}`,
      );

    expect(response.status).toBe(401);
  });

  it("should reject tokens with invalid user IDs", async () => {
    const token = jwt.sign(
      {
        userId: "invalid-user-id",
      },

      getJwtSecret(),

      {
        algorithm: "HS256",
        expiresIn: 3600,
      },
    );

    const response = await request(app)
      .get("/api/auth/me")
      .set(
        "Cookie",
        `${AUTH_COOKIE_NAME}=${token}`,
      );

    expect(response.status).toBe(401);
  });

  it("should use the current database role instead of token claims", async () => {
    const { userId } =
      await createAuthenticatedUser(
        "customer",
      );

    const token = jwt.sign(
      {
        userId,
        role: "admin",
      },

      getJwtSecret(),

      {
        algorithm: "HS256",
        expiresIn: 3600,
      },
    );

    const response = await request(app)
      .get("/api/auth/me")
      .set(
        "Cookie",
        `${AUTH_COOKIE_NAME}=${token}`,
      );

    expect(response.status).toBe(200);

    expect(response.body.data.role)
      .toBe("customer");
  });

  it("should not authenticate using only an Authorization header", async () => {
    const { token } =
      await createAuthenticatedUser();

    const response = await request(app)
      .get("/api/auth/me")
      .set(
        "Authorization",
        `Bearer ${token}`,
      );

    expect(response.status).toBe(401);
  });
});

// ======================================
// LOGIN RATE LIMITING
// ======================================

describe("Login rate limiting", () => {
  it("should block requests after five failed login attempts", async () => {
    for (let attempt = 0; attempt < 5; attempt++) {
      const response = await request(app)
        .post("/api/auth/login")
        .set("Origin", TEST_ORIGIN)
        .send({
          email: "unknown@example.com",
          password: "IncorrectPassword123",
        });

      expect(response.status).toBe(401);
    }

    const blockedResponse = await request(app)
      .post("/api/auth/login")
      .set("Origin", TEST_ORIGIN)
      .send({
        email: "unknown@example.com",
        password: "IncorrectPassword123",
      });

    expect(blockedResponse.status).toBe(429);

    expect(blockedResponse.body.message).toBe(
      "Too many login attempts. Please try again after 15 minutes.",
    );
  });
});
