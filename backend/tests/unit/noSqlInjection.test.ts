import {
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
  preventNoSqlInjection,
} from "../../src/middleware/noSqlInjectionMiddleware";

// ======================================
// CREATE MOCK REQUEST AND RESPONSE
// ======================================

function createMocks(
  body: unknown = {},
  query: unknown = {},
) {
  const req = {
    body,
    query,
  } as Request;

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
// NOSQL INJECTION PROTECTION TESTS
// ======================================

describe("NoSQL injection protection", () => {
  it("should accept a normal request", () => {
    const { req, res, next } = createMocks({
      name: "FoodNest",
      email: "test@example.com",
    });

    preventNoSqlInjection(req, res, next);

    expect(next).toHaveBeenCalledOnce();

    expect(res.status).not.toHaveBeenCalled();
  });

  it.each([
    "$ne",
    "$gt",
    "$regex",
    "$where",
    "user.name",
    "user[role]",
    "__proto__",
    "constructor",
    "prototype",
  ])("should reject unsafe key %s", (key) => {
    const { req, res, next } = createMocks({
      [key]: "invalid",
    });

    preventNoSqlInjection(req, res, next);

    expect(res.status).toHaveBeenCalledWith(400);

    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message:
        "Request contains invalid or unsafe input",
    });

    expect(next).not.toHaveBeenCalled();
  });

  it("should reject nested unsafe input", () => {
    const { req, res, next } = createMocks({
      user: {
        email: {
          $ne: null,
        },
      },
    });

    preventNoSqlInjection(req, res, next);

    expect(res.status).toHaveBeenCalledWith(400);

    expect(next).not.toHaveBeenCalled();
  });

  it("should reject unsafe input inside arrays", () => {
    const { req, res, next } = createMocks({
      items: [
        {
          name: {
            $regex: ".*",
          },
        },
      ],
    });

    preventNoSqlInjection(req, res, next);

    expect(res.status).toHaveBeenCalledWith(400);

    expect(next).not.toHaveBeenCalled();
  });

  it("should reject unsafe query parameters", () => {
    const { req, res, next } = createMocks(
      {},
      {
        $where: "invalid",
      },
    );

    preventNoSqlInjection(req, res, next);

    expect(res.status).toHaveBeenCalledWith(400);

    expect(next).not.toHaveBeenCalled();
  });

  it("should reject excessively nested objects", () => {
    let body: unknown = "value";

    for (let i = 0; i < 25; i++) {
      body = {
        nested: body,
      };
    }

    const { req, res, next } = createMocks(body);

    preventNoSqlInjection(req, res, next);

    expect(res.status).toHaveBeenCalledWith(400);

    expect(next).not.toHaveBeenCalled();
  });

  it("should reject requests exceeding the node limit", () => {
    const { req, res, next } = createMocks({
      items: Array.from(
        { length: 10001 },
        () => "value",
      ),
    });

    preventNoSqlInjection(req, res, next);

    expect(res.status).toHaveBeenCalledWith(400);

    expect(next).not.toHaveBeenCalled();
  });

  it("should allow special characters inside string values", () => {
    const { req, res, next } = createMocks({
      description:
        "Price: $20.00 [special offer]",
    });

    preventNoSqlInjection(req, res, next);

    expect(next).toHaveBeenCalledOnce();

    expect(res.status).not.toHaveBeenCalled();
  });

  it("should accept normal nested arrays and objects", () => {
    const { req, res, next } = createMocks({
      items: [
        {
          name: "Pizza",
          quantity: 2,
        },
      ],
    });

    preventNoSqlInjection(req, res, next);

    expect(next).toHaveBeenCalledOnce();

    expect(res.status).not.toHaveBeenCalled();
  });
});
