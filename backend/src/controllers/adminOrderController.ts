import type { Response } from "express";
import mongoose from "mongoose";

import Order, {
  type OrderStatus,
} from "../models/Orders";

import type {
  AuthRequest,
} from "../middleware/authMiddleware";

import {
  publishOrderStatus,
} from "../services/orderEventService";

// Allowed admin status transitions
const nextStatuses: Record<OrderStatus, OrderStatus[]> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["preparing", "cancelled"],
  preparing: ["ready_for_pickup"],
  ready_for_pickup: [],
  out_for_delivery: [],
  delivered: [],
  cancelled: [],
};

// GET /api/admin/orders
export async function getAdminOrders(
  _req: AuthRequest,
  res: Response,
): Promise<void> {
  try {
    const orders = await Order.find()
      .sort({ createdAt: -1 })
      .lean();

    res.status(200).json({
      success: true,
      count: orders.length,
      data: orders,
    });
  } catch (error) {
    console.error("Admin get orders error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch orders",
    });
  }
}

// PATCH /api/admin/orders/:id/status
export async function updateOrderStatus(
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

    if (req.userRole !== "admin") {
      res.status(403).json({
        success: false,
        message: "Admin access required",
      });
      return;
    }

    const { id } = req.params;
    const requestedStatus = req.body?.status;

    if (
      typeof id !== "string" ||
      !mongoose.isValidObjectId(id)
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid order ID",
      });
      return;
    }

    if (
      requestedStatus !== "confirmed" &&
      requestedStatus !== "preparing" &&
      requestedStatus !== "ready_for_pickup" &&
      requestedStatus !== "cancelled"
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid admin order status",
      });
      return;
    }

    const order = await Order.findById(id);

    if (!order) {
      res.status(404).json({
        success: false,
        message: "Order not found",
      });
      return;
    }

    const currentStatus = order.status;

    // Prevent invalid status transitions
    if (
      !nextStatuses[currentStatus]?.includes(
        requestedStatus,
      )
    ) {
      res.status(409).json({
        success: false,
        message:
          `Cannot change status from ${currentStatus} to ${requestedStatus}`,
      });
      return;
    }

    const isCancellation =
      requestedStatus === "cancelled";

    // Prevent cancellation of paid orders
    // without a proper refund workflow.
    if (isCancellation) {
      if (
        order.paymentMethod !== "COD" ||
        order.paymentStatus !== "pending"
      ) {
        res.status(409).json({
          success: false,
          message:
            "This order requires a payment cancellation or refund workflow",
        });
        return;
      }
    } else {
      const isActionablePayment =
        (
          order.paymentMethod === "COD" &&
          ["pending", "paid"].includes(
            order.paymentStatus,
          )
        ) ||
        (
          order.paymentMethod === "RAZORPAY" &&
          order.paymentStatus === "paid"
        );

      if (!isActionablePayment) {
        res.status(409).json({
          success: false,
          message:
            "Payment status does not allow this action",
        });
        return;
      }
    }

    // Atomic status and payment verification
    const updatedOrder =
      await Order.findOneAndUpdate(
        {
          _id: id,
          status: currentStatus,

          paymentMethod: order.paymentMethod,
          paymentStatus: order.paymentStatus,
        },
        {
          $set: {
            status: requestedStatus,
          },

          $push: {
            statusHistory: {
              status: requestedStatus,
              updatedAt: new Date(),
              updatedBy:
                new mongoose.Types.ObjectId(
                  req.userId,
                ),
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

    // Publish real-time updates
    try {
      await publishOrderStatus(updatedOrder);
    } catch (error) {
      console.error(
        "Order status event publishing failed:",
        error,
      );
    }

    res.status(200).json({
      success: true,
      message: "Order status updated successfully",
      data: updatedOrder,
    });
  } catch (error) {
    console.error(
      "Update order status error:",
      error,
    );

    res.status(500).json({
      success: false,
      message: "Failed to update order status",
    });
  }
}
