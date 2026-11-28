import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import type {
  Response,
} from "express";

import jwt from "jsonwebtoken";

import User from "../../src/models/User";

import {
  protect,
  optionalAuth,
  type AuthRequest,
} from "../../src/middleware/authMiddleware";

import {
  generateAuthToken,
} from "../../src/utils/jwtUtils";

import {
  getJwtSecret,
} from "../../src/config/jwtConfig";

import {
  AUTH_COOKIE_NAME,
} from "../../src/config/cookieConfig";

// ======================================
// TEST CONSTANTS
// ======================================

const USER_ID =
  "507f1f77bcf86cd799439011";

// ======================================
// MOCK REQUEST AND RESPONSE
// ======================================

function createMocks(token?: unknown) {
  const req = {
    cookies:
      token === undefined
        ? {}
        : {
            [AUTH_COOKIE_NAME]: token,
          },
  } as AuthRequest;

  const res = {
    status: vi.fn().mockReturnThis(),

    json: vi.fn().mockReturnThis(),
  } as unknown as Response;

  const next = vi.fn();

  return {
    req,
    res,
    next,
  };
}

// ======================================
// MOCK USER DATABASE QUERY
// ======================================

function mockUserQuery(
  user: {
    _id: string;
    role:
      | "customer"
      | "restaurant_owner"
      | "delivery_partner"
      | "admin";
  } | null,
) {
  const select = vi
    .fn()
    .mockResolvedValue(user);

  const findById = vi
    .spyOn(User, "findById")
    .mockReturnValue({
      select,
    } as unknown as ReturnType<
      typeof User.findById
    >);

  return {
    findById,
    select,
  };
}

// ======================================
// MOCK DATABASE FAILURE
// ======================================

function mockDatabaseFailure() {
  vi.spyOn(User, "findById").mockReturnValue({
    select: vi
      .fn()
      .mockRejectedValue(
        new Error("Database unavailable"),
      ),
  } as unknown as ReturnType<
    typeof User.findById
  >);

  vi.spyOn(console, "error")
    .mockImplementation(() => {});
}

beforeEach(() => {
  vi.restoreAllMocks();
});

// ======================================
// MANDATORY AUTHENTICATION
// ======================================

describe("Mandatory authentication middleware", () => {
  it("should reject requests without authentication cookies", async () => {
    const { req, res, next } =
      createMocks();

    await protect(req, res, next);

    expect(res.status).toHaveBeenCalledWith(
      401,
    );

    expect(res.json).toHaveBeenCalledWith({
      success: false,

      message: "Please login first",
    });

    expect(next).not.toHaveBeenCalled();
  });

  it("should reject an empty authentication token", async () => {
    const { req, res, next } =
      createMocks("");

    await protect(req, res, next);

    expect(res.status).toHaveBeenCalledWith(
      401,
    );

    expect(next).not.toHaveBeenCalled();
  });

  it("should reject a non-string authentication token", async () => {
    const { req, res, next } =
      createMocks(12345);

    await protect(req, res, next);

    expect(res.status).toHaveBeenCalledWith(
      401,
    );

    expect(next).not.toHaveBeenCalled();
  });

  it("should reject a malformed JWT", async () => {
    const { req, res, next } =
      createMocks("invalid-token");

    await protect(req, res, next);

    expect(res.status).toHaveBeenCalledWith(
      401,
    );

    expect(res.json).toHaveBeenCalledWith({
      success: false,

      message: "Invalid or expired session",
    });

    expect(next).not.toHaveBeenCalled();
  });

  it("should reject an expired JWT", async () => {
    const token = jwt.sign(
      {
        userId: USER_ID,
      },

      getJwtSecret(),

      {
        algorithm: "HS256",

        expiresIn: -1,
      },
    );

    const { req, res, next } =
      createMocks(token);

    await protect(req, res, next);

    expect(res.status).toHaveBeenCalledWith(
      401,
    );

    expect(next).not.toHaveBeenCalled();
  });

  it("should reject a JWT signed with another secret", async () => {
    const token = jwt.sign(
      {
        userId: USER_ID,
      },

      "b".repeat(64),

      {
        algorithm: "HS256",

        expiresIn: 3600,
      },
    );

    const { req, res, next } =
      createMocks(token);

    await protect(req, res, next);

    expect(res.status).toHaveBeenCalledWith(
      401,
    );

    expect(next).not.toHaveBeenCalled();
  });

  it("should authenticate a valid customer", async () => {
    const token =
      generateAuthToken(USER_ID);

    const { findById, select } =
      mockUserQuery({
        _id: USER_ID,

        role: "customer",
      });

    const { req, res, next } =
      createMocks(token);

    await protect(req, res, next);

    expect(findById).toHaveBeenCalledWith(
      USER_ID,
    );

    expect(select).toHaveBeenCalledWith(
      "_id role",
    );

    expect(req.userId).toBe(USER_ID);

    expect(req.userRole).toBe("customer");

    expect(next).toHaveBeenCalledOnce();

    expect(res.status).not.toHaveBeenCalled();
  });

  it("should retrieve the current role from the database", async () => {
    const token =
      generateAuthToken(USER_ID);

    mockUserQuery({
      _id: USER_ID,

      role: "admin",
    });

    const { req, res, next } =
      createMocks(token);

    await protect(req, res, next);

    expect(req.userRole).toBe("admin");

    expect(next).toHaveBeenCalledOnce();
  });

  it("should reject a deleted user", async () => {
    const token =
      generateAuthToken(USER_ID);

    mockUserQuery(null);

    const { req, res, next } =
      createMocks(token);

    await protect(req, res, next);

    expect(res.status).toHaveBeenCalledWith(
      401,
    );

    expect(res.json).toHaveBeenCalledWith({
      success: false,

      message: "User no longer exists",
    });

    expect(next).not.toHaveBeenCalled();
  });

  it("should handle database failures", async () => {
    const token =
      generateAuthToken(USER_ID);

    mockDatabaseFailure();

    const { req, res, next } =
      createMocks(token);

    await protect(req, res, next);

    expect(res.status).toHaveBeenCalledWith(
      500,
    );

    expect(res.json).toHaveBeenCalledWith({
      success: false,

      message: "Authentication failed",
    });

    expect(next).not.toHaveBeenCalled();
  });
});

// ======================================
// OPTIONAL AUTHENTICATION
// ======================================

describe("Optional authentication middleware", () => {
  it("should allow anonymous requests", async () => {
    const { req, res, next } =
      createMocks();

    await optionalAuth(req, res, next);

    expect(req.userId).toBeUndefined();

    expect(req.userRole).toBeUndefined();

    expect(next).toHaveBeenCalledOnce();

    expect(res.status).not.toHaveBeenCalled();
  });

  it("should authenticate a valid user", async () => {
    const token =
      generateAuthToken(USER_ID);

    mockUserQuery({
      _id: USER_ID,

      role: "customer",
    });

    const { req, res, next } =
      createMocks(token);

    await optionalAuth(req, res, next);

    expect(req.userId).toBe(USER_ID);

    expect(req.userRole).toBe("customer");

    expect(next).toHaveBeenCalledOnce();
  });

  it("should continue anonymously for invalid tokens", async () => {
    const { req, res, next } =
      createMocks("invalid-token");

    await optionalAuth(req, res, next);

    expect(req.userId).toBeUndefined();

    expect(req.userRole).toBeUndefined();

    expect(next).toHaveBeenCalledOnce();

    expect(res.status).not.toHaveBeenCalled();
  });

  it("should continue anonymously for expired tokens", async () => {
    const token = jwt.sign(
      {
        userId: USER_ID,
      },

      getJwtSecret(),

      {
        algorithm: "HS256",

        expiresIn: -1,
      },
    );

    const { req, res, next } =
      createMocks(token);

    await optionalAuth(req, res, next);

    expect(req.userId).toBeUndefined();

    expect(req.userRole).toBeUndefined();

    expect(next).toHaveBeenCalledOnce();
  });

  it("should continue anonymously for deleted users", async () => {
    const token =
      generateAuthToken(USER_ID);

    mockUserQuery(null);

    const { req, res, next } =
      createMocks(token);

    await optionalAuth(req, res, next);

    expect(req.userId).toBeUndefined();

    expect(req.userRole).toBeUndefined();

    expect(next).toHaveBeenCalledOnce();
  });

  it("should remove previously attached unverified identity", async () => {
    const { req, res, next } =
      createMocks();

    req.userId = USER_ID;

    req.userRole = "admin";

    await optionalAuth(req, res, next);

    expect(req.userId).toBeUndefined();

    expect(req.userRole).toBeUndefined();

    expect(next).toHaveBeenCalledOnce();
  });

  it("should not silently ignore database failures", async () => {
    const token =
      generateAuthToken(USER_ID);

    mockDatabaseFailure();

    const { req, res, next } =
      createMocks(token);

    await optionalAuth(req, res, next);

    expect(res.status).toHaveBeenCalledWith(
      500,
    );

    expect(next).not.toHaveBeenCalled();
  });
});
