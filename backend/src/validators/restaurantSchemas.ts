import { z } from "zod";

import {
  objectIdSchema,
  requiredTextSchema,
} from "./commonSchemas";

import {
  imageFields,
  hasCreateImage,
  hasValidImageUpdate,
} from "./imageSchemas";

// ======================================
// COMMON RESTAURANT FIELDS
// ======================================

const restaurantFields = {
  name: requiredTextSchema(
    "Restaurant name",
    150,
  ),

  cuisine: requiredTextSchema(
    "Cuisine",
    100,
  ),

  description: requiredTextSchema(
    "Description",
    5000,
  ),

  deliveryTime: requiredTextSchema(
    "Delivery time",
    100,
  ),
};

// ======================================
// LOCATION FIELDS
// ======================================

const locationFields = {
  city: z.string().trim().max(100),

  area: z.string().trim().max(100),

  deliveryAreas: z
    .array(
      requiredTextSchema(
        "Delivery area",
        100,
      ),
    )
    .max(100)
    .transform(
      (areas) => [...new Set(areas)],
    ),
};

// ======================================
// RATING AND REVIEW VALIDATION
// ======================================

const ratingSchema = z
  .number()
  .finite()
  .min(0)
  .max(5);

const totalReviewsSchema = z
  .number()
  .int()
  .min(0)
  .max(Number.MAX_SAFE_INTEGER);

// ======================================
// ADMIN: CREATE RESTAURANT
// ======================================

export const createRestaurantSchema = z
  .object({
    ...restaurantFields,

    ...imageFields,

    rating: ratingSchema.optional(),

    totalReviews:
      totalReviewsSchema.optional(),

    ownerId: objectIdSchema.optional(),

    city: locationFields.city.optional(),

    area: locationFields.area.optional(),

    deliveryAreas:
      locationFields.deliveryAreas.optional(),
  })
  .strict()
  .refine(hasCreateImage, {
    message:
      "An image URL or uploaded image ID is required",

    path: ["image"],
  });

// ======================================
// ADMIN: UPDATE RESTAURANT
// ======================================

export const updateRestaurantSchema = z
  .object({
    ...restaurantFields,

    ...locationFields,

    ...imageFields,

    // Accepted for compatibility with
    // the existing admin restaurant form.
    rating: ratingSchema.optional(),
  })
  .partial()
  .strict()
  .refine(hasValidImageUpdate, {
    message:
      "A replacement image URL is required",

    path: ["image"],
  })
  .refine(
    (data) =>
      Object.keys(data).some(
        (key) => key !== "rating",
      ),
    {
      message:
        "At least one editable field is required",
    },
  );

// ======================================
// OWNER: CREATE RESTAURANT
// ======================================

export const createOwnerRestaurantSchema = z
  .object({
    ...restaurantFields,

    ...imageFields,

    city: requiredTextSchema(
      "City",
      100,
    ),

    area: requiredTextSchema(
      "Area",
      100,
    ),

    deliveryAreas:
      locationFields.deliveryAreas.refine(
        (areas) => areas.length > 0,
        {
          message:
            "At least one delivery area is required",
        },
      ),
  })
  .strict()
  .refine(hasCreateImage, {
    message:
      "An image URL or uploaded image ID is required",

    path: ["image"],
  });

// ======================================
// OWNER: UPDATE RESTAURANT
// ======================================

export const updateOwnerRestaurantSchema = z
  .object({
    ...restaurantFields,

    ...locationFields,

    ...imageFields,
  })
  .partial()
  .strict()
  .refine(hasValidImageUpdate, {
    message:
      "A replacement image URL is required",

    path: ["image"],
  })
  .refine(
    (data) =>
      Object.keys(data).length > 0,
    {
      message:
        "At least one editable field is required",
    },
  );

// ======================================
// TYPESCRIPT TYPES
// ======================================

export type CreateRestaurantInput =
  z.infer<typeof createRestaurantSchema>;

export type UpdateRestaurantInput =
  z.infer<typeof updateRestaurantSchema>;

export type CreateOwnerRestaurantInput =
  z.infer<typeof createOwnerRestaurantSchema>;

export type UpdateOwnerRestaurantInput =
  z.infer<typeof updateOwnerRestaurantSchema>;
