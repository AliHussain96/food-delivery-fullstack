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
  restaurantIdParamsSchema,
} from "../validators/paramSchemas";

import {
  getFavorites,
  addFavorite,
  removeFavorite,
  checkFavorite,
} from "../controllers/favoriteController";

const router = Router();

// ======================================
// AUTHENTICATION
// ======================================

router.use(protect);

// ======================================
// GET FAVORITE RESTAURANTS
// ======================================

router.get(
  "/",

  getFavorites,
);

// ======================================
// CHECK FAVORITE STATUS
// ======================================

router.get(
  "/check/:restaurantId",

  validateRequest({
    params: restaurantIdParamsSchema,
  }),

  checkFavorite,
);

// ======================================
// ADD FAVORITE RESTAURANT
// ======================================

router.post(
  "/:restaurantId",

  requireTrustedOrigin,

  validateRequest({
    params: restaurantIdParamsSchema,
  }),

  addFavorite,
);

// ======================================
// REMOVE FAVORITE RESTAURANT
// ======================================

router.delete(
  "/:restaurantId",

  requireTrustedOrigin,

  validateRequest({
    params: restaurantIdParamsSchema,
  }),

  removeFavorite,
);

export default router;
