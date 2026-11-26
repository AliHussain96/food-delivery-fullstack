import {
  rateLimit,
} from "express-rate-limit";

import type {
  AuthRequest,
} from "./authMiddleware";

export const uploadRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,

  limit: 20,

  standardHeaders: "draft-7",

  legacyHeaders: false,

  keyGenerator: (req) => {
    const authReq = req as AuthRequest;

    return authReq.userId
      ? `upload:${authReq.userId}`
      : "upload:unauthenticated";
  },

  message: {
    success: false,
    message:
      "Too many image upload requests. Please try again later.",
  },
});
