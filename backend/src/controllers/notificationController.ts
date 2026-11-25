import { Response } from "express";
import mongoose from "mongoose";

import Notification from "../models/Notification";
import { AuthRequest } from "../middleware/authMiddleware";
import { emitToUser } from "../socket/socketServer";

// GET /api/notifications
export async function getNotifications(
  req: AuthRequest,
  res: Response,
): Promise<void> {
  try {
    if (!req.userId) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });
      return;
    }

    const [notifications, unreadCount] =
      await Promise.all([
        Notification.find({
          userId: req.userId,
        })
          .sort({ createdAt: -1 })
          .limit(100)
          .lean(),

        Notification.countDocuments({
          userId: req.userId,
          isRead: false,
        }),
      ]);

    res.status(200).json({
      success: true,
      count: notifications.length,
      unreadCount,
      data: notifications,
    });
  } catch (error) {
    console.error(
      "Get notifications error:",
      error,
    );

    res.status(500).json({
      success: false,
      message: "Unable to fetch notifications",
    });
  }
}

// GET /api/notifications/unread-count
export async function getUnreadCount(
  req: AuthRequest,
  res: Response,
): Promise<void> {
  try {
    if (!req.userId) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });
      return;
    }

    const unreadCount =
      await Notification.countDocuments({
        userId: req.userId,
        isRead: false,
      });

    res.status(200).json({
      success: true,
      data: {
        unreadCount,
      },
    });
  } catch (error) {
    console.error(
      "Unread notification count error:",
      error,
    );

    res.status(500).json({
      success: false,
      message: "Unable to fetch unread count",
    });
  }
}

// PATCH /api/notifications/:id/read
export async function markNotificationAsRead(
  req: AuthRequest,
  res: Response,
): Promise<void> {
  try {
    const notificationId = req.params.id;

    if (!req.userId) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });
      return;
    }

    if (
      typeof notificationId !== "string" ||
      !mongoose.isValidObjectId(notificationId)
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid notification ID",
      });
      return;
    }

    const notification =
      await Notification.findOneAndUpdate(
        {
          _id: notificationId,
          userId: req.userId,
          isRead: false,
        },
        {
          $set: {
            isRead: true,
            readAt: new Date(),
          },
        },
        {
          new: true,
          runValidators: true,
        },
      );

    if (!notification) {
      const existing =
        await Notification.findOne({
          _id: notificationId,
          userId: req.userId,
        });

      if (!existing) {
        res.status(404).json({
          success: false,
          message: "Notification not found",
        });
        return;
      }

      res.status(200).json({
        success: true,
        message: "Notification already read",
        data: existing,
      });
      return;
    }

    try {
      emitToUser(
        req.userId,
        "notification:read",
        {
          notificationId,
          isRead: true,
        },
      );
    } catch (error) {
      console.error("Socket event error:", error);
    }

    res.status(200).json({
      success: true,
      message: "Notification marked as read",
      data: notification,
    });
  } catch (error) {
    console.error(
      "Mark notification as read error:",
      error,
    );

    res.status(500).json({
      success: false,
      message: "Unable to update notification",
    });
  }
}

// PATCH /api/notifications/read-all
export async function markAllNotificationsAsRead(
  req: AuthRequest,
  res: Response,
): Promise<void> {
  try {
    if (!req.userId) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });
      return;
    }

    const result =
      await Notification.updateMany(
        {
          userId: req.userId,
          isRead: false,
        },
        {
          $set: {
            isRead: true,
            readAt: new Date(),
          },
        },
      );

    try {
      emitToUser(
        req.userId,
        "notification:read_all",
        {
          modifiedCount: result.modifiedCount,
        },
      );
    } catch (error) {
      console.error("Socket event error:", error);
    }

    res.status(200).json({
      success: true,
      message: "All notifications marked as read",
      data: {
        modifiedCount: result.modifiedCount,
      },
    });
  } catch (error) {
    console.error(
      "Mark all notifications as read error:",
      error,
    );

    res.status(500).json({
      success: false,
      message: "Unable to update notifications",
    });
  }
}