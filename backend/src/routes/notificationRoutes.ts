import { Router } from "express";

// ======================================
// AUTHENTICATION
// ======================================

import {
  protect,
} from "../middleware/authMiddleware";

import {
  requireTrustedOrigin,
} from "../middleware/requireTrustedOrigin";

// ======================================
// REQUEST VALIDATION
// ======================================

import {
  validateRequest,
} from "../middleware/validateRequest";

import {
  idParamsSchema,
} from "../validators/paramSchemas";

import {
  emptyQuerySchema,
  emptyBodySchema,
} from "../validators/requestSchemas";

// ======================================
// NOTIFICATION CONTROLLERS
// ======================================

import {
  getNotifications,
  getUnreadCount,
  markNotificationAsRead,
  markAllNotificationsAsRead,
} from "../controllers/notificationController";

const router = Router();

// ======================================
// GLOBAL AUTHENTICATION
// ======================================

router.use(protect);

// ======================================
// GET NOTIFICATIONS
// ======================================

router.get(
  "/",

  validateRequest({
    query: emptyQuerySchema,
  }),

  getNotifications,
);

// ======================================
// GET UNREAD NOTIFICATION COUNT
// ======================================

router.get(
  "/unread-count",

  validateRequest({
    query: emptyQuerySchema,
  }),

  getUnreadCount,
);

// ======================================
// MARK ALL NOTIFICATIONS AS READ
// ======================================

router.patch(
  "/read-all",

  requireTrustedOrigin,

  validateRequest({
    body: emptyBodySchema,
    query: emptyQuerySchema,
  }),

  markAllNotificationsAsRead,
);

// ======================================
// MARK INDIVIDUAL NOTIFICATION AS READ
// ======================================

router.patch<{ id: string }>(
  "/:id/read",

  requireTrustedOrigin,

  validateRequest({
    params: idParamsSchema,
    body: emptyBodySchema,
    query: emptyQuerySchema,
  }),

  markNotificationAsRead,
);

export default router;
