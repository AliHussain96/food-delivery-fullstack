import { Response } from "express";
import mongoose from "mongoose";

import Order from "../models/Orders";
import { AuthRequest } from "../middleware/authMiddleware";
import { publishOrderStatus } from "../services/orderEventService";

// GET /api/delivery/orders
export async function getDeliveryOrders(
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

    const orders = await Order.find({
      deliveryPartnerId: req.userId,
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
    console.error("Get delivery orders error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to fetch delivery orders",
    });
  }
}

// GET /api/delivery/orders/:orderId
export async function getDeliveryOrderById(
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

    const order = await Order.findOne({
      _id: orderId,
      deliveryPartnerId: req.userId,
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
        message: "Assigned order not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: order,
    });
  } catch (error) {
    console.error("Delivery order details error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to fetch delivery order",
    });
  }
}

// PATCH /api/delivery/orders/:orderId/status
export async function updateDeliveryOrderStatus(
  req: AuthRequest,
  res: Response,
): Promise<void> {
  try {
    const orderId = req.params.orderId;
    const requestedStatus = req.body?.status;

    const paymentCollected =
      req.body?.paymentCollected === true;

    // Validate authentication and order ID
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

    // Validate requested delivery status
    if (
      requestedStatus !== "out_for_delivery" &&
      requestedStatus !== "delivered"
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid delivery status",
      });
      return;
    }

    // Enforce valid status transitions
    const requiredStatus =
      requestedStatus === "out_for_delivery"
        ? "ready_for_pickup"
        : "out_for_delivery";

    const now = new Date();

    const isCompletingDelivery =
      requestedStatus === "delivered";

    // Update order and payment status atomically
    const updatedOrder = await Order.findOneAndUpdate(
      {
        _id: orderId,
        deliveryPartnerId: req.userId,
        status: requiredStatus,

        $or: [
          {
            paymentMethod: "COD",

            ...(isCompletingDelivery
              ? {
                  paymentStatus: paymentCollected
                    ? { $in: ["pending", "paid"] }
                    : "paid",
                }
              : {}),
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

          ...(requestedStatus === "out_for_delivery"
            ? {
                pickedUpAt: now,
              }
            : {
                deliveredAt: now,
                paymentStatus: "paid",
              }),
        },

        $push: {
          statusHistory: {
            status: requestedStatus,
            updatedAt: now,
            updatedBy: new mongoose.Types.ObjectId(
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

    // Handle invalid transitions or missing payment
    if (!updatedOrder) {
      const existing = await Order.findOne({
        _id: orderId,
        deliveryPartnerId: req.userId,
      })
        .select("status paymentMethod paymentStatus")
        .lean();

      if (!existing) {
        res.status(404).json({
          success: false,
          message: "Assigned order not found",
        });
        return;
      }

      if (
        isCompletingDelivery &&
        existing.status === requiredStatus &&
        existing.paymentMethod === "COD" &&
        existing.paymentStatus === "pending" &&
        !paymentCollected
      ) {
        res.status(409).json({
          success: false,
          message:
            "Confirm that the full COD payment has been collected before completing delivery",
        });
        return;
      }

      res.status(409).json({
        success: false,
        message:
          "Order status or payment does not allow this action",
      });
      return;
    }

    // Emit real-time events after successful DB update
    await publishOrderStatus(updatedOrder);

    res.status(200).json({
      success: true,
      message: isCompletingDelivery
        ? "Order delivered successfully"
        : "Order picked up successfully",
      data: updatedOrder,
    });
  } catch (error) {
    console.error("Update delivery status error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to update delivery status",
    });
  }
}