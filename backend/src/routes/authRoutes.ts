import {
  Router,
  type Request,
  type Response,
  type NextFunction,
} from "express";

// ======================================
// AUTHENTICATION CONTROLLERS
// ======================================

import {
  register,
  login,
  logout,
} from "../controllers/authController";

// ======================================
// AUTHENTICATION MIDDLEWARE
// ======================================

import {
  protect,
  optionalAuth,
  type AuthRequest,
} from "../middleware/authMiddleware";

// ======================================
// TRUSTED ORIGIN PROTECTION
// ======================================

import {
  requireTrustedOrigin,
} from "../middleware/requireTrustedOrigin";

// ======================================
// RATE LIMITING
// ======================================

import {
  loginLimiter,
  registrationLimiter,
} from "../middleware/rateLimitMiddleware";

// ======================================
// REQUEST VALIDATION
// ======================================

import {
  validateRequest,
} from "../middleware/validateRequest";

import {
  registerSchema,
  loginSchema,
} from "../validators/authSchemas";

import {
  emptyBodySchema,
  emptyQuerySchema,
} from "../validators/requestSchemas";

// ======================================
// USER MODEL
// ======================================

import User from "../models/User";

const router = Router();

// ======================================
// PREVENT AUTHENTICATION RESPONSE CACHING
// ======================================

function preventAuthCaching(
  _req: Request,
  res: Response,
  next: NextFunction,
): void {
  res.setHeader(
    "Cache-Control",
    "no-store",
  );

  res.setHeader(
    "Pragma",
    "no-cache",
  );

  res.setHeader(
    "Expires",
    "0",
  );

  next();
}

router.use(preventAuthCaching);

// ======================================
// REGISTER USER
// POST /api/auth/register
// ======================================

router.post(
  "/register",

  requireTrustedOrigin,

  registrationLimiter,

  validateRequest({
    body: registerSchema,

    query: emptyQuerySchema,
  }),

  register,
);

// ======================================
// LOGIN USER
// POST /api/auth/login
// ======================================

router.post(
  "/login",

  requireTrustedOrigin,

  loginLimiter,

  validateRequest({
    body: loginSchema,

    query: emptyQuerySchema,
  }),

  login,
);

// ======================================
// LOGOUT USER
// POST /api/auth/logout
// ======================================

router.post(
  "/logout",

  requireTrustedOrigin,

  validateRequest({
    body: emptyBodySchema,

    query: emptyQuerySchema,
  }),

  optionalAuth,

  logout,
);

// ======================================
// GET AUTHENTICATED USER
// GET /api/auth/me
// ======================================

router.get(
  "/me",

  protect,

  validateRequest({
    query: emptyQuerySchema,
  }),

  async (
    req: AuthRequest,
    res: Response,
  ): Promise<void> => {
    try {
      const user = await User.findById(
        req.userId,
      ).select("name email role");

      if (!user) {
        res.status(404).json({
          success: false,

          message: "User not found",
        });

        return;
      }

      res.status(200).json({
        success: true,

        data: user,
      });
    } catch (error) {
      console.error(
        "Get authenticated user error:",
        error,
      );

      res.status(500).json({
        success: false,

        message:
          "Unable to fetch authenticated user",
      });
    }
  },
);

export default router;
