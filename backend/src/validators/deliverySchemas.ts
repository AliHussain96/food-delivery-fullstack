import { z } from "zod";

import {
  objectIdSchema,
  requiredTextSchema,
} from "./commonSchemas";

// ======================================
// MANUAL DELIVERY LOCATION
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
// CHECK DELIVERY AVAILABILITY
// ======================================

export const checkDeliveryAvailabilitySchema =
  z
    .object({
      restaurantId: objectIdSchema,

      addressId: objectIdSchema
        .nullable()
        .optional(),

      city: z.string().optional(),

      area: z.string().optional(),
    })
    .strict()
    .superRefine((data, ctx) => {
      // Saved address
      if (data.addressId) {
        return;
      }

      // Manual delivery location
      const result =
        deliveryLocationSchema.safeParse(data);

      if (!result.success) {
        for (
          const issue of result.error.issues
        ) {
          ctx.addIssue({
            code: "custom",

            path: issue.path,

            message: issue.message,
          });
        }
      }
    });

// ======================================
// ASSIGN DELIVERY PARTNER
// ======================================

export const assignDeliveryPartnerSchema =
  z
    .object({
      deliveryPartnerId: objectIdSchema,
    })
    .strict();

// ======================================
// DELIVERY STATUS
// ======================================

export const deliveryStatusSchema = z.enum([
  "out_for_delivery",
  "delivered",
]);

// ======================================
// UPDATE DELIVERY ORDER STATUS
// ======================================

export const updateDeliveryOrderStatusSchema =
  z
    .object({
      status: deliveryStatusSchema,

      paymentCollected: z
        .boolean()
        .optional(),
    })
    .strict();

// ======================================
// TYPESCRIPT TYPES
// ======================================

export type CheckDeliveryAvailabilityInput =
  z.infer<
    typeof checkDeliveryAvailabilitySchema
  >;

export type AssignDeliveryPartnerInput =
  z.infer<
    typeof assignDeliveryPartnerSchema
  >;

export type UpdateDeliveryOrderStatusInput =
  z.infer<
    typeof updateDeliveryOrderStatusSchema
  >;
  