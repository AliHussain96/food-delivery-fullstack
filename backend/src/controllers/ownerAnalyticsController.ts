
import { Response } from "express";
// import Order from "../models/Orders";
import Order, { type OrderStatus } from "../models/Orders";
import Restaurant from "../models/Restaurant";
import { AuthRequest } from "../middleware/authMiddleware";
import mongoose from "mongoose";

// Order statuses supported by FoodNest
// type OrderStatus =
//   | "pending"
//   | "confirmed"
//   | "preparing"
//   | "delivered"
//   | "cancelled";

interface StatusCount {
  _id: OrderStatus;
  count: number;
}

interface DailySale {
  date: string;
  revenue: number;
  orders: number;
}

interface RestaurantPerformance {
  restaurantId: string;
  restaurantName: string;
  deliveredOrders: number;
  completedOrderValue: number;
}

const roundMoney = (amount: number): number => {
  return Math.round(amount * 100) / 100;
};

// GET /api/owner/analytics
export async function getOwnerAnalytics(
  req: AuthRequest,
  res: Response
): Promise<void> {
  try {
    const ownerId = req.userId;

    if (!ownerId) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });
      return;
    }

    // 1. Fetch restaurants belonging to this owner
    const restaurants = await Restaurant.find({
      ownerId,
    })
      .select("_id name")
      .lean();

    const restaurantIds = restaurants.map(
      (restaurant) => restaurant._id
    );

    // 2. Match only eligible orders
    const orderFilter = {
      restaurantId: {
        $in: restaurantIds,
      },
      $or: [
        {
          paymentMethod: "COD",
        },
        {
          paymentMethod: "RAZORPAY",
          paymentStatus: "paid",
        },
      ],
    };

    // 3. Get status counts and delivered orders
    const statusCounts = await Order.aggregate<StatusCount>([
      {
        $match: orderFilter,
      },
      {
        $group: {
          _id: "$status",
          count: {
            $sum: 1,
          },
        },
      },
    ]);

   interface DeliveredOrder {
  restaurantId?: mongoose.Types.ObjectId;
  totalAmount: number;
  createdAt: Date;
}

const deliveredOrders = await Order.find({
  restaurantId: { $in: restaurantIds },
  status: "delivered",
  $or: [
    { paymentMethod: "COD" },
    {
      paymentMethod: "RAZORPAY",
      paymentStatus: "paid",
    },
  ],
})
  .select("restaurantId totalAmount createdAt")
  .lean<DeliveredOrder[]>();

    // 4. Initialize order statistics
    const statuses: Record<OrderStatus, number> = {
  pending: 0,
  confirmed: 0,
  preparing: 0,
  ready_for_pickup: 0,
  out_for_delivery: 0,
  delivered: 0,
  cancelled: 0,
};

    for (const item of statusCounts) {
      if (
        Object.prototype.hasOwnProperty.call(
          statuses,
          item._id
        )
      ) {
        statuses[item._id] = item.count;
      }
    }

    const totalOrders = Object.values(
      statuses
    ).reduce((total, count) => total + count, 0);

    // 5. Calculate completed order value
    const completedOrderValue = roundMoney(
      deliveredOrders.reduce(
        (total, order) =>
          total + order.totalAmount,
        0
      )
    );

    // 6. Generate last 7 UTC calendar days
    const today = new Date();

    const startOfTodayUTC = Date.UTC(
      today.getUTCFullYear(),
      today.getUTCMonth(),
      today.getUTCDate()
    );

    const dailySales: DailySale[] = [];

    for (let i = 6; i >= 0; i--) {
      const date = new Date(
        startOfTodayUTC - i * 24 * 60 * 60 * 1000
      );

      dailySales.push({
        date: date.toISOString().split("T")[0],
        revenue: 0,
        orders: 0,
      });
    }

    // 7. Build a lookup map for daily sales
    const salesMap = new Map<string, DailySale>();

    for (const day of dailySales) {
      salesMap.set(day.date, day);
    }

    // 8. Group delivered orders by creation date
    for (const order of deliveredOrders) {
      const orderDate = new Date(
        order.createdAt
      )
        .toISOString()
        .split("T")[0];

      const day = salesMap.get(orderDate);

      if (day) {
        day.revenue += order.totalAmount;
        day.orders += 1;
      }
    }

    // Round revenue to two decimal places
    for (const day of dailySales) {
      day.revenue = roundMoney(day.revenue);
    }

    // 9. Calculate performance for each restaurant
    const restaurantPerformance: RestaurantPerformance[] =
      restaurants.map((restaurant) => {
        const restaurantId = String(
          restaurant._id
        );

        const restaurantOrders =
          deliveredOrders.filter(
            (order) =>
              String(order.restaurantId) ===
              restaurantId
          );

        const restaurantRevenue = roundMoney(
          restaurantOrders.reduce(
            (total, order) =>
              total + order.totalAmount,
            0
          )
        );

        return {
          restaurantId,
          restaurantName: restaurant.name,
          deliveredOrders:
            restaurantOrders.length,
          completedOrderValue:
            restaurantRevenue,
        };
      });

    // 10. Return analytics response
    res.status(200).json({
      success: true,
      data: {
        totalRestaurants: restaurants.length,
        totalOrders,
        statuses,
        completedOrderValue,
        dailySales,
        restaurantPerformance,
      },
    });
  } catch (error: unknown) {
    console.error(
      "Owner analytics error:",
      error
    );

    res.status(500).json({
      success: false,
      message:
        "Unable to fetch owner analytics",
    });
  }
}
