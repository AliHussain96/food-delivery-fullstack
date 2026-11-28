import type {
  Request,
  Response,
  NextFunction,
} from "express";

import {
  isTrustedOrigin,
} from "../config/corsConfig";

// ======================================
// REQUIRE TRUSTED REQUEST ORIGIN
// ======================================

export function requireTrustedOrigin(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const origin = req.get("origin");

  if (!isTrustedOrigin(origin)) {
    res.status(403).json({
      success: false,

      message:
        "Request origin is not allowed",
    });

    return;
  }

  next();
}
