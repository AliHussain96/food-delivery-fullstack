"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSocket } from "@/context/SocketContext";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";

import {
  LayoutDashboard,
  Store,
  ShoppingBag,
  ChartNoAxesCombined,
  Settings,
  RefreshCw,
  Search,
  ArrowUpRight,
  Clock3,
  CheckCircle2,
  Wallet,
  Menu,
  X,
  Plus,
} from "lucide-react";

import {
  getOwnerAnalytics,
  type OwnerAnalytics,
} from "@/services/ownerAnalyticsService";

import {
  getMyRestaurants,
  type OwnerRestaurant,
} from "@/services/ownerRestaurantService";



const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

export default function OwnerDashboardHome() {
  const { socket } = useSocket();
  const [analytics, setAnalytics] = useState<OwnerAnalytics | null>(null);

  const [restaurants, setRestaurants] = useState<OwnerRestaurant[]>([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [mobileMenu, setMobileMenu] = useState(false);

  const loadData = useCallback(async () => {
    const [stats, restaurantList] = await Promise.all([
      getOwnerAnalytics(),
      getMyRestaurants(),
    ]);

    setAnalytics(stats);
    setRestaurants(restaurantList);
  }, []);

  useEffect(() => {
    let active = true;

    async function initialize() {
      try {
        setLoading(true);

        const [stats, restaurantList] = await Promise.all([
          getOwnerAnalytics(),
          getMyRestaurants(),
        ]);

        if (!active) return;

        setAnalytics(stats);
        setRestaurants(restaurantList);
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Unable to load dashboard",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void initialize();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!socket) return;
    const controller = new AbortController();
    const refreshAnalytics = () => {
      void getOwnerAnalytics(controller.signal).then((data) => {
        if (!controller.signal.aborted) setAnalytics(data);
      }).catch((err) => {
        if (!controller.signal.aborted) console.error(err);
      });
    };
    socket.on("order:created", refreshAnalytics);
    socket.on("order:status_updated", refreshAnalytics);
    socket.on("connect", refreshAnalytics);
    return () => {
      controller.abort();
      socket.off("order:created", refreshAnalytics);
      socket.off("order:status_updated", refreshAnalytics);
      socket.off("connect", refreshAnalytics);
    };
  }, [socket]);

  async function refresh() {
    try {
      setRefreshing(true);
      setError("");
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to refresh dashboard",
      );
    } finally {
      setRefreshing(false);
    }
  }

  const filteredRestaurants = restaurants.filter((restaurant) => {
    const searchTerm = search.toLowerCase().trim();

    return (
      restaurant.name.toLowerCase().includes(searchTerm) ||
      (restaurant.city ?? "").toLowerCase().includes(searchTerm) ||
      (restaurant.area ?? "").toLowerCase().includes(searchTerm) ||
      restaurant.cuisine.toLowerCase().includes(searchTerm)
    );
  });

  const navItems = [
    {
      label: "Overview",
      href: "/owner/dashboard",
      icon: LayoutDashboard,
      active: true,
    },
    {
      label: "Restaurants",
      href: "#restaurants",
      icon: Store,
      active: false,
    },
    {
      label: "Orders",
      href: "/owner/orders",
      icon: ShoppingBag,
      active: false,
    },
    {
      label: "Analytics",
      href: "#analytics",
      icon: ChartNoAxesCombined,
      active: false,
    },
  ];

  const stats = analytics
    ? [
        {
          label: "Total Restaurants",
          value: analytics.totalRestaurants,
          icon: Store,
          color: "text-blue-600",
          bg: "bg-blue-50",
        },
        {
          label: "Total Orders",
          value: analytics.totalOrders,
          icon: ShoppingBag,
          color: "text-purple-600",
          bg: "bg-purple-50",
        },
        {
          label: "Pending Orders",
          value: analytics.statuses.pending,
          icon: Clock3,
          color: "text-orange-600",
          bg: "bg-orange-50",
        },
        {
          label: "Completed Order Value",
          value: currency.format(analytics.completedOrderValue),
          icon: Wallet,
          color: "text-green-600",
          bg: "bg-green-50",
        },
      ]
    : [];

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="text-lg font-medium text-gray-600">
          Loading FoodNest Dashboard...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full min-w-0 bg-[#f7f8fc] text-gray-900">
      {/* Mobile Header */}
      <div className="flex items-center justify-between border-b bg-white px-5 py-4 lg:hidden">
        <span className="text-xl font-extrabold text-orange-600">
          FoodNest Owner
        </span>

        <button
          type="button"
          onClick={() => setMobileMenu(!mobileMenu)}
          aria-label="Toggle navigation"
          className="rounded-lg p-2 text-gray-800"
        >
          {mobileMenu ? <X /> : <Menu />}
        </button>
      </div>

      <div className="flex min-h-screen w-full">
        {/* Sidebar */}
        <aside
          className={`w-64 shrink-0 border-r border-gray-200 bg-white p-5 ${
            mobileMenu ? "block" : "hidden lg:block"
          }`}
        >
          <div className="mb-10 hidden text-2xl font-extrabold text-orange-600 lg:block">
            FoodNest
            <span className="ml-2 text-sm font-medium text-gray-500">
              Owner
            </span>
          </div>

          <nav className="space-y-2">
            {navItems.map((item) => {
              const Icon = item.icon;

              return (
                <Link
                  key={item.label}
                  href={item.href}
                  onClick={() => setMobileMenu(false)}
                  className={`flex items-center gap-3 rounded-xl px-4 py-3 font-medium transition ${
                    item.active
                      ? "bg-orange-50 text-orange-600"
                      : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
                  }`}
                >
                  <Icon size={20} />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="mt-10 rounded-xl bg-orange-50 p-4">
            <p className="font-semibold text-orange-900">
              Restaurant Management
            </p>
            <p className="mt-2 text-sm text-orange-800">
              Manage menus, restaurant settings, and orders.
            </p>
          </div>
        </aside>

        {/* Main Content */}
        <main className="min-w-0 flex-1 px-5 py-8 lg:px-8 xl:px-10">
          <div className="mx-auto max-w-[1600px] space-y-9">
            {/* Heading */}
            <header className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-semibold text-orange-600">
                  Restaurant Owner Panel
                </p>

                <h1 className="mt-2 text-3xl font-extrabold tracking-tight lg:text-4xl">
                  Dashboard Overview
                </h1>

                <p className="mt-2 text-gray-500">
                  Track performance and manage your business.
                </p>
              </div>

              <button
                type="button"
                onClick={refresh}
                disabled={refreshing}
                className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-5 py-3 font-semibold text-gray-800 shadow-sm hover:bg-gray-50 disabled:opacity-50"
              >
                <RefreshCw
                  size={18}
                  className={refreshing ? "animate-spin" : ""}
                />
                {refreshing ? "Refreshing..." : "Refresh Data"}
              </button>
            </header>

            {error && (
              <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">
                {error}
              </p>
            )}

            {/* Horizontal KPI Cards */}
            <section className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
              {stats.map((stat) => {
                const Icon = stat.icon;

                return (
                  <div
                    key={stat.label}
                    className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-md"
                  >
                    <div className="flex items-center justify-between">
                      <div className={`rounded-xl p-3 ${stat.bg}`}>
                        <Icon size={24} className={stat.color} />
                      </div>

                      <ArrowUpRight size={19} className="text-gray-400" />
                    </div>

                    <p className="mt-5 text-sm font-medium text-gray-500">
                      {stat.label}
                    </p>

                    <h2 className="mt-2 text-3xl font-extrabold text-gray-900">
                      {stat.value}
                    </h2>
                  </div>
                );
              })}
            </section>

            {/* Analytics Chart */}
            {analytics && (
              <section
                id="analytics"
                className="scroll-mt-6 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm lg:p-8"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-2xl font-bold">Sales Overview</h2>
                    <p className="mt-1 text-sm text-gray-500">
                      Last 7 days · Completed order value
                    </p>
                  </div>

                  <Link
                    href="/owner/orders"
                    className="font-semibold text-orange-600 hover:underline"
                  >
                    View Orders →
                  </Link>
                </div>

                <div className="mt-8 h-[340px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={analytics.dailySales}>
                      <defs>
                        <linearGradient
                          id="salesGradient"
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="1"
                        >
                          <stop
                            offset="0%"
                            stopColor="#f97316"
                            stopOpacity={0.25}
                          />
                          <stop
                            offset="100%"
                            stopColor="#f97316"
                            stopOpacity={0}
                          />
                        </linearGradient>
                      </defs>

                      <CartesianGrid strokeDasharray="3 3" vertical={false} />

                      <XAxis
                        dataKey="date"
                        tickFormatter={(date: string) => date.slice(5)}
                      />

                      <YAxis width={65} />

                      <Tooltip
                        formatter={(value) =>
                          currency.format(Number(value ?? 0))
                        }
                      />

                      <Area
                        type="monotone"
                        dataKey="revenue"
                        stroke="#f97316"
                        strokeWidth={3}
                        fill="url(#salesGradient)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </section>
            )}

            {/* Restaurants */}
            <section
              id="restaurants"
              className="scroll-mt-6 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm lg:p-8"
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
  <div>
    <h2 className="text-2xl font-bold">
      My Restaurants
    </h2>

    <p className="mt-1 text-sm text-gray-500">
      Manage menus and restaurant details.
    </p>
  </div>

  <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">

    {/* Search Restaurants */}
    <div className="relative w-full sm:w-64">
      <Search
        size={19}
        className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
      />

      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search restaurants..."
        className="w-full rounded-xl border border-gray-200 py-3 pl-10 pr-4 text-gray-900 outline-none focus:border-orange-500"
      />
    </div>

    {/* Add Restaurant Button */}
    <Link
      href="/owner/restaurants/new"
      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-orange-500 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-orange-600 sm:w-auto"
    >
      <Plus size={20} />
      Add Restaurant
    </Link>

  </div>
</div>

              <div className="mt-6 overflow-x-auto">
                <table className="w-full min-w-[700px] text-left">
                  <thead className="bg-gray-50 text-sm text-gray-500">
                    <tr>
                      <th className="rounded-l-lg px-5 py-4">Restaurant</th>
                      <th className="px-5 py-4">Location</th>
                      <th className="px-5 py-4">Cuisine</th>
                      <th className="rounded-r-lg px-5 py-4 text-right">
                        Actions
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-gray-100">
                    {filteredRestaurants.map((restaurant) => (
                      <tr
                        key={restaurant._id}
                        className="transition hover:bg-orange-50/40"
                      >
                        <td className="px-5 py-5 font-semibold">
                          {restaurant.name}
                        </td>

                        <td className="px-5 py-5 text-gray-600">
                          {restaurant.city}, {restaurant.area}
                        </td>

                        <td className="px-5 py-5 text-gray-600">
                          {restaurant.cuisine}
                        </td>

                        <td className="px-5 py-5">
                          <div className="flex justify-end gap-3">
                            <Link
                              href={`/owner/restaurants/${restaurant._id}`}
                              className="rounded-lg bg-orange-500 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-600"
                            >
                              Manage Menu
                            </Link>

                            <Link
                              href={`/owner/restaurants/${restaurant._id}/settings`}
                              className="inline-flex items-center gap-2 rounded-lg border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-100"
                            >
                              <Settings size={16} />
                              Settings
                            </Link>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {filteredRestaurants.length === 0 && (
                  <p className="py-10 text-center text-gray-500">
                    No matching restaurants found.
                  </p>
                )}
              </div>
            </section>

            {/* Order Status Quick Access */}
            {analytics && (
              <section className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm lg:p-8">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-2xl font-bold">Order Management</h2>

                  <Link
                    href="/owner/orders"
                    className="font-semibold text-orange-600 hover:underline"
                  >
                    All Orders →
                  </Link>
                </div>

                <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
                  {Object.entries(analytics.statuses).map(([status, count]) => (
                    <Link
                      key={status}
                      href={`/owner/orders?status=${status}`}
                      className="rounded-xl border border-gray-200 p-5 text-center transition hover:border-orange-400 hover:bg-orange-50"
                    >
                      <p className="text-3xl font-extrabold">{count}</p>
                      <p className="mt-2 text-sm font-medium capitalize text-gray-500">
                        {status.replaceAll("_", " ")}
                      </p>
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
