"use client";

import {
  useEffect,
  useMemo,
  useState,
  useRef,
  useCallback,
} from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";

import OrderCard from "@/components/OrderCard";

import OrderHistoryFilters, {
  type OrderStatusFilter,
  type OrderSort,
} from "@/components/orders/OrderHistoryFilters";

import { useAuth } from "@/context/AuthContext";
import { useSocket } from "@/context/SocketContext";

import { getAllOrders } from "@/services/orderService";

import type { Order } from "@/types/order";

export default function OrdersPage() {
  const { user, authLoading } = useAuth();

  return (
    <OrdersContent
      key={JSON.stringify([user?._id, authLoading])}
    />
  );
}

function OrdersContent() {
  const router = useRouter();

  // Authentication
  const { user, authLoading } = useAuth();

  const userId = user?._id;

  // Socket.IO connection
  const { socket, isConnected } = useSocket();

  // Order states
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const [lastUpdated, setLastUpdated] =
    useState<Date | null>(null);

  // Filter states
  const [search, setSearch] = useState("");

  const [statusFilter, setStatusFilter] =
    useState<OrderStatusFilter>("all");

  const [sort, setSort] =
    useState<OrderSort>("newest");

  // Store the current API request
  const requestRef =
    useRef<AbortController | null>(null);

  // Fetch customer orders
  const loadOrders = useCallback(
    async (showLoading = false) => {
      if (!userId) return;

      // Cancel any previous request
      requestRef.current?.abort();

      const controller = new AbortController();

      requestRef.current = controller;

      try {
        if (showLoading) {
          setLoading(true);
        } else {
          setRefreshing(true);
        }

        setError("");

        const data = await getAllOrders(
          controller.signal
        );

        // Ignore cancelled or outdated requests
        if (
          controller.signal.aborted ||
          requestRef.current !== controller
        ) {
          return;
        }

        setOrders(data);
        setLastUpdated(new Date());
      } catch (err) {
        // Ignore intentional request cancellation
        if (controller.signal.aborted) return;

        if (
          err instanceof Error &&
          err.name === "AbortError"
        ) {
          return;
        }

        setError(
          err instanceof Error
            ? err.message
            : "Failed to load orders"
        );
      } finally {
        if (
          !controller.signal.aborted &&
          requestRef.current === controller
        ) {
          setLoading(false);
          setRefreshing(false);

          requestRef.current = null;
        }
      }
    },
    [userId]
  );
useEffect(() => {
  if (authLoading) return;

  if (!userId) {
    router.replace("/login");
    return;
  }

  const controller = new AbortController();

  requestRef.current = controller;

  getAllOrders(controller.signal)
    .then((data) => {
      if (
        controller.signal.aborted ||
        requestRef.current !== controller
      ) {
        return;
      }

      setOrders(data);
      setLastUpdated(new Date());
    })
    .catch((err: unknown) => {
      if (controller.signal.aborted) return;

      setError(
        err instanceof Error
          ? err.message
          : "Failed to load orders"
      );
    })
    .finally(() => {
      if (
        !controller.signal.aborted &&
        requestRef.current === controller
      ) {
        setLoading(false);
        setRefreshing(false);
        requestRef.current = null;
      }
    });

  return () => {
    requestRef.current?.abort();
    requestRef.current = null;
  };
}, [authLoading, userId, router]);

  // Real-time Socket.IO listeners
  useEffect(() => {
    if (!socket || authLoading || !userId) {
      return;
    }

    const refreshOrders = () => {
      void loadOrders();
    };

    socket.on(
      "order:created",
      refreshOrders
    );

    socket.on(
      "order:status_updated",
      refreshOrders
    );

    socket.on(
      "delivery:assigned",
      refreshOrders
    );

    // Fetch latest data after reconnecting
    socket.on("connect", refreshOrders);

    // if (socket.connected) {
    //   refreshOrders();
    // }

    return () => {
      socket.off(
        "order:created",
        refreshOrders
      );

      socket.off(
        "order:status_updated",
        refreshOrders
      );

      socket.off(
        "delivery:assigned",
        refreshOrders
      );

      socket.off("connect", refreshOrders);
    };
  }, [socket, authLoading, userId, loadOrders]);

  // Fallback polling when Socket.IO is disconnected
  useEffect(() => {
    if (
      authLoading ||
      !userId ||
      isConnected
    ) {
      return;
    }

    const interval = window.setInterval(() => {
      if (
        document.visibilityState === "visible" &&
        !requestRef.current
      ) {
        void loadOrders();
      }
    }, 30000);

    return () => {
      window.clearInterval(interval);
    };
  }, [
    authLoading,
    userId,
    isConnected,
    loadOrders,
  ]);

  // Manual refresh
  async function handleRefresh() {
    await loadOrders();
  }

  // Search, filter and sort orders
  const filteredOrders = useMemo(() => {
    const query = search.trim().toLowerCase();

    return orders
      .filter((order) => {
        const matchesStatus =
          statusFilter === "all" ||
          order.status === statusFilter;

        const matchesOrderId = order._id
          .toLowerCase()
          .includes(query);

        const matchesFoodName = order.items.some(
          (item) =>
            item.name.toLowerCase().includes(query)
        );

        return (
          matchesStatus &&
          (matchesOrderId || matchesFoodName)
        );
      })
      .sort((a, b) => {
        const dateA = new Date(
          a.createdAt
        ).getTime();

        const dateB = new Date(
          b.createdAt
        ).getTime();

        return sort === "newest"
          ? dateB - dateA
          : dateA - dateB;
      });
  }, [orders, search, statusFilter, sort]);

  // Reset filters
  function handleClearFilters() {
    setSearch("");
    setStatusFilter("all");
    setSort("newest");
  }

  const hasActiveFilters =
    search.trim() !== "" ||
    statusFilter !== "all" ||
    sort !== "newest";

  // Authentication and loading state
  if (authLoading || loading || !userId) {
    return (
      <main className="min-h-screen bg-gray-50 p-10 text-center">
        <div className="mx-auto mt-20">
          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-orange-500 border-t-transparent" />

          <p className="text-gray-600">
            Loading your orders...
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-gray-50 px-6 py-12">
      <div className="mx-auto max-w-6xl">

        {/* Page heading */}
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">
              My Orders
            </h1>

            <p className="mt-2 text-gray-600">
              Track your orders and view your order history.
            </p>

            {lastUpdated && (
              <p className="mt-2 text-xs text-gray-500">
                Last updated:{" "}
                {lastUpdated.toLocaleTimeString("en-IN")}
              </p>
            )}
          </div>

          {/* Live status and refresh */}
          <div className="flex flex-wrap items-center gap-3">

            <div
              className={`flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold ${
                isConnected
                  ? "bg-green-100 text-green-700"
                  : "bg-gray-200 text-gray-600"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  isConnected
                    ? "animate-pulse bg-green-500"
                    : "bg-gray-500"
                }`}
              />

              {isConnected
                ? "Live Connected"
                : "Live Updates Disconnected"}
            </div>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-700 transition hover:bg-orange-50 disabled:opacity-50"
            >
              <RefreshCw
                size={16}
                className={
                  refreshing
                    ? "animate-spin"
                    : ""
                }
              />

              {refreshing
                ? "Refreshing..."
                : "Refresh Orders"}
            </button>
          </div>
        </div>

        {/* API error */}
        {error && (
          <div
            role="alert"
            className="mb-6 rounded-xl bg-red-50 p-6 text-red-700"
          >
            {error}

            <button
              type="button"
              onClick={handleRefresh}
              className="ml-3 font-semibold underline"
            >
              Try Again
            </button>
          </div>
        )}

        {/* No orders */}
        {orders.length === 0 ? (
          !error && (
            <div className="rounded-xl bg-white p-10 text-center shadow">
              <h2 className="text-xl font-semibold text-gray-900">
                No orders yet
              </h2>

              <p className="mt-3 text-gray-600">
                Your previous orders will appear here.
              </p>

              <Link
                href="/restaurants"
                className="mt-6 inline-block rounded-lg bg-orange-500 px-6 py-3 font-semibold text-white hover:bg-orange-600"
              >
                Explore Restaurants
              </Link>
            </div>
          )
        ) : (
          <div className="space-y-6">

            {/* Search and filter controls */}
            <OrderHistoryFilters
              search={search}
              onSearchChange={setSearch}
              status={statusFilter}
              onStatusChange={setStatusFilter}
              sort={sort}
              onSortChange={setSort}
            />

            {/* Results count and reset */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm font-medium text-gray-600">
                Showing{" "}
                <span className="font-bold text-gray-900">
                  {filteredOrders.length}
                </span>{" "}
                of{" "}
                <span className="font-bold text-gray-900">
                  {orders.length}
                </span>{" "}
                orders
              </p>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-100"
                >
                  Clear Filters
                </button>
              )}
            </div>

            {/* Filtered order cards */}
            {filteredOrders.length > 0 ? (
              <div className="grid gap-6 md:grid-cols-2">
                {filteredOrders.map((order) => (
                  <OrderCard
                    key={order._id}
                    order={order}
                  />
                ))}
              </div>
            ) : (
              <div className="rounded-xl bg-white p-10 text-center shadow">
                <h2 className="text-xl font-semibold text-gray-900">
                  No matching orders found
                </h2>

                <p className="mt-3 text-gray-600">
                  Try a different search term or order status.
                </p>

                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="mt-6 rounded-lg bg-orange-500 px-6 py-3 font-semibold text-white hover:bg-orange-600"
                >
                  Clear Filters
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
