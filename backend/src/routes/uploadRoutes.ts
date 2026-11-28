import { Router } from "express";

// ======================================
// AUTHENTICATION AND AUTHORIZATION
// ======================================

import {
  protect,
  restaurantManagementAccess,
} from "../middleware/authMiddleware";

import {
  requireTrustedOrigin,
} from "../middleware/requireTrustedOrigin";

// ======================================
// IMAGE UPLOAD MIDDLEWARE
// ======================================

import {
  uploadSingleImage,
} from "../middleware/uploadMiddleware";

import {
  uploadRateLimit,
} from "../middleware/uploadRateLimit";

// ======================================
// REQUEST VALIDATION
// ======================================

import {
  validateRequest,
} from "../middleware/validateRequest";

import {
  emptyQuerySchema,
  uploadFieldsSchema,
} from "../validators/requestSchemas";

// ======================================
// UPLOAD CONTROLLERS
// ======================================

import {
  uploadRestaurantImage,
  uploadMenuItemImage,
} from "../controllers/uploadController";

const router = Router();

// ======================================
// SHARED SECURITY MIDDLEWARE
// ======================================

router.use(
  protect,
  restaurantManagementAccess,
  requireTrustedOrigin,
  uploadRateLimit,
);

// ======================================
// RESTAURANT IMAGE UPLOAD
// ======================================

router.post(
  "/restaurant",

  validateRequest({
    query: emptyQuerySchema,
  }),

  uploadSingleImage,

  validateRequest({
    body: uploadFieldsSchema,
  }),

  uploadRestaurantImage,
);

// ======================================
// MENU ITEM IMAGE UPLOAD
// ======================================

router.post(
  "/menu-item",

  validateRequest({
    query: emptyQuerySchema,
  }),

  uploadSingleImage,

  validateRequest({
    body: uploadFieldsSchema,
  }),

  uploadMenuItemImage,
);

export default router;
