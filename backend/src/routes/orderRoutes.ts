import { Router } from "express";

import {
  createOrder,
  getOrders,
  getOrderById,
  cancelOrder,
} from "../controllers/orderController";

import {
  previewOrderPrice,
} from "../controllers/pricingController";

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
  idParamsSchema,
} from "../validators/paramSchemas";

import {
  createOrderSchema,
  previewOrderPriceSchema,
} from "../validators/orderSchemas";

const router = Router();

// Global customer authorization
router.use(protect, customerOnly);

// Preview order price
router.post(
  "/preview",
  requireTrustedOrigin,
  validateRequest({
    body: previewOrderPriceSchema,
  }),
  previewOrderPrice,
);

// Create order
router.post(
  "/",
  requireTrustedOrigin,
  validateRequest({
    body: createOrderSchema,
  }),
  createOrder,
);

// Get customer orders
router.get(
  "/",
  getOrders,
);

// Get individual order
router.get<{ id: string }>(
  "/:id",
  validateRequest({
    params: idParamsSchema,
  }),
  getOrderById,
);

// Cancel order
router.patch<{ id: string }>(
  "/:id/cancel",
  requireTrustedOrigin,
  validateRequest({
    params: idParamsSchema,
  }),
  cancelOrder,
);

export default router;
