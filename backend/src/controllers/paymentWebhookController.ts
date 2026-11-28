import {
  createHmac,
  timingSafeEqual,
} from "node:crypto";

import type {
  Request,
  Response,
} from "express";

import Order from "../models/Orders";

import logger from "../config/logger";

import {
  publishPaymentEvents,
} from "./paymentController";

import {
  razorpayOrderIdSchema,
  razorpayPaymentIdSchema,
} from "../validators/paymentSchemas";

// ======================================
// WEBHOOK SIGNATURE VERIFICATION
// ======================================

function verifyWebhookSignature(
  rawBody: Buffer,
  signature: string,
): boolean {
  const secret =
    process.env.RAZORPAY_WEBHOOK_SECRET;

  if (
    !secret ||
    !/^[a-f0-9]{64}$/i.test(signature)
  ) {
    return false;
  }

  const expected = createHmac("sha256", secret)
    .update(rawBody)
    .digest();

  return timingSafeEqual(
    expected,
    Buffer.from(signature, "hex"),
  );
}

// ======================================
// RAZORPAY WEBHOOK
// ======================================

export async function handleRazorpayWebhook(
  req: Request,
  res: Response,
): Promise<void> {
  try {
    const signature = req.header(
      "x-razorpay-signature",
    );

    if (
      !signature ||
      !Buffer.isBuffer(req.body) ||
      !verifyWebhookSignature(
        req.body,
        signature,
      )
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid webhook signature.",
      });

      return;
    }

    // Parse authenticated webhook payload.

    let event;

    try {
      event = JSON.parse(
        req.body.toString("utf8"),
      );
    } catch {
      res.status(400).json({
        success: false,
        message: "Invalid webhook JSON.",
      });

      return;
    }

    if (
      !event ||
      typeof event !== "object" ||
      typeof event.event !== "string"
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid webhook payload.",
      });

      return;
    }

    // Only process captured payments.

    if (event.event !== "payment.captured") {
      res.status(200).json({
        success: true,
        message: "Event acknowledged.",
      });

      return;
    }

    const payment =
      event.payload?.payment?.entity;

    const paymentId =
      razorpayPaymentIdSchema.safeParse(
        payment?.id,
      );

    const gatewayOrderId =
      razorpayOrderIdSchema.safeParse(
        payment?.order_id,
      );

    if (
      !paymentId.success ||
      !gatewayOrderId.success ||
      payment.status !== "captured" ||
      payment.currency !== "INR" ||
      !Number.isSafeInteger(payment.amount) ||
      payment.amount < 100
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid payment payload.",
      });

      return;
    }

    // Find linked FoodNest order.

    const order = await Order.findOne({
      razorpayOrderId: gatewayOrderId.data,
      paymentMethod: "RAZORPAY",
    });

    if (!order) {
      logger.warn(
        "Webhook received for an unknown payment order",
      );

      res.status(503).json({
        success: false,
        message: "Payment order not found.",
      });

      return;
    }

    const expectedAmount = Math.round(
      order.totalAmount * 100,
    );

    // Verify expected payment amount.

    if (
      !Number.isSafeInteger(expectedAmount) ||
      expectedAmount < 100 ||
      payment.amount !== expectedAmount
    ) {
      logger.error(
        {
          orderId: String(order._id),
        },
        "Webhook payment amount mismatch",
      );

      res.status(409).json({
        success: false,
        message: "Payment amount mismatch.",
      });

      return;
    }

    // Idempotent webhook processing.

    if (
      order.paymentStatus === "paid" &&
      order.razorpayPaymentId === paymentId.data
    ) {
      res.status(200).json({
        success: true,
        message: "Payment already processed.",
      });

      return;
    }

    // Do not reactivate cancelled orders
    // or overwrite existing payment states.

    if (
      order.status !== "pending" ||
      order.paymentStatus !== "pending"
    ) {
      logger.warn(
        {
          orderId: String(order._id),
        },
        "Webhook payment requires reconciliation",
      );

      res.status(409).json({
        success: false,
        message:
          "Order requires payment reconciliation.",
      });

      return;
    }

    // Atomic payment confirmation.

    const updated = await Order.findOneAndUpdate(
      {
        _id: order._id,
        paymentMethod: "RAZORPAY",
        paymentStatus: "pending",
        status: "pending",

        razorpayOrderId:
          gatewayOrderId.data,

        totalAmount: order.totalAmount,
      },
      {
        $set: {
          paymentStatus: "paid",

          razorpayPaymentId:
            paymentId.data,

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

    // Handle simultaneous verification.

    if (!updated) {
      const latest = await Order.findById(
        order._id,
      );

      if (
        latest?.paymentStatus === "paid" &&
        latest.razorpayPaymentId ===
          paymentId.data
      ) {
        res.status(200).json({
          success: true,
          message: "Payment already processed.",
        });

        return;
      }

      res.status(409).json({
        success: false,
        message:
          "Payment requires reconciliation.",
      });

      return;
    }

    // Publish events without invalidating payment.

    await publishPaymentEvents(updated);

    res.status(200).json({
      success: true,
      message: "Payment confirmed.",
    });
  } catch (error) {
    logger.error(
      {
        errorName:
          error instanceof Error
            ? error.name
            : "UnknownError",
      },
      "Razorpay webhook processing failed",
    );

    res.status(500).json({
      success: false,
      message: "Webhook processing failed.",
    });
  }
}
