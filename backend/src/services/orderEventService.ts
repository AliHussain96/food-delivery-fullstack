import Restaurant from "../models/Restaurant";

import type {
  IOrder,
  OrderStatus,
} from "../models/Orders";

import type {
  NotificationType,
} from "../models/Notification";

import { emitToUser } from "../socket/socketServer";
import { notifyUser } from "./notificationService";

const statusMessages: Record<
  OrderStatus,
  {
    type: NotificationType;
    title: string;
    message: string;
  }
> = {
  pending: {
    type: "order_placed",
    title: "Order Placed",
    message: "Your order has been placed successfully.",
  },

  confirmed: {
    type: "order_confirmed",
    title: "Order Confirmed",
    message: "Your order has been confirmed.",
  },

  preparing: {
    type: "order_preparing",
    title: "Preparing Your Food",
    message: "The restaurant is preparing your food.",
  },

  ready_for_pickup: {
    type: "order_ready",
    title: "Order Ready",
    message: "Your food is ready for pickup.",
  },

  out_for_delivery: {
    type: "out_for_delivery",
    title: "Out for Delivery",
    message: "Your food is on its way.",
  },

  delivered: {
    type: "order_delivered",
    title: "Order Delivered",
    message: "Your order has been delivered successfully.",
  },

  cancelled: {
    type: "order_cancelled",
    title: "Order Cancelled",
    message: "Your order has been cancelled.",
  },
};

// Safely emit a real-time event
function safeEmit(
  userId: string,
  event: string,
  data: unknown,
): void {
  try {
    emitToUser(userId, event, data);
  } catch (error) {
    console.error("Order socket event error:", error);
  }
}

// Find restaurant owner
async function getRestaurantOwnerId(
  order: IOrder,
): Promise<string | null> {
  if (!order.restaurantId) {
    return null;
  }

  const restaurant = await Restaurant.findById(
    order.restaurantId,
  ).select("ownerId");

  return restaurant?.ownerId
    ? String(restaurant.ownerId)
    : null;
}

// Send an event when an actionable order is created
export async function publishOrderCreated(
  order: IOrder,
): Promise<void> {
  try {
    if (
      order.paymentMethod === "RAZORPAY" &&
      order.paymentStatus !== "paid"
    ) {
      return;
    }

    const orderId = String(order._id);
    const customerId = String(order.userId);

    const ownerId =
      await getRestaurantOwnerId(order);

    const eventData = {
      orderId,
      status: order.status,
      paymentStatus: order.paymentStatus,
    };

    safeEmit(
      customerId,
      "order:created",
      eventData,
    );

    await notifyUser({
      userId: customerId,
      orderId,
      type: "order_placed",
      title: "Order Placed",
      message:
        "Your order has been placed successfully.",
    });

    if (ownerId) {
      safeEmit(
        ownerId,
        "order:created",
        eventData,
      );

      await notifyUser({
        userId: ownerId,
        orderId,
        type: "order_placed",
        title: "New Order Received",
        message:
          "A customer has placed a new order at your restaurant.",
      });
    }
  } catch (error) {
    console.error(
      "Publish order created error:",
      error,
    );
  }
}

// Send real-time status updates
export async function publishOrderStatus(
  order: IOrder,
): Promise<void> {
  try {
    const orderId = String(order._id);
    const customerId = String(order.userId);

    const ownerId =
      await getRestaurantOwnerId(order);

    const partnerId = order.deliveryPartnerId
      ? String(order.deliveryPartnerId)
      : null;

    const eventData = {
      orderId,
      status: order.status,
      paymentStatus: order.paymentStatus,
      updatedAt: order.updatedAt,
    };

    // Notify customer, owner and assigned partner
    const recipients = new Set<string>([
      customerId,
    ]);

    if (ownerId) {
      recipients.add(ownerId);
    }

    if (partnerId) {
      recipients.add(partnerId);
    }

    for (const userId of recipients) {
      safeEmit(
        userId,
        "order:status_updated",
        eventData,
      );
    }

    const notification =
      statusMessages[order.status];

    if (notification) {
      await notifyUser({
        userId: customerId,
        orderId,
        ...notification,
      });
    }

    if (
      ownerId &&
      ["delivered", "cancelled"].includes(
        order.status,
      )
    ) {
      await notifyUser({
        userId: ownerId,
        orderId,
        type:
          order.status === "delivered"
            ? "order_delivered"
            : "order_cancelled",
        title:
          order.status === "delivered"
            ? "Delivery Completed"
            : "Order Cancelled",
        message:
          order.status === "delivered"
            ? "An order has been successfully delivered."
            : "A customer order has been cancelled.",
      });
    }

    if (
      partnerId &&
      order.status === "ready_for_pickup"
    ) {
      await notifyUser({
        userId: partnerId,
        orderId,
        type: "order_ready",
        title: "Order Ready for Pickup",
        message:
          "Your assigned order is ready for collection.",
      });
    }
  } catch (error) {
    console.error(
      "Publish order status error:",
      error,
    );
  }
}

// Notify users when a delivery partner is assigned
export async function publishDeliveryAssignment(
  order: IOrder,
): Promise<void> {
  try {
    if (!order.deliveryPartnerId) {
      return;
    }

    const orderId = String(order._id);

    const partnerId = String(
      order.deliveryPartnerId,
    );

    const ownerId =
      await getRestaurantOwnerId(order);

    const eventData = {
      orderId,
      deliveryPartnerId: partnerId,
      status: order.status,
    };

    safeEmit(
      partnerId,
      "delivery:assigned",
      eventData,
    );

    safeEmit(
      String(order.userId),
      "delivery:assigned",
      eventData,
    );

    if (ownerId) {
      safeEmit(
        ownerId,
        "delivery:assigned",
        eventData,
      );
    }

    await notifyUser({
      userId: partnerId,
      orderId,
      type: "delivery_assigned",
      title: "New Delivery Assigned",
      message:
        "A new order has been assigned to you.",
    });
  } catch (error) {
    console.error(
      "Publish delivery assignment error:",
      error,
    );
  }
}