import {
  createHmac,
  timingSafeEqual,
} from "node:crypto";

import type { Response } from "express";

import mongoose from "mongoose";

import razorpay from "../config/razorpay";

import logger from "../config/logger";

import Order, {
  type IOrder,
} from "../models/Orders";

import type {
  AuthRequest,
} from "../middleware/authMiddleware";

import {
  publishOrderCreated,
  publishOrderStatus,
} from "../services/orderEventService";

// ======================================
// PAYMENT INITIALIZATION LOCK
// ======================================

const activePaymentRequests = new Set<string>();

const MAX_ACTIVE_PAYMENT_REQUESTS = 100;

// ======================================
// PAYMENT SIGNATURE VALIDATION
// ======================================

function validSignature(
  orderId: string,
  paymentId: string,
  signature: string,
): boolean {
  const secret = process.env.RAZORPAY_KEY_SECRET;

  if (
    !secret ||
    !/^[a-f0-9]{64}$/i.test(signature)
  ) {
    return false;
  }

  const expected = createHmac("sha256", secret)
    .update(`${orderId}|${paymentId}`)
    .digest();

  return timingSafeEqual(
    expected,
    Buffer.from(signature, "hex"),
  );
}

// ======================================
// PAYMENT AMOUNT VALIDATION
// ======================================

function getPaymentAmount(
  totalAmount: number,
): number | null {
  const amount = Math.round(totalAmount * 100);

  if (
    !Number.isSafeInteger(amount) ||
    amount < 100
  ) {
    return null;
  }

  return amount;
}

// ======================================
// SAFE ERROR METADATA
// ======================================

function getErrorMetadata(error: unknown) {
  return {
    errorName:
      error instanceof Error
        ? error.name
        : "UnknownError",
  };
}

// ======================================
// PUBLISH PAYMENT EVENTS
// ======================================

export async function publishPaymentEvents(
  order: IOrder,
): Promise<void> {
  try {
    await publishOrderCreated(order);
  } catch (error) {
    logger.error(
      {
        orderId: String(order._id),
        ...getErrorMetadata(error),
      },
      "Unable to publish paid order creation event",
    );
  }

  try {
    await publishOrderStatus(order);
  } catch (error) {
    logger.error(
      {
        orderId: String(order._id),
        ...getErrorMetadata(error),
      },
      "Unable to publish paid order status event",
    );
  }
}

// ======================================
// CREATE PAYMENT ORDER
// ======================================

export async function createPaymentOrder(
  req: AuthRequest,
  res: Response,
): Promise<void> {
  const { orderId } = req.body ?? {};

  if (
    !req.userId ||
    typeof orderId !== "string" ||
    !mongoose.isValidObjectId(orderId)
  ) {
    res.status(400).json({
      success: false,
      message:
        "Valid order ID and authentication required.",
    });

    return;
  }

  const lockKey = orderId.toLowerCase();

  if (activePaymentRequests.has(lockKey)) {
    res.status(409).json({
      success: false,
      message:
        "Payment initialization is already in progress. Please retry.",
    });

    return;
  }

  if (
    activePaymentRequests.size >=
    MAX_ACTIVE_PAYMENT_REQUESTS
  ) {
    res.status(503).json({
      success: false,
      message:
        "Payment service is busy. Please try again.",
    });

    return;
  }

  activePaymentRequests.add(lockKey);

  try {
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

    const amount = getPaymentAmount(
      order.totalAmount,
    );

    if (amount === null) {
      res.status(400).json({
        success: false,
        message: "Invalid payment amount.",
      });

      return;
    }

    // Reuse existing linked Razorpay order.

    if (order.razorpayOrderId) {
      res.status(200).json({
        success: true,

        data: {
          orderId: String(order._id),

          razorpayOrderId:
            order.razorpayOrderId,

          amount,
          currency: "INR",

          keyId:
            process.env.RAZORPAY_KEY_ID,
        },
      });

      return;
    }

    // Create gateway order.

    const paymentOrder =
      await razorpay.orders.create({
        amount,
        currency: "INR",

        receipt: String(order._id),

        notes: {
          foodnestOrderId: String(order._id),
        },
      });

    // Validate gateway response.

    if (
      !/^order_[a-zA-Z0-9]+$/.test(
        paymentOrder.id,
      ) ||
      Number(paymentOrder.amount) !== amount ||
      paymentOrder.currency !== "INR"
    ) {
      throw new Error(
        "Invalid gateway order response",
      );
    }

    // Atomically link gateway order.

    const updated = await Order.findOneAndUpdate(
      {
        _id: order._id,
        userId: req.userId,
        paymentMethod: "RAZORPAY",
        paymentStatus: "pending",
        status: "pending",
        totalAmount: order.totalAmount,

        razorpayOrderId: {
          $exists: false,
        },
      },
      {
        $set: {
          razorpayOrderId: paymentOrder.id,
        },
      },
      {
        new: true,
        runValidators: true,
      },
    );

    if (!updated) {
      logger.warn(
        {
          orderId: String(order._id),
        },
        "Gateway order could not be linked",
      );

      res.status(409).json({
        success: false,
        message:
          "Payment initialization changed. Please retry.",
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
    logger.error(
      {
        orderId,
        ...getErrorMetadata(error),
      },
      "Unable to initialize payment",
    );

    res.status(500).json({
      success: false,
      message: "Unable to initialize payment.",
    });
  } finally {
    activePaymentRequests.delete(lockKey);
  }
}

// ======================================
// VERIFY PAYMENT
// ======================================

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
        message:
          "Invalid payment verification details.",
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

    // Verify signature using the stored order ID.

    if (
      !validSignature(
        order.razorpayOrderId!,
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

    // Handle previously verified payments.

    if (order.paymentStatus === "paid") {
      if (
        order.razorpayPaymentId ===
        razorpay_payment_id
      ) {
        res.status(200).json({
          success: true,
          message: "Payment already verified.",
          data: order,
        });
      } else {
        res.status(409).json({
          success: false,
          message:
            "Order has another verified payment.",
        });
      }

      return;
    }

    // Reject invalid order states.

    if (
      order.status !== "pending" ||
      order.paymentStatus !== "pending"
    ) {
      res.status(409).json({
        success: false,
        message:
          "Order requires payment reconciliation.",
      });

      return;
    }

    const expectedAmount =
      getPaymentAmount(order.totalAmount);

    if (expectedAmount === null) {
      res.status(409).json({
        success: false,
        message: "Invalid order payment amount.",
      });

      return;
    }

    // Verify actual gateway payment.

    const payment =
      await razorpay.payments.fetch(
        razorpay_payment_id,
      );

    if (
      payment.id !== razorpay_payment_id ||
      payment.order_id !== razorpay_order_id ||
      payment.status !== "captured" ||
      Number(payment.amount) !== expectedAmount ||
      payment.currency !== "INR"
    ) {
      res.status(409).json({
        success: false,
        message:
          "Payment has not been captured for the expected amount.",
      });

      return;
    }

    // Atomic payment confirmation.

    const updated = await Order.findOneAndUpdate(
      {
        _id: order._id,
        userId: req.userId,
        paymentMethod: "RAZORPAY",
        paymentStatus: "pending",
        status: "pending",
        razorpayOrderId: razorpay_order_id,
        totalAmount: order.totalAmount,
      },
      {
        $set: {
          paymentStatus: "paid",

          razorpayPaymentId:
            razorpay_payment_id,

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

    // Handle concurrent webhook confirmation.

    if (!updated) {
      const latest = await Order.findOne({
        _id: order._id,
        userId: req.userId,
        paymentMethod: "RAZORPAY",
        razorpayOrderId: razorpay_order_id,
      });

      if (
        latest?.paymentStatus === "paid" &&
        latest.razorpayPaymentId ===
          razorpay_payment_id
      ) {
        res.status(200).json({
          success: true,
          message: "Payment already verified.",
          data: latest,
        });

        return;
      }

      res.status(409).json({
        success: false,
        message:
          "Order state changed. Please refresh.",
      });

      return;
    }

    // Notification failures must not invalidate
    // a successfully recorded payment.

    await publishPaymentEvents(updated);

    res.status(200).json({
      success: true,
      message: "Payment verified successfully.",
      data: updated,
    });
  } catch (error) {
    logger.error(
      getErrorMetadata(error),
      "Unable to verify payment",
    );

    res.status(500).json({
      success: false,
      message: "Unable to verify payment.",
    });
  }
}
