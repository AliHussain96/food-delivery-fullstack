
import { Router } from "express";

import {
  createOrder,
  getOrders,
  getOrderById,
} from "../controllers/orderController";

import { protect } from "../middleware/authMiddleware";
import { requireTrustedOrigin } from "../middleware/requireTrustedOrigin";
import { cancelOrder } from "../controllers/orderController";
import { previewOrderPrice } from "../controllers/pricingController";

const router = Router();

// Place an order
router.post(
  "/",
  protect,
  requireTrustedOrigin,
  createOrder
);

router.patch(
  "/:id/cancel",
  protect,
  requireTrustedOrigin,
  cancelOrder
);

// Get authenticated user's orders
router.get("/", protect, getOrders);

// Get a specific order owned by the authenticated user
router.get("/:id", protect, getOrderById);

router.post("/preview", protect, requireTrustedOrigin, previewOrderPrice);

export default router;
