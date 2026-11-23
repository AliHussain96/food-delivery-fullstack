
import { Router } from "express";

import {
  createPaymentOrder,
  verifyPayment,
} from "../controllers/paymentController";

import { protect } from "../middleware/authMiddleware";
import { requireTrustedOrigin } from "../middleware/requireTrustedOrigin";

const router = Router();

router.post(
  "/create-order",
  protect,
  requireTrustedOrigin,
  createPaymentOrder
);

router.post(
  "/verify",
  protect,
  requireTrustedOrigin,
  verifyPayment
);

export default router;
