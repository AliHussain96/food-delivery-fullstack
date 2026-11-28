import type { Request, Response } from "express";

import Order, {
  type OrderStatus,
} from "../models/Orders";

import logger from "../config/logger";

interface StatusAggregate {
  _id: OrderStatus;
  count: number;
  revenue: number;
}

interface DailyOrderAggregate {
  _id: string;
  orders: number;
}

interface DailyRevenueAggregate {
  _id: string;
  revenue: number;
}

export const getDashboardAnalytics = async (
  _req: Request,
  res: Response,
): Promise<void> => {
  try {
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

    const [
      statusResult,
      dailyOrderResult,
      dailyRevenueResult,
    ] = await Promise.all([
      // Calculate all order status counts
      // and delivered order revenue
      Order.aggregate<StatusAggregate>([
        {
          $group: {
            _id: "$status",

            count: {
              $sum: 1,
            },

            revenue: {
              $sum: {
                $cond: [
                  {
                    $eq: [
                      "$status",
                      "delivered",
                    ],
                  },
                  "$totalAmount",
                  0,
                ],
              },
            },
          },
        },
      ]),

      // Daily orders
      Order.aggregate<DailyOrderAggregate>([
        {
          $match: {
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

            orders: {
              $sum: 1,
            },
          },
        },
      ]),

      // Daily delivered order revenue
      Order.aggregate<DailyRevenueAggregate>([
        {
          $match: {
            status: "delivered",

            updatedAt: {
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
                date: "$updatedAt",
                timezone: "UTC",
              },
            },

            revenue: {
              $sum: "$totalAmount",
            },
          },
        },
      ]),
    ]);

    const statusMap = new Map(
      statusResult.map((item) => [
        item._id,
        item,
      ]),
    );

    const totalOrders = statusResult.reduce(
      (total, item) => total + item.count,
      0,
    );

    const pendingOrders =
      statusMap.get("pending")?.count ?? 0;

    const confirmedOrders =
      statusMap.get("confirmed")?.count ?? 0;

    const preparingOrders =
      statusMap.get("preparing")?.count ?? 0;

    const readyForPickupOrders =
      statusMap.get("ready_for_pickup")?.count ?? 0;

    const outForDeliveryOrders =
      statusMap.get("out_for_delivery")?.count ?? 0;

    const deliveredOrders =
      statusMap.get("delivered")?.count ?? 0;

    const cancelledOrders =
      statusMap.get("cancelled")?.count ?? 0;

    const totalRevenue =
      statusMap.get("delivered")?.revenue ?? 0;

    const deliveryRate =
      totalOrders > 0
        ? Number(
            (
              (deliveredOrders / totalOrders) *
              100
            ).toFixed(2),
          )
        : 0;

    const averageOrderValue =
      deliveredOrders > 0
        ? Number(
            (
              totalRevenue / deliveredOrders
            ).toFixed(2),
          )
        : 0;

    const dailyOrderMap = new Map(
      dailyOrderResult.map((item) => [
        item._id,
        item.orders,
      ]),
    );

    const dailyRevenueMap = new Map(
      dailyRevenueResult.map((item) => [
        item._id,
        item.revenue,
      ]),
    );

    const dates = Array.from(
      { length: 7 },
      (_, index) => {
        const date = new Date(startDate);

        date.setUTCDate(
          startDate.getUTCDate() + index,
        );

        return date.toISOString().slice(0, 10);
      },
    );

    const dailyOrders = dates.map((date) => ({
      date,
      orders: dailyOrderMap.get(date) ?? 0,
    }));

    const dailyRevenue = dates.map((date) => ({
      date,
      revenue: dailyRevenueMap.get(date) ?? 0,
    }));

    res.status(200).json({
      success: true,

      data: {
        totalOrders,
        totalRevenue,
        pendingOrders,
        confirmedOrders,
        preparingOrders,
        readyForPickupOrders,
        outForDeliveryOrders,
        deliveredOrders,
        cancelledOrders,
        dailyOrders,
        dailyRevenue,
        deliveryRate,
        averageOrderValue,
      },
    });
  } catch (error) {
    logger.error(
      {
        errorName:
          error instanceof Error
            ? error.name
            : "UnknownError",
      },
      "Dashboard analytics failed",
    );

    res.status(500).json({
      success: false,
      message: "Unable to load dashboard analytics.",
    });
  }
};
