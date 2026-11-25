import { Router } from "express";

import {
  protect,
  deliveryPartnerOnly,
} from "../middleware/authMiddleware";

import {
  requireTrustedOrigin,
} from "../middleware/requireTrustedOrigin";

import {
  checkDeliveryAvailability,
} from "../controllers/deliveryController";

import {
  getDeliveryOrders,
  getDeliveryOrderById,
  updateDeliveryOrderStatus,
} from "../controllers/deliveryPartnerController";

const router = Router();

// Existing delivery availability route
router.post(
  "/check",
  protect,
  requireTrustedOrigin,
  checkDeliveryAvailability,
);

// Delivery partner assigned orders
router.get(
  "/orders",
  protect,
  deliveryPartnerOnly,
  getDeliveryOrders,
);

// Individual delivery order
router.get(
  "/orders/:orderId",
  protect,
  deliveryPartnerOnly,
  getDeliveryOrderById,
);

// Update delivery status
router.patch(
  "/orders/:orderId/status",
  protect,
  deliveryPartnerOnly,
  requireTrustedOrigin,
  updateDeliveryOrderStatus,
);

export default router;
