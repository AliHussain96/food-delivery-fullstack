import { z } from "zod";

import {
  objectIdSchema,
} from "./commonSchemas";

// Generic resource ID
export const idParamsSchema = z
  .object({
    id: objectIdSchema,
  })
  .strict();

// Restaurant ID
export const restaurantIdParamsSchema = z
  .object({
    restaurantId: objectIdSchema,
  })
  .strict();

// Restaurant and menu item IDs
export const ownerMenuParamsSchema = z
  .object({
    restaurantId: objectIdSchema,

    itemId: objectIdSchema,
  })
  .strict();

// Order ID
export const orderIdParamsSchema = z
  .object({
    orderId: objectIdSchema,
  })
  .strict();
