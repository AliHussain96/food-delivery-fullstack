import type {
  Request,
  Response,
  NextFunction,
} from "express";

import { z } from "zod";

// ======================================
// VALIDATION SCHEMA INTERFACE
// ======================================

interface RequestSchemas {
  body?: z.ZodType;
  query?: z.ZodType;
  params?: z.ZodType;
}

// ======================================
// REQUEST VALIDATION MIDDLEWARE
// ======================================

export function validateRequest(
  schemas: RequestSchemas,
) {
  return (
    req: Request,
    res: Response,
    next: NextFunction,
  ): void => {
    const errors: {
      field: string;
      message: string;
    }[] = [];

    const sources = [
      "body",
      "query",
      "params",
    ] as const;

    const validated: Record<
      string,
      unknown
    > = {};

    for (const source of sources) {
      const schema = schemas[source];

      if (!schema) {
        continue;
      }

      const result = schema.safeParse(
        req[source],
      );

      if (!result.success) {
        for (const issue of result.error.issues) {
          errors.push({
            field: [
              source,
              ...issue.path.map(String),
            ].join("."),

            message: issue.message,
          });
        }

        continue;
      }

      validated[source] = result.data;
    }

    // Reject invalid requests

    if (errors.length > 0) {
      res.status(400).json({
        success: false,

        message: "Request validation failed",

        errors,
      });

      return;
    }

    // Store validated data without
    // overwriting Express 5 query getter

    res.locals.validated = validated;

    // Replace request body with
    // validated and normalized data

    if (schemas.body) {
      req.body = validated.body;
    }

    next();
  };
}
