import type { Response } from "express";

import Order, {
  type OrderStatus,
} from "../models/Orders";

import Restaurant from "../models/Restaurant";

import type {
  AuthRequest,
} from "../middleware/authMiddleware";

import logger from "../config/logger";

interface StatusCount {
  _id: OrderStatus;
  count: number;
}

interface DailySaleAggregate {
  _id: string;
  revenue: number;
  orders: number;
}

interface RestaurantAggregate {
  _id: unknown;
  revenue: number;
  orders: number;
}

const roundMoney = (amount: number): number => {
  return Math.round(amount * 100) / 100;
};

// GET /api/owner/analytics
export async function getOwnerAnalytics(
  req: AuthRequest,
  res: Response,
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

    // Fetch owned restaurants
    const restaurants = await Restaurant.find({
      ownerId,
    })
      .select("_id name")
      .lean();

    const restaurantIds = restaurants.map(
      (restaurant) => restaurant._id,
    );

    // Eligible orders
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

    const deliveredFilter = {
      ...orderFilter,
      status: "delivered",
    };

    // Last seven UTC calendar days
    const now = new Date();

    const todayUTC = new Date(
      Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate(),
      ),
    );

    const startDate = new Date(todayUTC);
    startDate.setUTCDate(
      startDate.getUTCDate() - 6,
    );

    const endDate = new Date(todayUTC);
    endDate.setUTCDate(
      endDate.getUTCDate() + 1,
    );

    // Execute independent aggregations concurrently
    const [
      statusCounts,
      dailyResults,
      restaurantResults,
    ] = await Promise.all([
      Order.aggregate<StatusCount>([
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
      ]),

      Order.aggregate<DailySaleAggregate>([
        {
          $match: {
            ...deliveredFilter,

            createdAt: {
              $gte: startDate,
              $lt: endDate,
            },
          },
        },
        {
          $group: {
            _id: {
              $dateToString: {
                format: "%Y-%m-%d",
                date: "$createdAt",
                timezone: "UTC",
              },
            },

            revenue: {
              $sum: "$totalAmount",
            },

            orders: {
              $sum: 1,
            },
          },
        },
      ]),

      Order.aggregate<RestaurantAggregate>([
        {
          $match: deliveredFilter,
        },
        {
          $group: {
            _id: "$restaurantId",

            revenue: {
              $sum: "$totalAmount",
            },

            orders: {
              $sum: 1,
            },
          },
        },
      ]),
    ]);

    // Initialize status counts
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
          item._id,
        )
      ) {
        statuses[item._id] = item.count;
      }
    }

    const totalOrders = Object.values(
      statuses,
    ).reduce(
      (total, count) => total + count,
      0,
    );

    // Total completed order value
    const completedOrderValue = roundMoney(
      restaurantResults.reduce(
        (total, item) => total + item.revenue,
        0,
      ),
    );

    // Build daily sales lookup
    const dailyMap = new Map(
      dailyResults.map((item) => [
        item._id,
        item,
      ]),
    );

    const dailySales = Array.from(
      { length: 7 },
      (_, index) => {
        const date = new Date(startDate);

        date.setUTCDate(
          startDate.getUTCDate() + index,
        );

        const dateString =
          date.toISOString().slice(0, 10);

        const result = dailyMap.get(dateString);

        return {
          date: dateString,

          revenue: roundMoney(
            result?.revenue ?? 0,
          ),

          orders: result?.orders ?? 0,
        };
      },
    );

    // Build restaurant performance lookup
    const performanceMap = new Map(
      restaurantResults.map((item) => [
        String(item._id),
        item,
      ]),
    );

    const restaurantPerformance =
      restaurants.map((restaurant) => {
        const restaurantId = String(
          restaurant._id,
        );

        const result =
          performanceMap.get(restaurantId);

        return {
          restaurantId,

          restaurantName: restaurant.name,

          deliveredOrders:
            result?.orders ?? 0,

          completedOrderValue: roundMoney(
            result?.revenue ?? 0,
          ),
        };
      });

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
  } catch (error) {
    logger.error(
      {
        requestId: req.id,

        errorName:
          error instanceof Error
            ? error.name
            : "UnknownError",
      },
      "Owner analytics failed",
    );

    res.status(500).json({
      success: false,
      message: "Unable to fetch owner analytics",
    });
  }
}
