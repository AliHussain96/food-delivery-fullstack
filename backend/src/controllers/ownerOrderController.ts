import { Response } from "express";
import mongoose from "mongoose";

import Order, { type OrderStatus } from "../models/Orders";
import Restaurant from "../models/Restaurant";
import { AuthRequest } from "../middleware/authMiddleware";

import { publishOrderStatus } from "../services/orderEventService";

// Allowed restaurant owner status transitions
const nextStatuses: Record<OrderStatus, OrderStatus[]> = {
  pending: ["confirmed"],
  confirmed: ["preparing"],
  preparing: ["ready_for_pickup"],
  ready_for_pickup: [],
  out_for_delivery: [],
  delivered: [],
  cancelled: [],
};

// Get restaurants belonging to the authenticated owner
async function getOwnedRestaurantIds(ownerId: string) {
  const restaurants = await Restaurant.find({
    ownerId,
  }).select("_id");

  return restaurants.map((restaurant) => restaurant._id);
}

// Check whether the order payment is actionable
function isActionablePayment(order: {
  paymentMethod: string;
  paymentStatus: string;
}) {
  return (
    (order.paymentMethod === "COD" &&
      ["pending", "paid"].includes(order.paymentStatus)) ||
    (order.paymentMethod === "RAZORPAY" && order.paymentStatus === "paid")
  );
}

// GET /api/owner/orders
export async function getOwnerOrders(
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

    const restaurantIds = await getOwnedRestaurantIds(req.userId);

    const orders = await Order.find({
      restaurantId: { $in: restaurantIds },
      $or: [
        {
          paymentMethod: "COD",
        },
        {
          paymentMethod: "RAZORPAY",
          paymentStatus: "paid",
        },
      ],
    })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    res.status(200).json({
      success: true,
      count: orders.length,
      data: orders,
    });
  } catch (error) {
    console.error("Get owner orders error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to fetch restaurant orders",
    });
  }
}

// GET /api/owner/orders/stats
export async function getOwnerOrderStats(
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

    const restaurantIds = await getOwnedRestaurantIds(req.userId);

    const orders = await Order.find({
      restaurantId: { $in: restaurantIds },
      $or: [
        {
          paymentMethod: "COD",
        },
        {
          paymentMethod: "RAZORPAY",
          paymentStatus: "paid",
        },
      ],
    })
      .select("status totalAmount paymentMethod paymentStatus")
      .lean();

    // Initialize order statistics
    const stats = {
      totalOrders: orders.length,
      pendingOrders: 0,
      confirmedOrders: 0,
      preparingOrders: 0,
      readyForPickupOrders: 0,
      outForDeliveryOrders: 0,
      deliveredOrders: 0,
      cancelledOrders: 0,
      revenue: 0,
    };

    // Calculate statistics
    for (const order of orders) {
      switch (order.status) {
        case "pending":
          stats.pendingOrders++;
          break;

        case "confirmed":
          stats.confirmedOrders++;
          break;

        case "preparing":
          stats.preparingOrders++;
          break;

        case "ready_for_pickup":
          stats.readyForPickupOrders++;
          break;

        case "out_for_delivery":
          stats.outForDeliveryOrders++;
          break;

        case "delivered":
          stats.deliveredOrders++;

          // Completed-order gross value, not net profit
          stats.revenue += order.totalAmount;
          break;

        case "cancelled":
          stats.cancelledOrders++;
          break;
      }
    }

    // Round revenue to two decimal places
    stats.revenue = Math.round(stats.revenue * 100) / 100;

    res.status(200).json({
      success: true,
      data: stats,
    });
  } catch (error) {
    console.error("Owner order stats error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to fetch order statistics",
    });
  }
}

// GET /api/owner/orders/:orderId
export async function getOwnerOrderById(
  req: AuthRequest,
  res: Response,
): Promise<void> {
  try {
    const orderId = req.params.orderId;

    if (
      !req.userId ||
      typeof orderId !== "string" ||
      !mongoose.isValidObjectId(orderId)
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid request",
      });
      return;
    }

    const restaurantIds = await getOwnedRestaurantIds(req.userId);

    const order = await Order.findOne({
      _id: orderId,
      restaurantId: { $in: restaurantIds },
      $or: [
        {
          paymentMethod: "COD",
        },
        {
          paymentMethod: "RAZORPAY",
          paymentStatus: "paid",
        },
      ],
    }).lean();

    if (!order) {
      res.status(404).json({
        success: false,
        message: "Order not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: order,
    });
  } catch (error) {
    console.error("Owner order details error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to fetch order details",
    });
  }
}

// PATCH /api/owner/orders/:orderId/status
export async function updateOwnerOrderStatus(
  req: AuthRequest,
  res: Response,
): Promise<void> {
  try {
    const orderId = req.params.orderId;
    const requestedStatus = req.body?.status;

    // Validate request
    if (
      !req.userId ||
      typeof orderId !== "string" ||
      !mongoose.isValidObjectId(orderId)
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid request",
      });
      return;
    }

    // Validate restaurant owner status permissions
    if (
      requestedStatus !== "confirmed" &&
      requestedStatus !== "preparing" &&
      requestedStatus !== "ready_for_pickup"
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid order status",
      });
      return;
    }

    // Fetch restaurants owned by the authenticated user
    const restaurantIds = await getOwnedRestaurantIds(req.userId);

    // Verify order ownership
    const order = await Order.findOne({
      _id: orderId,
      restaurantId: { $in: restaurantIds },
    });

    if (!order) {
      res.status(404).json({
        success: false,
        message: "Order not found",
      });
      return;
    }

    // Validate payment
    if (!isActionablePayment(order)) {
      res.status(409).json({
        success: false,
        message: "Payment is not completed",
      });
      return;
    }

    const currentStatus: OrderStatus = order.status;

    // Get allowed next statuses
    const allowedStatuses = nextStatuses[currentStatus] ?? [];

    // Validate status transition
    if (!allowedStatuses.includes(requestedStatus)) {
      res.status(409).json({
        success: false,
        message: `Cannot change status from ${currentStatus} to ${requestedStatus}`,
      });
      return;
    }

    // Atomically update order status and tracking history
    const updatedOrder = await Order.findOneAndUpdate(
      {
        _id: orderId,
        restaurantId: { $in: restaurantIds },
        status: currentStatus,

        $or: [
          {
            paymentMethod: "COD",
            paymentStatus: {
              $in: ["pending", "paid"],
            },
          },
          {
            paymentMethod: "RAZORPAY",
            paymentStatus: "paid",
          },
        ],
      },
      {
        $set: {
          status: requestedStatus,
        },

        $push: {
          statusHistory: {
            status: requestedStatus,
            updatedAt: new Date(),
            updatedBy: new mongoose.Types.ObjectId(req.userId),
          },
        },
      },
      {
        new: true,
        runValidators: true,
      },
    );

    if (!updatedOrder) {
      res.status(409).json({
        success: false,
        message: "Order changed. Please refresh.",
      });
      return;
    }

    await publishOrderStatus(updatedOrder);

    res.status(200).json({
      success: true,
      message: "Order status updated successfully",
      data: updatedOrder,
    });
  } catch (error) {
    console.error("Update owner order status error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to update order status",
    });
  }
}
