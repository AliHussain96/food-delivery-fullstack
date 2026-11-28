import { Router } from "express";

import {
  protect,
} from "../middleware/authMiddleware";

import {
  requireTrustedOrigin,
} from "../middleware/requireTrustedOrigin";

import {
  validateRequest,
} from "../middleware/validateRequest";

import {
  updateProfileSchema,
} from "../validators/profileSchemas";

import {
  getProfile,
  updateProfile,
} from "../controllers/profileController";

const router = Router();

// ======================================
// AUTHENTICATION
// ======================================

router.use(protect);

// ======================================
// GET USER PROFILE
// ======================================

router.get(
  "/",

  getProfile,
);

// ======================================
// UPDATE USER PROFILE
// ======================================

router.patch(
  "/",

  requireTrustedOrigin,

  validateRequest({
    body: updateProfileSchema,
  }),

  updateProfile,
);

export default router;
