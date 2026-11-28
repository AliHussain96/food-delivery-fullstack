import { Response } from "express";
import mongoose from "mongoose";
import Order from "../models/Orders";
import { calculateOrderTotal } from "../utils/calculateOrderTotal";
import MenuItem from "../models/MenuItem";
import { AuthRequest } from "../middleware/authMiddleware";
import Restaurant from "../models/Restaurant";
import Address from "../models/Address";
import { isDeliveryAvailable } from "../utils/deliveryAvailability";
import {
  publishOrderCreated,
  publishOrderStatus,
} from "../services/orderEventService";

// POST /api/orders

export async function createOrder(
  req: AuthRequest,
  res: Response,
): Promise<void> {
  try {
    const userId = req.userId;

    const {
      customerName,
      phone,
      address,
      addressId,
      city,
      area,
      items,
      paymentMethod = "COD",
    } = req.body ?? {};

    if (!["COD", "RAZORPAY"].includes(paymentMethod)) {
      res.status(400).json({
        success: false,
        message: "Invalid payment method.",
      });
      return;
    }

    if (!userId) {
      res.status(401).json({
        success: false,
        message: "Please login to place an order",
      });
      return;
    }

    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({
        success: false,
        message: "Your cart is empty or invalid",
      });
      return;
    }

    // Validate menu items.
    const validItems = items.every((item: unknown) => {
      if (!item || typeof item !== "object") {
        return false;
      }

      const entry = item as Record<string, unknown>;

      return (
        typeof entry.menuItemId === "string" &&
        mongoose.isValidObjectId(entry.menuItemId) &&
        typeof entry.quantity === "number" &&
        Number.isInteger(entry.quantity) &&
        entry.quantity > 0 &&
        entry.quantity <= 100
      );
    });

    if (!validItems) {
      res.status(400).json({
        success: false,
        message: "Invalid order items",
      });
      return;
    }

    const requestedItems = items as {
      menuItemId: string;
      quantity: number;
    }[];

    // Combine duplicate menu items.
    const quantities = new Map<string, number>();

    for (const item of requestedItems) {
      const id = String(new mongoose.Types.ObjectId(item.menuItemId));

      const next = (quantities.get(id) ?? 0) + item.quantity;

      if (next > 100) {
        res.status(400).json({
          success: false,
          message: "Maximum quantity is 100 per item",
        });
        return;
      }

      quantities.set(id, next);
    }

    // Load available menu items from MongoDB.
    const menuItems = await MenuItem.find({
      _id: { $in: [...quantities.keys()] },
      isAvailable: true,
    })
      .select("_id restaurantId name price")
      .lean();

    if (menuItems.length !== quantities.size) {
      res.status(400).json({
        success: false,
        message: "One or more menu items are unavailable",
      });
      return;
    }

    // All menu items must belong to one restaurant.
    const restaurantIds = [
      ...new Set(menuItems.map((item) => String(item.restaurantId))),
    ];

    if (restaurantIds.length !== 1) {
      res.status(400).json({
        success: false,
        message: "Please order from one restaurant at a time.",
      });
      return;
    }

    const restaurant = await Restaurant.findById(restaurantIds[0]);

    if (!restaurant) {
      res.status(404).json({
        success: false,
        message: "Restaurant not found",
      });
      return;
    }

    let deliveryName = "";
    let deliveryPhone = "";
    let deliveryAddress = "";
    let deliveryCity = "";
    let deliveryArea = "";

    // Saved address: load the user's actual record.
    if (addressId !== undefined && addressId !== null) {
      if (
        typeof addressId !== "string" ||
        !mongoose.isValidObjectId(addressId)
      ) {
        res.status(400).json({
          success: false,
          message: "Invalid saved address ID",
        });
        return;
      }

      const savedAddress = await Address.findOne({
        _id: addressId,
        userId,
      })
        .select("fullName phone addressLine area city state pincode")
        .lean();

      if (!savedAddress) {
        res.status(404).json({
          success: false,
          message: "Saved delivery address not found",
        });
        return;
      }

      deliveryName = savedAddress.fullName.trim();
      deliveryPhone = savedAddress.phone.trim();
      deliveryCity = savedAddress.city.trim();
      deliveryArea = savedAddress.area?.trim() ?? "";

      deliveryAddress = [
        savedAddress.addressLine,
        savedAddress.area,
        savedAddress.city,
        savedAddress.state,
        savedAddress.pincode,
      ]
        .filter(Boolean)
        .join(", ");
    } else {
      // Manual address: require structured location.
      if (
        typeof customerName !== "string" ||
        !customerName.trim() ||
        customerName.trim().length > 100 ||
        typeof phone !== "string" ||
        !/^[0-9]{10}$/.test(phone.trim()) ||
        typeof address !== "string" ||
        !address.trim() ||
        address.trim().length > 500 ||
        typeof city !== "string" ||
        !city.trim() ||
        city.trim().length > 100 ||
        typeof area !== "string" ||
        !area.trim() ||
        area.trim().length > 100
      ) {
        res.status(400).json({
          success: false,
          message: "Please provide valid delivery details, city and area.",
        });
        return;
      }

      deliveryName = customerName.trim();
      deliveryPhone = phone.trim();
      deliveryAddress = address.trim();
      deliveryCity = city.trim();
      deliveryArea = area.trim();
    }

    // Mandatory server-side delivery validation.
    const available = isDeliveryAvailable(restaurant, {
      city: deliveryCity,
      area: deliveryArea,
    });

    if (!available) {
      res.status(422).json({
        success: false,
        message:
          "This restaurant does not deliver to your selected city or area.",
      });
      return;
    }

    // Use current MongoDB prices, not browser prices.
    const orderItems = menuItems.map((menuItem) => ({
      menuItemId: menuItem._id,
      name: menuItem.name,
      price: menuItem.price,
      quantity: quantities.get(String(menuItem._id))!,
    }));

    const foodSubtotal = orderItems.reduce(
      (total, item) => total + item.price * item.quantity,
      0,
    );

    // Tax is disabled until an applicable rate is configured.
    // Do not assume all food orders are taxed at the same rate.
    const configuredRate = Number(process.env.FOOD_TAX_RATE ?? "0");
    if (
      !Number.isFinite(configuredRate) ||
      configuredRate < 0 ||
      configuredRate > 1
    ) {
      console.error("Invalid FOOD_TAX_RATE configuration");
      res.status(500).json({
        success: false,
        message: "Order pricing is temporarily unavailable",
      });
      return;
    }

    const pricing = calculateOrderTotal(foodSubtotal, configuredRate);

    // Create only after every validation succeeds.
    const order = await Order.create({
      userId,
      restaurantId: restaurant._id,
      customerName: deliveryName,
      phone: deliveryPhone,
      address: deliveryAddress,
      items: orderItems,
      subtotal: pricing.subtotal,
      deliveryFee: pricing.deliveryFee,
      taxAmount: pricing.taxAmount,
      totalAmount: pricing.totalAmount,
      paymentMethod,
      paymentStatus: "pending",
      status: "pending",
    });

    if (order.paymentMethod === "COD") {
      await publishOrderCreated(order);
    }

    res.status(201).json({
      success: true,
      message: "Order placed successfully",
      data: order,
    });
  } catch (error) {
    console.error("Create order error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to place order",
    });
  }
}

// GET /api/orders
export async function getOrders(
  req: AuthRequest,
  res: Response,
): Promise<void> {
  try {
    const userId = req.userId;

    if (!userId) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });
      return;
    }

    const filter = { userId };

    // Preserve existing frontend compatibility.
    const paginationRequested =
      req.query.page !== undefined || req.query.limit !== undefined;

    if (!paginationRequested) {
      const orders = await Order.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .lean();

      res.status(200).json({
        success: true,
        count: orders.length,
        data: orders,
      });

      return;
    }

    const rawPage = req.query.page ?? "1";
    const rawLimit = req.query.limit ?? "20";

    if (
      typeof rawPage !== "string" ||
      typeof rawLimit !== "string" ||
      !/^[1-9]\d*$/.test(rawPage) ||
      !/^[1-9]\d*$/.test(rawLimit)
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid pagination parameters",
      });
      return;
    }

    const page = Number(rawPage);
    const limit = Number(rawLimit);

    if (
      !Number.isSafeInteger(page) ||
      !Number.isSafeInteger(limit) ||
      page > 10000 ||
      limit > 100
    ) {
      res.status(400).json({
        success: false,
        message: "Pagination limit exceeded",
      });
      return;
    }

    const skip = (page - 1) * limit;

    const [orders, total] = await Promise.all([
      Order.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      Order.countDocuments(filter),
    ]);

    const totalPages = Math.ceil(total / limit);

    res.status(200).json({
      success: true,
      count: orders.length,
      data: orders,

      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    });
  } catch (error) {
    console.error("Get orders error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch orders",
    });
  }
}

/**
 * GET /api/orders/:id
 * Fetch an individual order belonging to the logged-in user.
 */
export async function getOrderById(
  req: AuthRequest,
  res: Response,
): Promise<void> {
  try {
    const userId = req.userId;
    const { id } = req.params;

    if (!userId) {
      res.status(401).json({
        success: false,
        message: "Please login to view your order",
      });
      return;
    }

    if (typeof id !== "string" || !mongoose.isValidObjectId(id)) {
      res.status(400).json({
        success: false,
        message: "Invalid order ID",
      });
      return;
    }

    const order = await Order.findOne({
      _id: id,
      userId,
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
    console.error("Get order by ID error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch order details",
    });
  }
}

export const cancelOrder = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const userId = req.userId;
    const orderId = req.params.id;

    if (!userId) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    if (typeof orderId !== "string" || !mongoose.isValidObjectId(orderId)) {
      res.status(400).json({
        success: false,
        message: "Invalid order ID.",
      });
      return;
    }

    // Atomic update prevents cancellation after
    // another request has advanced the order status.
    const cancelledOrder = await Order.findOneAndUpdate(
      {
        _id: orderId,
        userId,
        status: { $in: ["pending", "confirmed"] },
        paymentMethod: "COD",
        paymentStatus: "pending",
      },
      {
        $set: {
          status: "cancelled",
        },

        $push: {
          statusHistory: {
            status: "cancelled",
            updatedAt: new Date(),
            updatedBy: new mongoose.Types.ObjectId(userId),
          },
        },
      },
      {
        new: true,
        runValidators: true,
      },
    );

    if (cancelledOrder) {
      await publishOrderStatus(cancelledOrder);

      res.status(200).json({
        success: true,
        message: "Order cancelled successfully.",
        data: cancelledOrder,
      });

      return;
    }

    // Check ownership without exposing another
    const existingOrder = await Order.exists({
      _id: orderId,
      userId,
    });

    if (!existingOrder) {
      res.status(404).json({
        success: false,
        message: "Order not found.",
      });
      return;
    }

    res.status(409).json({
      success: false,
      message: "This order can no longer be cancelled.",
    });
  } catch (error) {
    console.error("Cancel order error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to cancel order.",
    });
  }
};
