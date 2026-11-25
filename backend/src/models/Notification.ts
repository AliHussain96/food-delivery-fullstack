import mongoose, { Schema, Document } from "mongoose";

export type NotificationType =
  | "order_placed"
  | "order_confirmed"
  | "order_preparing"
  | "order_ready"
  | "delivery_assigned"
  | "out_for_delivery"
  | "order_delivered"
  | "order_cancelled";

export interface INotification extends Document {
  userId: mongoose.Types.ObjectId;
  orderId?: mongoose.Types.ObjectId;

  type: NotificationType;

  title: string;
  message: string;

  isRead: boolean;
  readAt?: Date;

  createdAt: Date;
  updatedAt: Date;
}

const notificationSchema = new Schema<INotification>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    orderId: {
      type: Schema.Types.ObjectId,
      ref: "Order",
    },

    type: {
      type: String,
      enum: [
        "order_placed",
        "order_confirmed",
        "order_preparing",
        "order_ready",
        "delivery_assigned",
        "out_for_delivery",
        "order_delivered",
        "order_cancelled",
      ],
      required: true,
    },

    title: {
      type: String,
      required: true,
      trim: true,
    },

    message: {
      type: String,
      required: true,
      trim: true,
    },

    isRead: {
      type: Boolean,
      default: false,
    },

    readAt: {
      type: Date,
    },
  },
  { timestamps: true }
);

// Fetch latest notifications
notificationSchema.index({
  userId: 1,
  createdAt: -1,
});

// Fetch unread notifications
notificationSchema.index({
  userId: 1,
  isRead: 1,
  createdAt: -1,
});

const Notification =
  (mongoose.models.Notification as
    | mongoose.Model<INotification>
    | undefined) ??
  mongoose.model<INotification>(
    "Notification",
    notificationSchema
  );

export default Notification;
