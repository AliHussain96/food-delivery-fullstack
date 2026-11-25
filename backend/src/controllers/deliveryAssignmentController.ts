import { Response } from "express";
import mongoose from "mongoose";

import User from "../models/User";
import Order from "../models/Orders";
import Restaurant from "../models/Restaurant";

import { AuthRequest } from "../middleware/authMiddleware";

import {
  publishDeliveryAssignment,
} from "../services/orderEventService";

// GET /api/owner/delivery-partners
export async function getDeliveryPartners(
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

    const partners = await User.find({
      role: "delivery_partner",
    })
      .select("_id name")
      .sort({ name: 1 })
      .lean();

    res.status(200).json({
      success: true,
      count: partners.length,
      data: partners,
    });
  } catch (error) {
    console.error(
      "Get delivery partners error:",
      error,
    );

    res.status(500).json({
      success: false,
      message: "Unable to fetch delivery partners",
    });
  }
}

// PATCH /api/owner/orders/:orderId/assign
export async function assignDeliveryPartner(
  req: AuthRequest,
  res: Response,
): Promise<void> {
  try {
    const orderId = req.params.orderId;

    const { deliveryPartnerId } =
      req.body ?? {};

    if (
      !req.userId ||
      typeof orderId !== "string" ||
      !mongoose.isValidObjectId(orderId) ||
      typeof deliveryPartnerId !== "string" ||
      !mongoose.isValidObjectId(deliveryPartnerId)
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid order or delivery partner ID",
      });
      return;
    }

    // Verify delivery partner role
    const partner = await User.findOne({
      _id: deliveryPartnerId,
      role: "delivery_partner",
    }).select("_id name");

    if (!partner) {
      res.status(404).json({
        success: false,
        message: "Delivery partner not found",
      });
      return;
    }

    // Get restaurants owned by authenticated owner
    const restaurants = await Restaurant.find({
      ownerId: req.userId,
    }).select("_id");

    const restaurantIds = restaurants.map(
      (restaurant) => restaurant._id,
    );

    // Assign only eligible, unassigned orders
    const updatedOrder =
      await Order.findOneAndUpdate(
        {
          _id: orderId,
          restaurantId: {
            $in: restaurantIds,
          },
          status: {
            $in: [
              "preparing",
              "ready_for_pickup",
            ],
          },
          deliveryPartnerId: null,
          $or: [
            { paymentMethod: "COD" },
            {
              paymentMethod: "RAZORPAY",
              paymentStatus: "paid",
            },
          ],
        },
        {
          $set: {
            deliveryPartnerId: partner._id,
            assignedAt: new Date(),
          },
        },
        {
          new: true,
          runValidators: true,
        },
      );

    if (!updatedOrder) {
      const existing = await Order.exists({
        _id: orderId,
        restaurantId: {
          $in: restaurantIds,
        },
      });

      res.status(existing ? 409 : 404).json({
        success: false,
        message: existing
          ? "Order is not eligible for delivery assignment or is already assigned"
          : "Order not found",
      });
      return;
    }

    await publishDeliveryAssignment(
      updatedOrder,
    );

    res.status(200).json({
      success: true,
      message:
        "Delivery partner assigned successfully",
      data: updatedOrder,
    });
  } catch (error) {
    console.error(
      "Assign delivery partner error:",
      error,
    );

    res.status(500).json({
      success: false,
      message: "Unable to assign delivery partner",
    });
  }
}