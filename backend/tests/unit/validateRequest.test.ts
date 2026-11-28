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

import { z } from "zod";

import {
  validateRequest,
} from "../../src/middleware/validateRequest";

// ======================================
// CREATE MOCK REQUEST AND RESPONSE
// ======================================

function createMocks(
  body: unknown = {},
  query: unknown = {},
  params: unknown = {},
) {
  const req = {
    body,
    query,
    params,
  } as Request;

  const res = {
    locals: {},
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
// REQUEST VALIDATION TESTS
// ======================================

describe("Request validation middleware", () => {
  const bodySchema = z
    .object({
      name: z.string().trim().min(1),

      email: z.email(),
    })
    .strict();

  it("should accept a valid request body", () => {
    const { req, res, next } = createMocks({
      name: "FoodNest",
      email: "test@example.com",
    });

    validateRequest({
      body: bodySchema,
    })(req, res, next);

    expect(next).toHaveBeenCalledOnce();

    expect(res.status).not.toHaveBeenCalled();
  });

  it("should normalize validated body values", () => {
    const { req, res, next } = createMocks({
      name: "  FoodNest  ",
      email: "test@example.com",
    });

    validateRequest({
      body: bodySchema,
    })(req, res, next);

    expect(req.body.name).toBe("FoodNest");

    expect(
      res.locals.validated.body.name,
    ).toBe("FoodNest");

    expect(next).toHaveBeenCalledOnce();
  });

  it("should reject a missing required field", () => {
    const { req, res, next } = createMocks({
      name: "FoodNest",
    });

    validateRequest({
      body: bodySchema,
    })(req, res, next);

    expect(res.status).toHaveBeenCalledWith(400);

    expect(next).not.toHaveBeenCalled();
  });

  it("should reject an invalid email", () => {
    const { req, res, next } = createMocks({
      name: "FoodNest",
      email: "invalid-email",
    });

    validateRequest({
      body: bodySchema,
    })(req, res, next);

    expect(res.status).toHaveBeenCalledWith(400);

    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,

        message: "Request validation failed",

        errors: expect.arrayContaining([
          expect.objectContaining({
            field: "body.email",
          }),
        ]),
      }),
    );

    expect(next).not.toHaveBeenCalled();
  });

  it("should reject unexpected request fields", () => {
    const { req, res, next } = createMocks({
      name: "FoodNest",
      email: "test@example.com",
      role: "admin",
    });

    validateRequest({
      body: bodySchema,
    })(req, res, next);

    expect(res.status).toHaveBeenCalledWith(400);

    expect(next).not.toHaveBeenCalled();
  });

  it("should validate query parameters without overwriting them", () => {
    const { req, res, next } = createMocks(
      {},
      {
        page: "2",
      },
    );

    validateRequest({
      query: z.object({
        page: z.coerce
          .number()
          .int()
          .positive(),
      }),
    })(req, res, next);

    expect(
      res.locals.validated.query.page,
    ).toBe(2);

    expect(req.query.page).toBe("2");

    expect(next).toHaveBeenCalledOnce();
  });

  it("should reject invalid route parameters", () => {
    const { req, res, next } = createMocks(
      {},
      {},
      {
        id: "invalid",
      },
    );

    validateRequest({
      params: z.object({
        id: z
          .string()
          .regex(/^[a-fA-F0-9]{24}$/),
      }),
    })(req, res, next);

    expect(res.status).toHaveBeenCalledWith(400);

    expect(next).not.toHaveBeenCalled();
  });

  it("should collect errors from multiple request sources", () => {
    const { req, res, next } = createMocks(
      {},
      {
        page: "invalid",
      },
    );

    validateRequest({
      body: bodySchema,

      query: z.object({
        page: z.coerce.number().int(),
      }),
    })(req, res, next);

    expect(res.status).toHaveBeenCalledWith(400);

    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        errors: expect.arrayContaining([
          expect.objectContaining({
            field: "body.name",
          }),

          expect.objectContaining({
            field: "body.email",
          }),

          expect.objectContaining({
            field: "query.page",
          }),
        ]),
      }),
    );

    expect(next).not.toHaveBeenCalled();
  });

  it("should continue when no schemas are provided", () => {
    const { req, res, next } = createMocks();

    validateRequest({})(req, res, next);

    expect(next).toHaveBeenCalledOnce();

    expect(res.status).not.toHaveBeenCalled();
  });
});
