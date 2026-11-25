"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { useSocket } from "@/context/SocketContext";
import {
  getDeliveryPartners,
  assignDeliveryPartner,
  type DeliveryPartner,
} from "@/services/deliveryPartnerService";

import {
  getMyRestaurants,
  type OwnerRestaurant,
} from "@/services/ownerRestaurantService";

import {
  getOwnerOrders,
  getOwnerOrderStats,
  updateOwnerOrderStatus,
  type OwnerOrder,
  type OwnerOrderStats,
  type OwnerOrderStatus,
} from "@/services/ownerOrderService";

const nextStatus: Partial<Record<OwnerOrderStatus, OwnerOrderStatus>> = {
  pending: "confirmed",
  confirmed: "preparing",
  preparing: "ready_for_pickup",
};

const buttonLabels: Partial<Record<OwnerOrderStatus, string>> = {
  pending: "Confirm Order",
  confirmed: "Start Preparing",
  preparing: "Mark Ready for Pickup",
};

const statusColors: Record<OwnerOrderStatus, string> = {
  pending: "bg-yellow-100 text-yellow-800",
  confirmed: "bg-blue-100 text-blue-800",
  preparing: "bg-purple-100 text-purple-800",
  ready_for_pickup: "bg-orange-100 text-orange-800",
  out_for_delivery: "bg-cyan-100 text-cyan-800",
  delivered: "bg-green-100 text-green-800",
  cancelled: "bg-red-100 text-red-800",
};

type FilterStatus = "all" | OwnerOrderStatus;

const emptyStats: OwnerOrderStats = {
  totalOrders: 0,
  pendingOrders: 0,
  confirmedOrders: 0,
  preparingOrders: 0,
  readyForPickupOrders: 0,
  outForDeliveryOrders: 0,
  deliveredOrders: 0,
  cancelledOrders: 0,
  revenue: 0,
};

const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
});

function formatDate(date: string) {
  return new Date(date).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function OwnerOrdersContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, authLoading } = useAuth();

  const { socket, isConnected } = useSocket();
  const [partners, setPartners] = useState<DeliveryPartner[]>([]);
  const [partnerError, setPartnerError] = useState("");
  const [selectedPartners, setSelectedPartners] = useState<
    Record<string, string>
  >({});
  const isOwner = user?.role === "restaurant_owner";

  const [orders, setOrders] = useState<OwnerOrder[]>([]);
  const [stats, setStats] = useState<OwnerOrderStats>(emptyStats);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [filter, setFilter] = useState<FilterStatus>("all");

  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const [restaurants, setRestaurants] = useState<OwnerRestaurant[]>([]);
  const [selectedRestaurant, setSelectedRestaurant] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  // Keep the status filter synchronized with dashboard links.
  useEffect(() => {
    const status = searchParams.get("status");
    const validStatuses: FilterStatus[] = [
      "all",
      "pending",
      "confirmed",
      "preparing",
      "ready_for_pickup",
      "out_for_delivery",
      "delivered",
      "cancelled",
    ];
    setFilter(
      validStatuses.includes(status as FilterStatus)
        ? (status as FilterStatus)
        : "all",
    );
  }, [searchParams]);

  useEffect(() => {
    if (authLoading || !isOwner) return;
    let active = true;
    async function fetchRestaurants() {
      try {
        const data = await getMyRestaurants();
        if (active) setRestaurants(data);
      } catch (err) {
        console.error("Unable to fetch restaurants:", err);
      }
    }
    void fetchRestaurants();
    return () => {
      active = false;
    };
  }, [authLoading, isOwner]);

  const loadOrders = useCallback(async (signal?: AbortSignal) => {
    try {
      const [orderData, statsData] = await Promise.all([
        getOwnerOrders(signal),
        getOwnerOrderStats(signal),
      ]);

      if (signal?.aborted) return;

      setOrders(orderData);
      setStats(statsData);
      setLastUpdated(new Date());
    } catch (err) {
      if (signal?.aborted) return;

      if (err instanceof Error && err.name === "AbortError") {
        return;
      }

      throw err;
    }
  }, []);

  useEffect(() => {
    if (authLoading || !isOwner) return;

    let active = true;
    let inProgress = false;

    const interval = window.setInterval(async () => {
      if (!active || inProgress || document.hidden) return;

      inProgress = true;

      try {
        await loadOrders();
      } catch (err) {
        console.error("Auto-refresh failed:", err);
      } finally {
        inProgress = false;
      }
    }, 30000);

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [authLoading, isOwner, loadOrders]);

  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      router.replace("/login");
    } else if (!isOwner) {
      router.replace("/");
    }
  }, [authLoading, user, isOwner, router]);

  useEffect(() => {
    if (authLoading || !isOwner) return;

    const controller = new AbortController();

    async function load() {
      try {
        setLoading(true);
        setError("");

        await loadOrders(controller.signal);
      } catch (err) {
        if (controller.signal.aborted) return;

        setError(err instanceof Error ? err.message : "Unable to load orders");
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void load();

    return () => controller.abort();
  }, [authLoading, isOwner, loadOrders]);

  useEffect(() => {
    if (authLoading || !isOwner) return;
    const controller = new AbortController();
    getDeliveryPartners(controller.signal)
      .then(setPartners)
      .catch((err) => {
        if (!controller.signal.aborted)
          setPartnerError(
            err instanceof Error
              ? err.message
              : "Unable to load delivery partners",
          );
      });
    return () => controller.abort();
  }, [authLoading, isOwner]);

  useEffect(() => {
    if (!socket || authLoading || !isOwner) return;

    let controller: AbortController | undefined;

    const refresh = async () => {
      // Cancel the previous request
      controller?.abort();

      // Create a new controller for the current request
      const currentController = new AbortController();

      controller = currentController;

      try {
        await loadOrders(currentController.signal);
      } catch (err) {
        // Ignore intentionally cancelled requests
        if (currentController.signal.aborted) {
          return;
        }

        if (err instanceof Error && err.name === "AbortError") {
          return;
        }

        // Log genuine API errors only
        console.error("Socket order refresh failed:", err);
      }
    };

    socket.on("order:created", refresh);
    socket.on("order:status_updated", refresh);
    socket.on("delivery:assigned", refresh);
    socket.on("connect", refresh);

    if (socket.connected) {
      void refresh();
    }

    return () => {
      socket.off("order:created", refresh);
      socket.off("order:status_updated", refresh);
      socket.off("delivery:assigned", refresh);
      socket.off("connect", refresh);

      controller?.abort();
    };
  }, [socket, authLoading, isOwner, loadOrders]);

  async function handleAssignment(order: OwnerOrder) {
    const partnerId = selectedPartners[order._id];
    if (!partnerId || updatingId) return;
    setUpdatingId(order._id);
    setError("");
    setSuccess("");
    try {
      await assignDeliveryPartner(order._id, partnerId);
      setSuccess("Delivery partner assigned successfully.");
      await loadOrders();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to assign delivery partner",
      );
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleRefresh() {
    try {
      setRefreshing(true);
      setError("");
      await loadOrders();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to refresh orders");
    } finally {
      setRefreshing(false);
    }
  }

  async function handleStatusUpdate(order: OwnerOrder) {
    const newStatus = nextStatus[order.status];

    if (!newStatus || updatingId) return;

    try {
      setUpdatingId(order._id);
      setError("");
      setSuccess("");

      await updateOwnerOrderStatus(order._id, newStatus);

      await loadOrders();

      setSuccess(
        `Order #${order._id.slice(-6).toUpperCase()} updated to ${newStatus}.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update order");

      // Refresh because another request may have
      // changed or cancelled the order.
      try {
        await loadOrders();
      } catch {
        // Keep the original update error visible.
      }
    } finally {
      setUpdatingId(null);
    }
  }

  const visibleOrders = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return orders.filter((order) => {
      const matchesStatus = filter === "all" || order.status === filter;

      const matchesRestaurant =
        selectedRestaurant === "all" ||
        String(order.restaurantId) === selectedRestaurant;

      const matchesSearch =
        !query ||
        order._id.toLowerCase().includes(query) ||
        order.customerName.toLowerCase().includes(query) ||
        order.phone.includes(query);

      return matchesStatus && matchesRestaurant && matchesSearch;
    });
  }, [orders, filter, selectedRestaurant, searchQuery]);

  if (authLoading || !isOwner) {
    return (
      <main className="min-h-screen bg-gray-50 p-8 text-center text-gray-700">
        Checking access...
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-8">
      <div className="mx-auto max-w-7xl">
        <Link
          href="/owner/dashboard"
          className="font-medium text-orange-600 hover:underline"
        >
          ← Back to Owner Dashboard
        </Link>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">
              Restaurant Orders
            </h1>

            <p className="mt-2 text-gray-600">
              Manage incoming orders and track restaurant performance.
            </p>
          </div>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing || loading}
            className="rounded-lg bg-orange-500 px-5 py-3 font-semibold text-white hover:bg-orange-600 disabled:opacity-50"
          >
            {refreshing ? "Refreshing..." : "Refresh Orders"}
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-6 rounded-lg bg-red-50 p-4 text-red-700"
          >
            {error}
          </div>
        )}

        {success && (
          <div
            role="status"
            className="mt-6 rounded-lg bg-green-50 p-4 text-green-700"
          >
            {success}
          </div>
        )}

        {/* Statistics */}
        <section className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[
            {
              label: "Total Orders",
              value: String(stats.totalOrders),
            },
            {
              label: "Pending Orders",
              value: String(stats.pendingOrders),
            },
            {
              label: "Delivered",
              value: String(stats.deliveredOrders),
            },
            {
              label: "Completed Order Value",
              value: currency.format(stats.revenue),
            },
          ].map((stat) => (
            <div key={stat.label} className="rounded-xl bg-white p-5 shadow-sm">
              <p className="text-sm text-gray-500">{stat.label}</p>

              <p className="mt-3 text-2xl font-bold text-gray-900">
                {stat.value}
              </p>
            </div>
          ))}
        </section>

        {/* Restaurant Filter and Order Search */}
        <section className="mt-8 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-gray-900">Find Orders</h2>
              <p className="mt-1 text-sm text-gray-500">
                Search and filter your restaurant orders.
              </p>
            </div>

            <span className="rounded-full bg-orange-50 px-3 py-1 text-sm font-semibold text-orange-600">
              {visibleOrders.length} Orders
            </span>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {/* Search Orders */}
            <div>
              <label
                htmlFor="owner-order-search"
                className="mb-2 block text-sm font-semibold text-gray-700"
              >
                Search Orders
              </label>

              <input
                id="owner-order-search"
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Order ID, customer name or phone..."
                className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-900 outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
              />
            </div>

            {/* Restaurant Filter */}
            <div>
              <label
                htmlFor="owner-restaurant-filter"
                className="mb-2 block text-sm font-semibold text-gray-700"
              >
                Select Restaurant
              </label>

              <select
                id="owner-restaurant-filter"
                value={selectedRestaurant}
                onChange={(event) => setSelectedRestaurant(event.target.value)}
                className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-900 outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
              >
                <option value="all">All Restaurants</option>

                {restaurants.map((restaurant) => (
                  <option key={restaurant._id} value={restaurant._id}>
                    {restaurant.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setSelectedRestaurant("all");
                setFilter("all");
              }}
              className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 transition hover:bg-gray-50"
            >
              Clear Filters
            </button>

            <p className="text-xs text-gray-500">
              {lastUpdated
                ? `Last updated: ${lastUpdated.toLocaleTimeString("en-IN")}`
                : "Waiting for first update"}
              {" · "}
              {isConnected ? "Live connected" : "Socket disconnected"} ·
              Auto-refresh every 30 seconds
            </p>
          </div>
        </section>

        {/* Status Filter */}
        <section className="mt-8">
          <div className="flex flex-wrap gap-2">
            {(
              [
                "all",
                "pending",
                "confirmed",
                "preparing",
                "ready_for_pickup",
                "out_for_delivery",
                "delivered",
                "cancelled",
              ] as FilterStatus[]
            ).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setFilter(status)}
                className={`rounded-lg px-4 py-2 text-sm font-medium capitalize transition ${
                  filter === status
                    ? "bg-orange-500 text-white"
                    : "border border-gray-200 bg-white text-gray-800 hover:bg-gray-100"
                }`}
              >
                {status.replaceAll("_", " ")}
              </button>
            ))}
          </div>
        </section>

        {/* Order List */}
        <section className="mt-6">
          {loading ? (
            <p className="py-12 text-center text-gray-600">Loading orders...</p>
          ) : visibleOrders.length === 0 ? (
            <div className="rounded-xl bg-white p-10 text-center shadow-sm">
              <h2 className="text-xl font-semibold text-gray-900">
                No orders found
              </h2>

              <p className="mt-2 text-gray-600">
                {filter === "all"
                  ? "New restaurant orders will appear here."
                  : `There are no ${filter} orders.`}
              </p>
            </div>
          ) : (
            <div className="grid gap-5 lg:grid-cols-2">
              {visibleOrders.map((order) => {
                const newStatus = nextStatus[order.status];

                const canUpdate =
                  Boolean(newStatus) &&
                  (order.paymentMethod === "COD" ||
                    order.paymentStatus === "paid");

                return (
                  <article
                    key={order._id}
                    className="rounded-xl bg-white p-5 shadow-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h2 className="text-lg font-bold text-gray-900">
                          Order #{order._id.slice(-6).toUpperCase()}
                        </h2>

                        <p className="mt-1 text-sm text-gray-500">
                          {formatDate(order.createdAt)}
                        </p>
                      </div>

                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${
                          statusColors[order.status]
                        }`}
                      >
                        {order.status.replaceAll("_", " ")}
                      </span>
                    </div>

                    <div className="mt-5 border-t border-gray-100 pt-4">
                      <h3 className="font-semibold text-gray-900">
                        Customer Details
                      </h3>

                      <p className="mt-2 text-sm text-gray-700">
                        <strong>Name:</strong> {order.customerName}
                      </p>

                      <p className="mt-1 text-sm text-gray-700">
                        <strong>Phone:</strong> {order.phone}
                      </p>

                      <p className="mt-1 text-sm text-gray-700">
                        <strong>Address:</strong> {order.address}
                      </p>
                    </div>

                    <div className="mt-5 border-t border-gray-100 pt-4">
                      <h3 className="font-semibold text-gray-900">
                        Ordered Items
                      </h3>

                      <div className="mt-3 space-y-2">
                        {order.items.map((item, index) => (
                          <div
                            key={`${item.menuItemId}-${index}`}
                            className="flex justify-between gap-3 text-sm text-gray-700"
                          >
                            <span>
                              {item.quantity} × {item.name}
                            </span>

                            <span className="font-medium">
                              {currency.format(item.price * item.quantity)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="mt-5 space-y-2 border-t border-gray-100 pt-4 text-sm text-gray-700">
                      <div className="flex justify-between">
                        <span>Subtotal</span>
                        <span>{currency.format(order.subtotal)}</span>
                      </div>

                      <div className="flex justify-between">
                        <span>Delivery Fee</span>
                        <span>{currency.format(order.deliveryFee)}</span>
                      </div>

                      <div className="flex justify-between">
                        <span>Tax</span>
                        <span>{currency.format(order.taxAmount)}</span>
                      </div>

                      <div className="flex justify-between border-t border-gray-100 pt-3 text-base font-bold text-gray-900">
                        <span>Total</span>
                        <span>{currency.format(order.totalAmount)}</span>
                      </div>
                    </div>

                    <div className="mt-5 rounded-lg bg-gray-50 p-3 text-sm text-gray-700">
                      <p>
                        <strong>Payment:</strong>{" "}
                        {order.paymentMethod === "COD"
                          ? "Cash on Delivery"
                          : "Razorpay"}
                      </p>

                      <p className="mt-1 capitalize">
                        <strong>Payment Status:</strong> {order.paymentStatus}
                      </p>
                    </div>

                    <div className="mt-5 rounded-xl border border-gray-200 p-4">
                      <h3 className="font-semibold text-gray-900">
                        Delivery Partner
                      </h3>
                      {order.deliveryPartnerId ? (
                        <p className="mt-2 text-sm text-green-700">
                          Assigned:{" "}
                          {partners.find(
                            (p) => p._id === order.deliveryPartnerId,
                          )?.name ?? order.deliveryPartnerId}
                        </p>
                      ) : order.status === "ready_for_pickup" &&
                        (order.paymentMethod === "COD" ||
                          order.paymentStatus === "paid") ? (
                        <div className="mt-3 space-y-2">
                          {partnerError && (
                            <p className="text-sm text-red-700">
                              {partnerError}
                            </p>
                          )}
                          <select
                            aria-label="Select delivery partner"
                            className="w-full rounded-lg border border-gray-300 bg-white p-3 text-gray-900"
                            value={selectedPartners[order._id] ?? ""}
                            onChange={(e) =>
                              setSelectedPartners((old) => ({
                                ...old,
                                [order._id]: e.target.value,
                              }))
                            }
                          >
                            <option value="" className="bg-white text-gray-900">
                              {partners.length
                                ? "Select delivery partner"
                                : "No partners available"}
                            </option>

                            {partners.map((partner) => (
                              <option
                                key={partner._id}
                                value={partner._id}
                                className="bg-white text-gray-900"
                              >
                                {partner.name}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={
                              !selectedPartners[order._id] ||
                              updatingId !== null
                            }
                            onClick={() => void handleAssignment(order)}
                            className="w-full rounded-lg bg-orange-500 p-3 font-semibold text-white disabled:opacity-50"
                          >
                            {updatingId === order._id
                              ? "Assigning..."
                              : "Assign Delivery Partner"}
                          </button>
                        </div>
                      ) : (
                        <p className="mt-2 text-sm text-gray-500">
                          No delivery partner assigned.
                        </p>
                      )}
                    </div>
                    <div className="mt-5 flex flex-wrap gap-3">
                      {canUpdate && newStatus && (
                        <button
                          type="button"
                          disabled={updatingId !== null}
                          onClick={() => void handleStatusUpdate(order)}
                          className="rounded-lg bg-orange-500 px-5 py-3 font-semibold text-white hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {updatingId === order._id
                            ? "Updating..."
                            : buttonLabels[order.status]}
                        </button>
                      )}

                      {order.status === "delivered" && (
                        <span className="rounded-lg bg-green-50 px-4 py-3 font-medium text-green-700">
                          Order Completed
                        </span>
                      )}

                      {order.status === "cancelled" && (
                        <span className="rounded-lg bg-red-50 px-4 py-3 font-medium text-red-700">
                          Order Cancelled
                        </span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

// useSearchParams must render inside Suspense in Next.js App Router.
export default function OwnerOrdersPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-gray-50 text-gray-700">
          Loading restaurant orders...
        </main>
      }
    >
      <OwnerOrdersContent />
    </Suspense>
  );
}
