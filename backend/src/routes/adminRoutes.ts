import { Router } from "express";

import {
  protect,
  adminOnly,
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
  updateAdminOrderStatusSchema,
} from "../validators/orderSchemas";

import {
  getAdminOrders,
  updateOrderStatus,
} from "../controllers/adminOrderController";

const router = Router();

// ======================================
// GLOBAL ADMIN PROTECTION
// ======================================

router.use(
  protect,
  adminOnly,
);

// ======================================
// GET ALL ORDERS
// ======================================

router.get(
  "/orders",

  getAdminOrders,
);

// ======================================
// UPDATE ORDER STATUS
// ======================================

router.patch<{ id: string }>(
  "/orders/:id/status",

  requireTrustedOrigin,

  validateRequest({
    params: idParamsSchema,

    body: updateAdminOrderStatusSchema,
  }),

  updateOrderStatus,
);

export default router;
