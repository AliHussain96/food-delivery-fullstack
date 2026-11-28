import { Router } from "express";

// ======================================
// ANALYTICS CONTROLLER
// ======================================

import {
  getDashboardAnalytics,
} from "../controllers/analyticsController";

// ======================================
// AUTHENTICATION AND AUTHORIZATION
// ======================================

import {
  protect,
  adminOnly,
} from "../middleware/authMiddleware";

// ======================================
// REQUEST VALIDATION
// ======================================

import {
  validateRequest,
} from "../middleware/validateRequest";

import {
  emptyQuerySchema,
} from "../validators/requestSchemas";

const router = Router();

// ======================================
// ADMIN DASHBOARD ANALYTICS
// ======================================

router.get(
  "/dashboard",

  protect,

  adminOnly,

  validateRequest({
    query: emptyQuerySchema,
  }),

  getDashboardAnalytics,
);

export default router;
