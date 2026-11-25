import { Router } from "express";

import {
  protect,
} from "../middleware/authMiddleware";

import {
  requireTrustedOrigin,
} from "../middleware/requireTrustedOrigin";

import {
  getNotifications,
  getUnreadCount,
  markNotificationAsRead,
  markAllNotificationsAsRead,
} from "../controllers/notificationController";

const router = Router();

// All notification routes require authentication
router.use(protect);

// Get notifications
router.get("/", getNotifications);

// Get unread notification count
router.get("/unread-count", getUnreadCount);

// Mark all notifications as read
router.patch(
  "/read-all",
  requireTrustedOrigin,
  markAllNotificationsAsRead,
);

// Mark individual notification as read
router.patch(
  "/:id/read",
  requireTrustedOrigin,
  markNotificationAsRead,
);

export default router;