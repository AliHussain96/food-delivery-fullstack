
import { Response } from "express";
import mongoose from "mongoose";

import Order from "../models/Orders";
import Restaurant from "../models/Restaurant";
import { AuthRequest } from "../middleware/authMiddleware";

type OrderStatus =
  | "pending"
  | "confirmed"
  | "preparing"
  | "delivered"
  | "cancelled";

const nextStatuses: Record<OrderStatus, OrderStatus[]> = {
  pending: ["confirmed"],
  confirmed: ["preparing"],
  preparing: ["delivered"],
  delivered: [],
  cancelled: [],
};

async function getOwnedRestaurantIds(ownerId: string) {
  const restaurants = await Restaurant.find({
    ownerId,
  }).select("_id");

  return restaurants.map((restaurant) => restaurant._id);
}

function isActionablePayment(order: {
  paymentMethod: string;
  paymentStatus: string;
}) {
  return (
    order.paymentMethod === "COD" ||
    (order.paymentMethod === "RAZORPAY" &&
      order.paymentStatus === "paid")
  );
}

// GET /api/owner/orders
export async function getOwnerOrders(
  req: AuthRequest,
  res: Response
): Promise<void> {
  try {
    if (!req.userId) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });
      return;
    }

    const restaurantIds = await getOwnedRestaurantIds(
      req.userId
    );

    const orders = await Order.find({
      restaurantId: { $in: restaurantIds },
      $or: [
        { paymentMethod: "COD" },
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
  res: Response
): Promise<void> {
  try {
    if (!req.userId) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });
      return;
    }

    const restaurantIds = await getOwnedRestaurantIds(
      req.userId
    );

    const orders = await Order.find({
      restaurantId: { $in: restaurantIds },
      $or: [
        { paymentMethod: "COD" },
        {
          paymentMethod: "RAZORPAY",
          paymentStatus: "paid",
        },
      ],
    })
      .select("status totalAmount paymentMethod paymentStatus")
      .lean();

    const stats = {
      totalOrders: orders.length,
      pendingOrders: 0,
      confirmedOrders: 0,
      preparingOrders: 0,
      deliveredOrders: 0,
      cancelledOrders: 0,
      revenue: 0,
    };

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
        case "delivered":
          stats.deliveredOrders++;
          // Completed-order gross value, not net profit.
          stats.revenue += order.totalAmount;
          break;
        case "cancelled":
          stats.cancelledOrders++;
          break;
      }
    }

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
  res: Response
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

    const restaurantIds = await getOwnedRestaurantIds(
      req.userId
    );

    const order = await Order.findOne({
      _id: orderId,
      restaurantId: { $in: restaurantIds },
      $or: [
        { paymentMethod: "COD" },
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
  res: Response
): Promise<void> {
  try {
    const orderId = req.params.orderId;
    const requestedStatus = req.body?.status;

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

    if (
      typeof requestedStatus !== "string" ||
      !["confirmed", "preparing", "delivered"].includes(
        requestedStatus
      )
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid order status",
      });
      return;
    }

    const restaurantIds = await getOwnedRestaurantIds(
      req.userId
    );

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

    if (!isActionablePayment(order)) {
      res.status(409).json({
        success: false,
        message: "Payment is not completed",
      });
      return;
    }

    const currentStatus = order.status;

    if (
      !nextStatuses[currentStatus].includes(
        requestedStatus as OrderStatus
      )
    ) {
      res.status(409).json({
        success: false,
        message: `Cannot change status from ${currentStatus} to ${requestedStatus}`,
      });
      return;
    }

    // Atomic update prevents concurrent requests from
    // skipping steps or overwriting cancellations.
    const updatedOrder = await Order.findOneAndUpdate(
      {
        _id: orderId,
        restaurantId: { $in: restaurantIds },
        status: currentStatus,
        $or: [
          { paymentMethod: "COD" },
          {
            paymentMethod: "RAZORPAY",
            paymentStatus: "paid",
          },
        ],
      },
      {
        $set: { status: requestedStatus },
      },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!updatedOrder) {
      res.status(409).json({
        success: false,
        message: "Order changed. Please refresh.",
      });
      return;
    }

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
