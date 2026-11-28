import { z } from "zod";

import {
  objectIdSchema,
} from "./commonSchemas";

// ======================================
// RAZORPAY ORDER ID
// ======================================

export const razorpayOrderIdSchema = z
  .string()
  .max(100)
  .regex(
    /^order_[a-zA-Z0-9]+$/,
    "Invalid Razorpay order ID",
  );

// ======================================
// RAZORPAY PAYMENT ID
// ======================================

export const razorpayPaymentIdSchema = z
  .string()
  .max(100)
  .regex(
    /^pay_[a-zA-Z0-9]+$/,
    "Invalid Razorpay payment ID",
  );

// ======================================
// RAZORPAY SIGNATURE
// ======================================

export const razorpaySignatureSchema = z
  .string()
  .regex(
    /^[a-fA-F0-9]{64}$/,
    "Invalid Razorpay payment signature",
  );

// ======================================
// CREATE PAYMENT ORDER
// ======================================

export const createPaymentOrderSchema = z
  .object({
    orderId: objectIdSchema,
  })
  .strict();

// ======================================
// VERIFY PAYMENT
// ======================================

export const verifyPaymentSchema = z
  .object({
    orderId: objectIdSchema,

    razorpay_order_id:
      razorpayOrderIdSchema,

    razorpay_payment_id:
      razorpayPaymentIdSchema,

    razorpay_signature:
      razorpaySignatureSchema,
  })
  .strict();

// ======================================
// TYPESCRIPT TYPES
// ======================================

export type CreatePaymentOrderInput =
  z.infer<
    typeof createPaymentOrderSchema
  >;

export type VerifyPaymentInput =
  z.infer<typeof verifyPaymentSchema>;
  