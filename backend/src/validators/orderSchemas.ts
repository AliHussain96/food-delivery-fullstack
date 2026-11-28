import { z } from "zod";

import {
  objectIdSchema,
  requiredTextSchema,
} from "./commonSchemas";

// ======================================
// ORDER LIMITS
// ======================================

export const MAX_ORDER_ITEMS = 100;

export const MAX_ITEM_QUANTITY = 100;

// ======================================
// PAYMENT METHOD
// ======================================

export const paymentMethodSchema = z.enum([
  "COD",
  "RAZORPAY",
]);

// ======================================
// ORDER STATUS
// ======================================

export const orderStatusSchema = z.enum([
  "pending",
  "confirmed",
  "preparing",
  "ready_for_pickup",
  "out_for_delivery",
  "delivered",
  "cancelled",
]);

// ======================================
// ORDER ITEM
// ======================================

export const orderItemSchema = z.object({
  menuItemId: objectIdSchema,

  quantity: z
    .number()
    .int()
    .min(1)
    .max(MAX_ITEM_QUANTITY),
});

// ======================================
// ORDER ITEMS
// ======================================

export const orderItemsSchema = z
  .array(orderItemSchema)
  .min(1, "Your cart is empty")
  .max(
    MAX_ORDER_ITEMS,
    "Too many order items",
  )
  .superRefine((items, ctx) => {
    const quantities = new Map<string, number>();

    items.forEach((item, index) => {
      const id = item.menuItemId.toLowerCase();

      const total =
        (quantities.get(id) ?? 0) +
        item.quantity;

      if (total > MAX_ITEM_QUANTITY) {
        ctx.addIssue({
          code: "custom",

          path: [index, "quantity"],

          message:
            "Maximum quantity is 100 per menu item",
        });
      }

      quantities.set(id, total);
    });
  });

// ======================================
// CUSTOMER PHONE
// ======================================

const phoneSchema = z
  .string()
  .trim()
  .regex(
    /^[0-9]{10}$/,
    "Phone number must contain 10 digits",
  );

// ======================================
// DELIVERY LOCATION
// ======================================

const deliveryLocationSchema = z.object({
  city: requiredTextSchema(
    "City",
    100,
  ),

  area: requiredTextSchema(
    "Area",
    100,
  ),
});

// ======================================
// MANUAL DELIVERY ADDRESS
// ======================================

const manualAddressSchema = z.object({
  customerName: requiredTextSchema(
    "Customer name",
    100,
  ),

  phone: phoneSchema,

  address: requiredTextSchema(
    "Delivery address",
    500,
  ),

  city: requiredTextSchema(
    "City",
    100,
  ),

  area: requiredTextSchema(
    "Area",
    100,
  ),
});

// ======================================
// CREATE ORDER
// ======================================

export const createOrderSchema = z
  .object({
    items: orderItemsSchema,

    paymentMethod:
      paymentMethodSchema.default("COD"),

    addressId: objectIdSchema
      .nullable()
      .optional(),

    customerName: z.string().optional(),

    phone: z.string().optional(),

    address: z.string().optional(),

    city: z.string().optional(),

    area: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    // Saved address
    if (data.addressId) {
      return;
    }

    // Manual delivery address
    const result =
      manualAddressSchema.safeParse(data);

    if (!result.success) {
      for (const issue of result.error.issues) {
        ctx.addIssue({
          code: "custom",

          path: issue.path,

          message: issue.message,
        });
      }
    }
  });

// ======================================
// PREVIEW ORDER PRICE
// ======================================

export const previewOrderPriceSchema = z
  .object({
    items: orderItemsSchema,

    addressId: objectIdSchema
      .nullable()
      .optional(),

    city: z.string().optional(),

    area: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    // Saved address
    if (data.addressId) {
      return;
    }

    // Manual delivery location
    const result =
      deliveryLocationSchema.safeParse(data);

    if (!result.success) {
      for (const issue of result.error.issues) {
        ctx.addIssue({
          code: "custom",

          path: issue.path,

          message: issue.message,
        });
      }
    }
  });

// ======================================
// OWNER ORDER STATUS
// ======================================

export const updateOwnerOrderStatusSchema =
  z
    .object({
      status: z.enum([
        "confirmed",
        "preparing",
        "ready_for_pickup",
      ]),
    })
    .strict();

// ======================================
// ADMIN ORDER STATUS
// ======================================

export const updateAdminOrderStatusSchema =
  z
    .object({
      status: z.enum([
        "confirmed",
        "preparing",
        "ready_for_pickup",
        "cancelled",
      ]),
    })
    .strict();

// ======================================
// TYPESCRIPT TYPES
// ======================================

export type OrderItemInput =
  z.infer<typeof orderItemSchema>;

export type CreateOrderInput =
  z.infer<typeof createOrderSchema>;

export type PreviewOrderPriceInput =
  z.infer<typeof previewOrderPriceSchema>;

export type UpdateOwnerOrderStatusInput =
  z.infer<
    typeof updateOwnerOrderStatusSchema
  >;

export type UpdateAdminOrderStatusInput =
  z.infer<
    typeof updateAdminOrderStatusSchema
  >;
  