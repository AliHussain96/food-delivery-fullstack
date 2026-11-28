import { z } from "zod";

import {
  requiredTextSchema,
  priceSchema,
  booleanSchema,
} from "./commonSchemas";

import {
  imageFields,
  hasCreateImage,
  hasValidImageUpdate,
} from "./imageSchemas";

// ======================================
// COMMON MENU ITEM FIELDS
// ======================================

const menuFields = {
  name: requiredTextSchema(
    "Food item name",
    150,
  ),

  description: requiredTextSchema(
    "Description",
    5000,
  ),

  price: priceSchema,

  category: requiredTextSchema(
    "Category",
    100,
  ),

  isAvailable: booleanSchema.optional(),
};

// ======================================
// CREATE MENU ITEM
// ======================================

export const createMenuItemSchema = z
  .object({
    ...menuFields,

    ...imageFields,
  })
  .strict()
  .refine(hasCreateImage, {
    message:
      "An image URL or uploaded image ID is required",

    path: ["image"],
  });

// ======================================
// UPDATE MENU ITEM
// ======================================

export const updateMenuItemSchema = z
  .object({
    ...menuFields,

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

export type CreateMenuItemInput =
  z.infer<typeof createMenuItemSchema>;

export type UpdateMenuItemInput =
  z.infer<typeof updateMenuItemSchema>;
