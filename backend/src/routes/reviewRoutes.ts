import { Router } from "express";

import {
  getRestaurantReviews,
  createReview,
  updateReview,
  deleteReview,
} from "../controllers/reviewController";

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
  createReviewSchema,
  updateReviewSchema,
  reviewIdParamsSchema,
} from "../validators/reviewSchemas";

const router = Router();

// ======================================
// PUBLIC RESTAURANT REVIEWS
// ======================================

router.get(
  "/restaurant/:restaurantId",

  validateRequest({
    params: restaurantIdParamsSchema,
  }),

  getRestaurantReviews,
);

// ======================================
// CREATE REVIEW
// ======================================

router.post(
  "/",

  protect,

  requireTrustedOrigin,

  validateRequest({
    body: createReviewSchema,
  }),

  createReview,
);

// ======================================
// UPDATE REVIEW
// ======================================

router.patch(
  "/:reviewId",

  protect,

  requireTrustedOrigin,

  validateRequest({
    params: reviewIdParamsSchema,

    body: updateReviewSchema,
  }),

  updateReview,
);

// ======================================
// DELETE REVIEW
// ======================================

router.delete(
  "/:reviewId",

  protect,

  requireTrustedOrigin,

  validateRequest({
    params: reviewIdParamsSchema,
  }),

  deleteReview,
);

export default router;
