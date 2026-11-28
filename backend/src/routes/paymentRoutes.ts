import { Router } from "express";

import {
  createPaymentOrder,
  verifyPayment,
} from "../controllers/paymentController";

import {
  protect,
  customerOnly,
} from "../middleware/authMiddleware";

import {
  requireTrustedOrigin,
} from "../middleware/requireTrustedOrigin";

import {
  validateRequest,
} from "../middleware/validateRequest";

import {
  paymentCreateLimiter,
  paymentVerifyLimiter,
} from "../middleware/rateLimitMiddleware";

import {
  createPaymentOrderSchema,
  verifyPaymentSchema,
} from "../validators/paymentSchemas";

const router = Router();

// ======================================
// SHARED SECURITY
// ======================================

router.use(
  protect,
  customerOnly,
  requireTrustedOrigin,
);

// ======================================
// CREATE RAZORPAY ORDER
// ======================================

router.post(
  "/create-order",

  paymentCreateLimiter,

  validateRequest({
    body: createPaymentOrderSchema,
  }),

  createPaymentOrder,
);

// ======================================
// VERIFY RAZORPAY PAYMENT
// ======================================

router.post(
  "/verify",

  paymentVerifyLimiter,

  validateRequest({
    body: verifyPaymentSchema,
  }),

  verifyPayment,
);

export default router;
