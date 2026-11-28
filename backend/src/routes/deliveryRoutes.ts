import { Router } from "express";

import {
  protect,
  customerOnly,
  deliveryPartnerOnly,
} from "../middleware/authMiddleware";

import {
  requireTrustedOrigin,
} from "../middleware/requireTrustedOrigin";

import {
  validateRequest,
} from "../middleware/validateRequest";

import {
  checkDeliveryAvailability,
} from "../controllers/deliveryController";

import {
  getDeliveryOrders,
  getDeliveryOrderById,
  updateDeliveryOrderStatus,
} from "../controllers/deliveryPartnerController";

import {
  orderIdParamsSchema,
} from "../validators/paramSchemas";

import {
  checkDeliveryAvailabilitySchema,
  updateDeliveryOrderStatusSchema,
} from "../validators/deliverySchemas";

const router = Router();

// Check delivery availability
router.post(
  "/check",
  protect,
  customerOnly,
  requireTrustedOrigin,
  validateRequest({
    body: checkDeliveryAvailabilitySchema,
  }),
  checkDeliveryAvailability,
);

// Get assigned delivery orders
router.get(
  "/orders",
  protect,
  deliveryPartnerOnly,
  getDeliveryOrders,
);

// Get individual delivery order
router.get<{ orderId: string }>(
  "/orders/:orderId",
  protect,
  deliveryPartnerOnly,
  validateRequest({
    params: orderIdParamsSchema,
  }),
  getDeliveryOrderById,
);

// Update delivery status
router.patch<{ orderId: string }>(
  "/orders/:orderId/status",
  protect,
  deliveryPartnerOnly,
  requireTrustedOrigin,
  validateRequest({
    params: orderIdParamsSchema,
    body: updateDeliveryOrderStatusSchema,
  }),
  updateDeliveryOrderStatus,
);

export default router;
