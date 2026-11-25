import { createHmac, timingSafeEqual } from "node:crypto";
import { Response } from "express";
import mongoose from "mongoose";

import razorpay from "../config/razorpay";
import Order from "../models/Orders";
import { AuthRequest } from "../middleware/authMiddleware";

import {
  publishOrderCreated,
  publishOrderStatus,
} from "../services/orderEventService";

function validSignature(
  orderId: string,
  paymentId: string,
  signature: string,
): boolean {
  const secret = process.env.RAZORPAY_KEY_SECRET;

  if (!secret) return false;

  const expected = createHmac("sha256", secret)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");

  if (!/^[a-f0-9]{64}$/i.test(signature)) return false;

  return timingSafeEqual(
    Buffer.from(expected, "hex"),
    Buffer.from(signature, "hex"),
  );
}

// POST /api/payments/create-order
export async function createPaymentOrder(
  req: AuthRequest,
  res: Response,
): Promise<void> {
  try {
    const { orderId } = req.body ?? {};

    if (
      !req.userId ||
      typeof orderId !== "string" ||
      !mongoose.isValidObjectId(orderId)
    ) {
      res.status(400).json({
        success: false,
        message: "Valid order ID and authentication required.",
      });
      return;
    }

    const order = await Order.findOne({
      _id: orderId,
      userId: req.userId,
      paymentMethod: "RAZORPAY",
      paymentStatus: "pending",
      status: "pending",
    });

    if (!order) {
      res.status(404).json({
        success: false,
        message: "Unpaid online order not found.",
      });
      return;
    }

    if (order.razorpayOrderId) {
      res.status(200).json({
        success: true,
        data: {
          orderId: String(order._id),
          razorpayOrderId: order.razorpayOrderId,
          amount: Math.round(order.totalAmount * 100),
          currency: "INR",
          keyId: process.env.RAZORPAY_KEY_ID,
        },
      });
      return;
    }

    const amount = Math.round(order.totalAmount * 100);

    if (!Number.isSafeInteger(amount) || amount < 100) {
      res.status(400).json({
        success: false,
        message: "Invalid payment amount.",
      });
      return;
    }

    const paymentOrder = await razorpay.orders.create({
      amount,
      currency: "INR",
      receipt: String(order._id),
      notes: {
        foodnestOrderId: String(order._id),
      },
    });

    // Only one Razorpay order ID can be assigned.
    const updated = await Order.findOneAndUpdate(
      {
        _id: order._id,
        userId: req.userId,
        paymentStatus: "pending",
        status: "pending",
        razorpayOrderId: { $exists: false },
      },
      {
        $set: {
          razorpayOrderId: paymentOrder.id,
        },
      },
      { new: true },
    );

    if (!updated) {
      // A concurrent request may have created another
      // gateway order. Do not return an unlinked ID.
      res.status(409).json({
        success: false,
        message: "Payment initialization changed. Please retry.",
      });
      return;
    }

    res.status(201).json({
      success: true,
      data: {
        orderId: String(updated._id),
        razorpayOrderId: paymentOrder.id,
        amount,
        currency: "INR",
        keyId: process.env.RAZORPAY_KEY_ID,
      },
    });
  } catch (error) {
    console.error("Create payment order error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to initialize payment.",
    });
  }
}

// POST /api/payments/verify
export async function verifyPayment(
  req: AuthRequest,
  res: Response,
): Promise<void> {
  try {
    const {
      orderId,
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    } = req.body ?? {};

    if (
      !req.userId ||
      typeof orderId !== "string" ||
      !mongoose.isValidObjectId(orderId) ||
      typeof razorpay_order_id !== "string" ||
      typeof razorpay_payment_id !== "string" ||
      typeof razorpay_signature !== "string"
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid payment verification details.",
      });
      return;
    }

    const order = await Order.findOne({
      _id: orderId,
      userId: req.userId,
      paymentMethod: "RAZORPAY",
      razorpayOrderId: razorpay_order_id,
    });

    if (!order) {
      res.status(404).json({
        success: false,
        message: "Payment order not found.",
      });
      return;
    }

    if (
      !validSignature(
        razorpay_order_id,
        razorpay_payment_id,
        razorpay_signature,
      )
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid payment signature.",
      });
      return;
    }

    // Verify the actual payment state with Razorpay.
    const payment = await razorpay.payments.fetch(razorpay_payment_id);

    const expectedAmount = Math.round(order.totalAmount * 100);

    if (
      payment.order_id !== razorpay_order_id ||
      payment.status !== "captured" ||
      Number(payment.amount) !== expectedAmount ||
      payment.currency !== "INR"
    ) {
      res.status(409).json({
        success: false,
        message: "Payment has not been captured for the expected amount.",
      });
      return;
    }

    if (order.paymentStatus === "paid") {
      if (order.razorpayPaymentId === razorpay_payment_id) {
        res.status(200).json({
          success: true,
          message: "Payment already verified.",
          data: order,
        });
      } else {
        res.status(409).json({
          success: false,
          message: "Order has another verified payment.",
        });
      }
      return;
    }

    if (order.status === "cancelled") {
      res.status(409).json({
        success: false,
        message: "This order was cancelled. Payment requires reconciliation.",
      });
      return;
    }

    const updated = await Order.findOneAndUpdate(
      {
        _id: order._id,
        userId: req.userId,
        paymentMethod: "RAZORPAY",
        paymentStatus: "pending",
        status: "pending",
        razorpayOrderId: razorpay_order_id,
      },
      {
        $set: {
          paymentStatus: "paid",
          razorpayPaymentId: razorpay_payment_id,
          status: "confirmed",
        },

        $push: {
          statusHistory: {
            status: "confirmed",
            updatedAt: new Date(),
          },
        },
      },
      {
        new: true,
        runValidators: true,
      },
    );

    if (!updated) {
      res.status(409).json({
        success: false,
        message: "Order state changed during verification. Please refresh.",
      });
      return;
    }

    await publishOrderCreated(updated);

    await publishOrderStatus(updated);

    res.status(200).json({
      success: true,
      message: "Payment verified successfully.",
      data: updated,
    });
  } catch (error) {
    console.error("Verify payment error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to verify payment.",
    });
  }
}
