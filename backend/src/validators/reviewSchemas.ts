import { z } from "zod";

import {
  objectIdSchema,
} from "./commonSchemas";

// ======================================
// REVIEW RATING VALIDATION
// ======================================

export const reviewRatingSchema = z
  .number()
  .int({
    message: "Rating must be a whole number",
  })
  .min(1, {
    message: "Rating must be at least 1",
  })
  .max(5, {
    message: "Rating cannot exceed 5",
  });

// ======================================
// REVIEW COMMENT VALIDATION
// ======================================

export const reviewCommentSchema = z
  .string()
  .trim()
  .min(5, {
    message: "Comment must contain at least 5 characters",
  })
  .max(1000, {
    message: "Comment cannot exceed 1000 characters",
  });

// ======================================
// COMMON REVIEW FIELDS
// ======================================

const reviewFields = {
  rating: reviewRatingSchema,

  comment: reviewCommentSchema,
};

// ======================================
// CREATE REVIEW VALIDATION
// ======================================

export const createReviewSchema = z
  .object({
    restaurantId: objectIdSchema,

    ...reviewFields,
  })
  .strict();

// ======================================
// UPDATE REVIEW VALIDATION
// ======================================

export const updateReviewSchema = z
  .object(reviewFields)
  .strict();

// ======================================
// REVIEW ID PARAMETER VALIDATION
// ======================================

export const reviewIdParamsSchema = z
  .object({
    reviewId: objectIdSchema,
  })
  .strict();

// ======================================
// TYPES
// ======================================

export type CreateReviewInput = z.infer<
  typeof createReviewSchema
>;

export type UpdateReviewInput = z.infer<
  typeof updateReviewSchema
>;
