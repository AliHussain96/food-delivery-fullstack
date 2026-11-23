
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";

import {
  getOwnerAnalytics,
  type OwnerAnalytics as AnalyticsData,
} from "@/services/ownerAnalyticsService";

const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

export default function OwnerAnalytics() {
  const [analytics, setAnalytics] =
    useState<AnalyticsData | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadAnalytics() {
      try {
        setLoading(true);
        setError("");

        const data = await getOwnerAnalytics(
          controller.signal
        );

        if (!controller.signal.aborted) {
          setAnalytics(data);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load analytics"
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadAnalytics();

    return () => controller.abort();
  }, []);

  if (loading) {
    return (
      <p className="py-8 text-gray-600">
        Loading restaurant analytics...
      </p>
    );
  }

  if (error || !analytics) {
    return (
      <p role="alert" className="py-5 text-red-600">
        {error || "Analytics unavailable"}
      </p>
    );
  }

  const cards = [
    {
      label: "Total Restaurants",
      value: analytics.totalRestaurants,
    },
    {
      label: "Total Orders",
      value: analytics.totalOrders,
    },
    {
      label: "Pending Orders",
      value: analytics.statuses.pending,
    },
    {
      label: "Completed Order Value",
      value: currency.format(
        analytics.completedOrderValue
      ),
    },
  ];

  return (
    <section className="mt-8 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-2xl font-bold text-gray-900">
          Restaurant Analytics
        </h2>

        <Link
          href="/owner/orders"
          className="rounded-lg bg-orange-500 px-5 py-3 font-semibold text-white hover:bg-orange-600"
        >
          Manage Orders
        </Link>
      </div>

      {/* Statistics */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {cards.map((card) => (
          <div
            key={card.label}
            className="rounded-xl bg-white p-5 shadow-sm"
          >
            <p className="text-sm text-gray-500">
              {card.label}
            </p>

            <p className="mt-3 text-2xl font-bold text-gray-900">
              {card.value}
            </p>
          </div>
        ))}
      </div>

      {/* Daily sales chart */}
      <div className="rounded-xl bg-white p-5 shadow-sm">
        <h3 className="text-xl font-bold text-gray-900">
          Last 7 Days — Completed Order Value
        </h3>

        <p className="mt-1 text-sm text-gray-500">
          Grouped by order placement date (UTC)
        </p>

        <div className="mt-6 h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={analytics.dailySales}>
              <CartesianGrid strokeDasharray="3 3" />

              <XAxis
                dataKey="date"
                tickFormatter={(value: string) =>
                  value.slice(5)
                }
              />

              <YAxis width={65} />

              <Tooltip
                formatter={(value) =>
                  currency.format(Number(value ?? 0))
                }
              />

              <Line
                type="monotone"
                dataKey="revenue"
                name="Completed order value"
                stroke="#f97316"
                strokeWidth={3}
                dot
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Order status distribution */}
      <div className="rounded-xl bg-white p-5 shadow-sm">
        <h3 className="text-xl font-bold text-gray-900">
          Order Status Overview
        </h3>

        <div className="mt-5 grid grid-cols-2 gap-4 md:grid-cols-5">
          {Object.entries(analytics.statuses).map(
            ([status, count]) => (
              <div
                key={status}
                className="rounded-lg bg-gray-50 p-4 text-center"
              >
                <p className="text-2xl font-bold text-gray-900">
                  {count}
                </p>

                <p className="mt-1 text-sm capitalize text-gray-600">
                  {status}
                </p>
              </div>
            )
          )}
        </div>
      </div>

      {/* Restaurant performance */}
      <div className="rounded-xl bg-white p-5 shadow-sm">
        <h3 className="text-xl font-bold text-gray-900">
          Restaurant Performance
        </h3>

        {analytics.restaurantPerformance.length === 0 ? (
          <p className="mt-4 text-gray-600">
            No restaurants assigned yet.
          </p>
        ) : (
          <div className="mt-5 space-y-4">
            {analytics.restaurantPerformance.map(
              (restaurant) => (
                <div
                  key={restaurant.restaurantId}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-gray-200 p-4"
                >
                  <div>
                    <p className="font-semibold text-gray-900">
                      {restaurant.restaurantName}
                    </p>

                    <p className="mt-1 text-sm text-gray-600">
                      {restaurant.deliveredOrders} delivered orders
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="font-bold text-green-700">
                      {currency.format(
                        restaurant.completedOrderValue
                      )}
                    </p>

                    <Link
                      href={`/owner/restaurants/${restaurant.restaurantId}`}
                      className="mt-1 inline-block text-sm font-medium text-orange-600 hover:underline"
                    >
                      Manage Restaurant
                    </Link>
                  </div>
                </div>
              )
            )}
          </div>
        )}
      </div>
    </section>
  );
}
