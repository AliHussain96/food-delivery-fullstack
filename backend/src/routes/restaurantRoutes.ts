import { Router } from "express";

import {
  getRestaurants,
  getRestaurantById,
  createRestaurant,
  updateRestaurant,
  deleteRestaurant,
} from "../controllers/restaurantController";

import {
  getRestaurantRecommendations,
} from "../controllers/recommendationController";

import {
  protect,
  adminOnly,
} from "../middleware/authMiddleware";

import {
  requireTrustedOrigin,
} from "../middleware/requireTrustedOrigin";

import {
  validateRequest,
} from "../middleware/validateRequest";

import {
  idParamsSchema,
} from "../validators/paramSchemas";

import {
  createRestaurantSchema,
  updateRestaurantSchema,
} from "../validators/restaurantSchemas";

const router = Router();

// ======================================
// PUBLIC RESTAURANT ROUTES
// ======================================

// Existing advanced search and filters
router.get(
  "/",
  getRestaurants,
);

// Restaurant recommendations
router.get<{ id: string }>(
  "/:id/recommendations",

  validateRequest({
    params: idParamsSchema,
  }),

  getRestaurantRecommendations,
);

// Restaurant details
router.get(
  "/:id",

  validateRequest({
    params: idParamsSchema,
  }),

  getRestaurantById,
);

// ======================================
// ADMIN: CREATE RESTAURANT
// ======================================

router.post(
  "/",

  protect,

  adminOnly,

  requireTrustedOrigin,

  validateRequest({
    body: createRestaurantSchema,
  }),

  createRestaurant,
);

// ======================================
// ADMIN: UPDATE RESTAURANT
// ======================================

router.patch(
  "/:id",

  protect,

  adminOnly,

  requireTrustedOrigin,

  validateRequest({
    params: idParamsSchema,

    body: updateRestaurantSchema,
  }),

  updateRestaurant,
);

// ======================================
// ADMIN: DELETE RESTAURANT
// ======================================

router.delete(
  "/:id",

  protect,

  adminOnly,

  requireTrustedOrigin,

  validateRequest({
    params: idParamsSchema,
  }),

  deleteRestaurant,
);

export default router;
