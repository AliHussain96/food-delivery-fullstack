import mongoose from "mongoose";

import Notification, {
  type NotificationType,
} from "../models/Notification";

import { emitToUser } from "../socket/socketServer";

interface CreateNotificationPayload {
  userId: string;
  orderId?: string;
  type: NotificationType;
  title: string;
  message: string;
}

// Create and deliver a notification
export async function createNotification(
  payload: CreateNotificationPayload,
) {
  if (!mongoose.isValidObjectId(payload.userId)) {
    throw new Error("Invalid notification recipient");
  }

  if (
    payload.orderId &&
    !mongoose.isValidObjectId(payload.orderId)
  ) {
    throw new Error("Invalid notification order ID");
  }

  // Save notification in MongoDB
  const notification = await Notification.create({
    userId: payload.userId,
    orderId: payload.orderId,
    type: payload.type,
    title: payload.title,
    message: payload.message,
    isRead: false,
  });

  // Send real-time notification after saving
  try {
    emitToUser(
      payload.userId,
      "notification:new",
      notification.toObject(),
    );
  } catch (error) {
    console.error(
      "Notification socket error:",
      error,
    );
  }

  return notification;
}

// Prevent notification failures from breaking
// successful order or payment operations
export async function notifyUser(
  payload: CreateNotificationPayload,
): Promise<void> {
  try {
    await createNotification(payload);
  } catch (error) {
    console.error(
      "Unable to create notification:",
      error,
    );
  }
}