import { rateLimit } from "express-rate-limit";

import type { AuthRequest } from "./authMiddleware";

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

// ======================================
// GENERAL API RATE LIMITER
// ======================================

export const generalApiLimiter = rateLimit({
  windowMs: 15 * MINUTE,
  limit: 300,

  standardHeaders: "draft-8",
  legacyHeaders: false,

  skip: (req) => {
    return (
      req.path === "/health" ||
      req.method === "OPTIONS"
    );
  },

  message: {
    success: false,
    message:
      "Too many requests. Please try again later.",
  },
});

// ======================================
// LOGIN RATE LIMITER
// ======================================

export const loginLimiter = rateLimit({
  windowMs: 15 * MINUTE,
  limit: 5,

  standardHeaders: "draft-8",
  legacyHeaders: false,

  skipSuccessfulRequests: true,

  message: {
    success: false,
    message:
      "Too many login attempts. Please try again after 15 minutes.",
  },
});

// ======================================
// REGISTRATION RATE LIMITER
// ======================================

export const registrationLimiter = rateLimit({
  windowMs: HOUR,
  limit: 5,

  standardHeaders: "draft-8",
  legacyHeaders: false,

  message: {
    success: false,
    message:
      "Too many registration attempts. Please try again later.",
  },
});

// ======================================
// PAYMENT INITIALIZATION RATE LIMITER
// ======================================

export const paymentCreateLimiter = rateLimit({
  windowMs: 15 * MINUTE,
  limit: 15,

  standardHeaders: "draft-8",
  legacyHeaders: false,

  keyGenerator: (req) => {
    const authReq = req as AuthRequest;

    return authReq.userId
      ? `payment-create:${authReq.userId}`
      : "payment-create:unauthenticated";
  },

  message: {
    success: false,
    message:
      "Too many payment initialization requests. Please try again later.",
  },
});

// ======================================
// PAYMENT VERIFICATION RATE LIMITER
// ======================================

export const paymentVerifyLimiter = rateLimit({
  windowMs: 15 * MINUTE,
  limit: 30,

  standardHeaders: "draft-8",
  legacyHeaders: false,

  keyGenerator: (req) => {
    const authReq = req as AuthRequest;

    return authReq.userId
      ? `payment-verify:${authReq.userId}`
      : "payment-verify:unauthenticated";
  },

  message: {
    success: false,
    message:
      "Too many payment verification requests. Please try again later.",
  },
});
