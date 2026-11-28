import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import type {
  Request,
  Response,
} from "express";

import {
  requireTrustedOrigin,
} from "../../src/middleware/requireTrustedOrigin";

// ======================================
// TEST CONFIGURATION
// ======================================

const TRUSTED_ORIGIN =
  "https://foodnest.example.com";

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "test");

  vi.stubEnv(
    "FRONTEND_URL",
    TRUSTED_ORIGIN,
  );
});

afterEach(() => {
  vi.unstubAllEnvs();
});

// ======================================
// CREATE MOCK REQUEST AND RESPONSE
// ======================================

function createMocks(
  origin?: string,
  method = "POST",
) {
  const req = {
    method,

    get: vi.fn((header: string) => {
      if (
        header.toLowerCase() === "origin"
      ) {
        return origin;
      }

      return undefined;
    }),
  } as unknown as Request;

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
// TRUSTED ORIGIN MIDDLEWARE TESTS
// ======================================

describe("Trusted origin middleware", () => {
  it("should accept requests from a trusted origin", () => {
    const { req, res, next } =
      createMocks(TRUSTED_ORIGIN);

    requireTrustedOrigin(req, res, next);

    expect(next).toHaveBeenCalledOnce();

    expect(res.status).not.toHaveBeenCalled();
  });

  it("should read the Origin request header", () => {
    const { req, res, next } =
      createMocks(TRUSTED_ORIGIN);

    requireTrustedOrigin(req, res, next);

    expect(req.get).toHaveBeenCalledWith(
      "origin",
    );
  });

  it("should reject requests from an untrusted origin", () => {
    const { req, res, next } = createMocks(
      "https://untrusted.example.com",
    );

    requireTrustedOrigin(req, res, next);

    expect(res.status).toHaveBeenCalledWith(
      403,
    );

    expect(res.json).toHaveBeenCalledWith({
      success: false,

      message: "Request origin is not allowed",
    });

    expect(next).not.toHaveBeenCalled();
  });

  it("should reject requests without an Origin header", () => {
    const { req, res, next } =
      createMocks();

    requireTrustedOrigin(req, res, next);

    expect(res.status).toHaveBeenCalledWith(
      403,
    );

    expect(next).not.toHaveBeenCalled();
  });

  it("should reject an empty Origin header", () => {
    const { req, res, next } =
      createMocks("");

    requireTrustedOrigin(req, res, next);

    expect(res.status).toHaveBeenCalledWith(
      403,
    );

    expect(next).not.toHaveBeenCalled();
  });

  it("should reject a null origin", () => {
    const { req, res, next } =
      createMocks("null");

    requireTrustedOrigin(req, res, next);

    expect(res.status).toHaveBeenCalledWith(
      403,
    );

    expect(next).not.toHaveBeenCalled();
  });

  it("should reject deceptive origin domains", () => {
    const { req, res, next } = createMocks(
      "https://foodnest.example.com.evil.example",
    );

    requireTrustedOrigin(req, res, next);

    expect(res.status).toHaveBeenCalledWith(
      403,
    );

    expect(next).not.toHaveBeenCalled();
  });

  it("should reject an origin with a different protocol", () => {
    const { req, res, next } = createMocks(
      "http://foodnest.example.com",
    );

    requireTrustedOrigin(req, res, next);

    expect(res.status).toHaveBeenCalledWith(
      403,
    );

    expect(next).not.toHaveBeenCalled();
  });

  it("should support multiple trusted origins", () => {
    vi.stubEnv(
      "FRONTEND_URL",
      `${TRUSTED_ORIGIN},https://admin.example.com`,
    );

    const { req, res, next } = createMocks(
      "https://admin.example.com",
    );

    requireTrustedOrigin(req, res, next);

    expect(next).toHaveBeenCalledOnce();
  });

  it.each([
    "GET",
    "HEAD",
    "POST",
    "PUT",
    "PATCH",
    "DELETE",
    "OPTIONS",
  ])("should accept trusted %s requests", (method) => {
    const { req, res, next } = createMocks(
      TRUSTED_ORIGIN,
      method,
    );

    requireTrustedOrigin(req, res, next);

    expect(next).toHaveBeenCalledOnce();

    expect(res.status).not.toHaveBeenCalled();
  });

  it.each([
    "GET",
    "HEAD",
    "POST",
    "PUT",
    "PATCH",
    "DELETE",
    "OPTIONS",
  ])("should reject untrusted %s requests", (method) => {
    const { req, res, next } = createMocks(
      "https://untrusted.example.com",
      method,
    );

    requireTrustedOrigin(req, res, next);

    expect(res.status).toHaveBeenCalledWith(
      403,
    );

    expect(next).not.toHaveBeenCalled();
  });
});
