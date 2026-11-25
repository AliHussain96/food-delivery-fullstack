import { createHmac, timingSafeEqual } from "node:crypto";
import { Request, Response } from "express";

import Order from "../models/Orders";

import {
  publishOrderCreated,
  publishOrderStatus,
} from "../services/orderEventService";

function verifyWebhookSignature(rawBody: Buffer, signature: string): boolean {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;

  if (!secret || !/^[a-f0-9]{64}$/i.test(signature)) {
    return false;
  }

  const expected = createHmac("sha256", secret).update(rawBody).digest();

  return timingSafeEqual(expected, Buffer.from(signature, "hex"));
}

export async function handleRazorpayWebhook(
  req: Request,
  res: Response,
): Promise<void> {
  try {
    const signature = req.header("x-razorpay-signature");

    if (
      !signature ||
      !Buffer.isBuffer(req.body) ||
      !verifyWebhookSignature(req.body, signature)
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid webhook signature.",
      });
      return;
    }

    const event = JSON.parse(req.body.toString("utf8"));

    if (event.event !== "payment.captured") {
      res.status(200).json({
        success: true,
        message: "Event acknowledged.",
      });
      return;
    }

    const payment = event.payload?.payment?.entity;

    if (
      typeof payment?.id !== "string" ||
      typeof payment?.order_id !== "string" ||
      payment.status !== "captured" ||
      payment.currency !== "INR" ||
      !Number.isSafeInteger(payment.amount)
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid payment payload.",
      });
      return;
    }

    const order = await Order.findOne({
      razorpayOrderId: payment.order_id,
      paymentMethod: "RAZORPAY",
    });

    if (!order) {
      // Return an error so Razorpay can retry while
      // the missing order is investigated.
      res.status(503).json({
        success: false,
        message: "Payment order not found.",
      });
      return;
    }

    const expectedAmount = Math.round(order.totalAmount * 100);

    if (payment.amount !== expectedAmount) {
      console.error("Webhook payment amount mismatch", {
        orderId: String(order._id),
        paymentId: payment.id,
      });

      res.status(409).json({
        success: false,
        message: "Payment amount mismatch.",
      });
      return;
    }

    // Duplicate delivery: already processed successfully.
    if (
      order.paymentStatus === "paid" &&
      order.razorpayPaymentId === payment.id
    ) {
      res.status(200).json({
        success: true,
        message: "Payment already processed.",
      });
      return;
    }

    // Do not automatically reactivate cancelled orders.
    if (order.status !== "pending") {
      res.status(409).json({
        success: false,
        message: "Order requires payment reconciliation.",
      });
      return;
    }

    const updated = await Order.findOneAndUpdate(
      {
        _id: order._id,
        paymentMethod: "RAZORPAY",
        paymentStatus: "pending",
        status: "pending",
        razorpayOrderId: payment.order_id,
      },
      {
        $set: {
          paymentStatus: "paid",
          razorpayPaymentId: payment.id,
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
      const latest = await Order.findById(order._id);

      if (
        latest?.paymentStatus === "paid" &&
        latest.razorpayPaymentId === payment.id
      ) {
        res.status(200).json({
          success: true,
          message: "Payment already processed.",
        });
        return;
      }

      res.status(409).json({
        success: false,
        message: "Payment requires reconciliation.",
      });
      return;
    }

    await publishOrderCreated(updated);

    await publishOrderStatus(updated);

    res.status(200).json({
      success: true,
      message: "Payment confirmed.",
    });
  } catch (error) {
    console.error("Razorpay webhook error:", error);

    res.status(500).json({
      success: false,
      message: "Webhook processing failed.",
    });
  }
}
