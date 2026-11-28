import type {
  Request,
  Response,
  NextFunction,
} from "express";

import {
  requireTrustedOrigin,
} from "./requireTrustedOrigin";

// ======================================
// SAFE HTTP METHODS
// ======================================

const SAFE_METHODS = new Set([
  "GET",
  "HEAD",
  "OPTIONS",
]);

// ======================================
// GLOBAL CSRF PROTECTION
// ======================================

export function csrfProtection(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const method =
    req.method.toUpperCase();

  // Allow read-only requests and
  // browser CORS preflight requests.

  if (SAFE_METHODS.has(method)) {
    next();

    return;
  }

  // Require a trusted origin for all
  // other HTTP request methods.

  requireTrustedOrigin(
    req,
    res,
    next,
  );
}
