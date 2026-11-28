"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  Bike,
  PackageCheck,
  CheckCircle2,
  Clock3,
  RefreshCw,
  MapPin,
  Phone,
  User,
  ShoppingBag,
  Wallet,
} from "lucide-react";

import { useAuth } from "@/context/AuthContext";
import { useSocket } from "@/context/SocketContext";

import {
  getDeliveryOrders,
  updateDeliveryOrderStatus,
  type DeliveryOrder,
  type DeliveryOrderStatus,
} from "@/services/deliveryPartnerService";

// Filter types
type FilterStatus =
  | "all"
  | "preparing"
  | "ready_for_pickup"
  | "out_for_delivery"
  | "delivered";

// Status labels
const statusLabels: Record<
  DeliveryOrderStatus,
  string
> = {
  pending: "Pending",
  confirmed: "Confirmed",
  preparing: "Preparing",
  ready_for_pickup: "Ready for Pickup",
  out_for_delivery: "Out for Delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

// Status colors
const statusColors: Record<
  DeliveryOrderStatus,
  string
> = {
  pending: "bg-yellow-100 text-yellow-800",
  confirmed: "bg-blue-100 text-blue-800",
  preparing: "bg-orange-100 text-orange-800",
  ready_for_pickup: "bg-purple-100 text-purple-800",
  out_for_delivery: "bg-cyan-100 text-cyan-800",
  delivered: "bg-green-100 text-green-800",
  cancelled: "bg-red-100 text-red-800",
};

// Filter options
const filters: {
  value: FilterStatus;
  label: string;
}[] = [
  {
    value: "all",
    label: "All Orders",
  },
  {
    value: "preparing",
    label: "Preparing",
  },
  {
    value: "ready_for_pickup",
    label: "Ready for Pickup",
  },
  {
    value: "out_for_delivery",
    label: "Out for Delivery",
  },
  {
    value: "delivered",
    label: "Delivered",
  },
];

// Format currency
function formatMoney(amount: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
  }).format(amount);
}

// Format date
function formatDate(date: string) {
  return new Date(date).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export default function DeliveryDashboardHome() {
  const { user, authLoading } = useAuth();
  
  return <DeliveryDashboardHomeContent key={JSON.stringify([user?._id, user?.role, authLoading])} />;
}

function DeliveryDashboardHomeContent() {
  // Authentication
  const { user, authLoading } = useAuth();

  const userId = user?._id;

  // Socket.IO
  const { socket, isConnected } = useSocket();

  // Order states
  const [orders, setOrders] =
    useState<DeliveryOrder[]>([]);

  const [loading, setLoading] = useState(authLoading || user?.role === "delivery_partner");

  const [refreshing, setRefreshing] =
    useState(false);

  const [error, setError] = useState("");

  const [success, setSuccess] = useState("");

  const [filter, setFilter] =
    useState<FilterStatus>("all");

  const [updatingId, setUpdatingId] =
    useState<string | null>(null);

  // COD payment collection confirmation
  const [paymentCollected, setPaymentCollected] =
    useState<Record<string, boolean>>({});

  // Last updated time
  const [lastUpdated, setLastUpdated] =
    useState<Date | null>(null);

  // Active API request
  const requestRef =
    useRef<AbortController | null>(null);

  // Active account
  const activeUserRef =
    useRef<string | undefined>(undefined);

  // Prevent duplicate status updates
  const mutationRef = useRef(false);

  // Fetch assigned orders
  const loadOrders = useCallback(
    async (showLoading = false) => {
      if (
        !userId ||
        activeUserRef.current !== userId
      ) {
        return;
      }

      // Cancel previous request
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

        const data = await getDeliveryOrders(
          controller.signal
        );

        // Ignore cancelled or outdated requests
        if (
          controller.signal.aborted ||
          requestRef.current !== controller ||
          activeUserRef.current !== userId
        ) {
          return;
        }

        setOrders(data);
        setLastUpdated(new Date());
      } catch (err) {
        // Ignore intentional request cancellation
        if (
          controller.signal.aborted ||
          activeUserRef.current !== userId
        ) {
          return;
        }

        if (
          err instanceof Error &&
          err.name === "AbortError"
        ) {
          return;
        }

        setError(
          err instanceof Error
            ? err.message
            : "Unable to load delivery orders"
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
    if (authLoading || !userId || user?.role !== "delivery_partner") return;
    activeUserRef.current = userId;
    const controller = new AbortController();
    requestRef.current = controller;
    const current = () => !controller.signal.aborted && requestRef.current === controller;
    getDeliveryOrders(controller.signal).then(data => {
      if (!current()) return;
      setOrders(data); setLastUpdated(new Date());
    }).catch(err => {
      if (current()) setError(err instanceof Error ? err.message : "Unable to load data");
    }).finally(() => {
      if (current()) { setLoading(false); requestRef.current = null; }
    });
    return () => {
      activeUserRef.current = undefined;
      requestRef.current?.abort();
      requestRef.current = null;
    };
  }, [authLoading, userId, user?.role]);

  // Socket.IO real-time updates
  useEffect(() => {
    if (
      !socket ||
      authLoading ||
      !userId ||
      user?.role !== "delivery_partner"
    ) {
      return;
    }

    const refreshOrders = () => {
      void loadOrders();
    };

    socket.on(
      "delivery:assigned",
      refreshOrders
    );

    socket.on(
      "order:status_updated",
      refreshOrders
    );

    socket.on(
      "connect",
      refreshOrders
    );

    if (socket.connected) {
      refreshOrders();
    }

    return () => {
      socket.off(
        "delivery:assigned",
        refreshOrders
      );

      socket.off(
        "order:status_updated",
        refreshOrders
      );

      socket.off(
        "connect",
        refreshOrders
      );
    };
  }, [
    socket,
    authLoading,
    userId,
    user?.role,
    loadOrders,
  ]);

  // Fallback polling
  useEffect(() => {
    if (
      authLoading ||
      !userId ||
      user?.role !== "delivery_partner" ||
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
    user?.role,
    isConnected,
    loadOrders,
  ]);

  // Manual refresh
  async function handleRefresh() {
    await loadOrders();
  }

  // Update delivery order status
  async function handleStatusUpdate(
    order: DeliveryOrder,
    status: "out_for_delivery" | "delivered"
  ) {
    if (
      !userId ||
      mutationRef.current ||
      activeUserRef.current !== userId
    ) {
      return;
    }

    const currentUserId = userId;

    // Check whether COD payment is required
    const requiresPayment =
      status === "delivered" &&
      order.paymentMethod === "COD" &&
      order.paymentStatus !== "paid";

    // Prevent delivery without payment confirmation
    if (
      requiresPayment &&
      !paymentCollected[order._id]
    ) {
      setError(
        "Please confirm that the full payment has been collected."
      );
      return;
    }

    // Failed or refunded COD payments require resolution
    if (
      requiresPayment &&
      order.paymentStatus !== "pending"
    ) {
      setError(
        "This payment must be resolved before completing delivery."
      );
      return;
    }

    try {
      mutationRef.current = true;

      setUpdatingId(order._id);
      setError("");
      setSuccess("");

      // Send payment collection confirmation
      const updatedOrder =
        await updateDeliveryOrderStatus(
          order._id,
          status,
          requiresPayment &&
            paymentCollected[order._id] === true
        );

      if (
        activeUserRef.current !== currentUserId
      ) {
        return;
      }

      // Update local order data immediately
      setOrders((previous) =>
        previous.map((item) =>
          item._id === updatedOrder._id
            ? updatedOrder
            : item
        )
      );

      // Clear payment confirmation after completion
      if (status === "delivered") {
        setPaymentCollected((previous) => {
          const updated = { ...previous };

          delete updated[order._id];

          return updated;
        });
      }

      setSuccess(
        status === "out_for_delivery"
          ? "Order picked up successfully."
          : "Order delivered successfully."
      );

      // Retrieve latest server data
      await loadOrders();
    } catch (err) {
      if (
        activeUserRef.current !== currentUserId
      ) {
        return;
      }

      setError(
        err instanceof Error
          ? err.message
          : "Unable to update delivery status"
      );
    } finally {
      if (
        activeUserRef.current === currentUserId
      ) {
        mutationRef.current = false;
        setUpdatingId(null);
      }
    }
  }

  // Dashboard statistics
  const totalOrders = orders.length;

  const readyOrders = orders.filter(
    (order) =>
      order.status === "ready_for_pickup"
  ).length;

  const activeOrders = orders.filter(
    (order) =>
      order.status === "out_for_delivery"
  ).length;

  const deliveredOrders = orders.filter(
    (order) => order.status === "delivered"
  ).length;

  // Filter orders
  const filteredOrders =
    filter === "all"
      ? orders
      : orders.filter(
          (order) => order.status === filter
        );

  // Loading state
  if (authLoading || loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-orange-200 border-t-orange-500" />

          <p className="font-medium text-gray-600">
            Loading delivery dashboard...
          </p>
        </div>
      </main>
    );
  }

  // Unauthorized user
  if (
    !user ||
    user.role !== "delivery_partner"
  ) {
    return (
      <main className="min-h-screen bg-gray-50 p-10 text-center">
        <h1 className="text-xl font-bold text-red-600">
          Access Denied
        </h1>

        <p className="mt-2 text-gray-600">
          This dashboard is only available to
          delivery partners.
        </p>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-8 sm:px-6">

      <div className="mx-auto max-w-7xl">

        {/* Dashboard header */}
        <div className="flex flex-wrap items-center justify-between gap-4">

          <div>
            <div className="flex items-center gap-3">

              <div className="rounded-xl bg-orange-100 p-3 text-orange-600">
                <Bike size={28} />
              </div>

              <div>
                <h1 className="text-2xl font-bold text-gray-900 sm:text-3xl">
                  Delivery Dashboard
                </h1>

                <p className="mt-1 text-sm text-gray-500">
                  Welcome, {user.name}
                </p>
              </div>

            </div>

            <p className="mt-3 text-sm text-gray-600">
              Manage assigned orders and complete
              deliveries.
            </p>
          </div>

          {/* Connection and refresh */}
          <div className="flex flex-wrap items-center gap-3">

            <span
              className={`flex items-center gap-2 rounded-full px-3 py-2 text-xs font-semibold ${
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
                : "Automatic Refresh"}
            </span>

            <button
              type="button"
              onClick={() => void handleRefresh()}
              disabled={refreshing}
              className="flex items-center gap-2 rounded-lg bg-orange-500 px-4 py-3 font-semibold text-white transition hover:bg-orange-600 disabled:opacity-50"
            >
              <RefreshCw
                size={17}
                className={
                  refreshing ? "animate-spin" : ""
                }
              />

              {refreshing
                ? "Refreshing..."
                : "Refresh"}
            </button>

          </div>

        </div>

        {/* Last updated */}
        {lastUpdated && (
          <p className="mt-4 text-xs text-gray-500">
            Last updated:{" "}
            {lastUpdated.toLocaleTimeString("en-IN")}
          </p>
        )}

        {/* Success message */}
        {success && (
          <div
            role="status"
            className="mt-6 flex items-center gap-3 rounded-xl border border-green-200 bg-green-50 p-4 text-green-700"
          >
            <CheckCircle2 size={20} />

            <p className="font-medium">
              {success}
            </p>
          </div>
        )}

        {/* Error message */}
        {error && (
          <div
            role="alert"
            className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-red-700"
          >
            {error}
          </div>
        )}

        {/* Dashboard statistics */}
        <section className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">

          {/* Total orders */}
          <div className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">

            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg bg-blue-100 text-blue-600">
              <ShoppingBag size={22} />
            </div>

            <p className="text-sm text-gray-500">
              Assigned Orders
            </p>

            <h2 className="mt-2 text-3xl font-bold text-gray-900">
              {totalOrders}
            </h2>

          </div>

          {/* Ready orders */}
          <div className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">

            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg bg-purple-100 text-purple-600">
              <PackageCheck size={22} />
            </div>

            <p className="text-sm text-gray-500">
              Ready for Pickup
            </p>

            <h2 className="mt-2 text-3xl font-bold text-gray-900">
              {readyOrders}
            </h2>

          </div>

          {/* Active deliveries */}
          <div className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">

            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg bg-orange-100 text-orange-600">
              <Bike size={22} />
            </div>

            <p className="text-sm text-gray-500">
              Out for Delivery
            </p>

            <h2 className="mt-2 text-3xl font-bold text-gray-900">
              {activeOrders}
            </h2>

          </div>

          {/* Delivered orders */}
          <div className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">

            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg bg-green-100 text-green-600">
              <CheckCircle2 size={22} />
            </div>

            <p className="text-sm text-gray-500">
              Delivered
            </p>

            <h2 className="mt-2 text-3xl font-bold text-gray-900">
              {deliveredOrders}
            </h2>

          </div>

        </section>

        {/* Order filters */}
        <section className="mt-8">

          <div className="flex flex-wrap gap-2">

            {filters.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() =>
                  setFilter(item.value)
                }
                className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
                  filter === item.value
                    ? "bg-orange-500 text-white"
                    : "border border-gray-200 bg-white text-gray-700 hover:bg-gray-100"
                }`}
              >
                {item.label}
              </button>
            ))}

          </div>

          <p className="mt-4 text-sm text-gray-500">
            Showing {filteredOrders.length} of{" "}
            {orders.length} orders
          </p>

        </section>

        {/* Order list */}
        <section className="mt-6">

          {filteredOrders.length === 0 ? (
            <div className="rounded-xl bg-white p-12 text-center shadow-sm">

              <Bike
                size={48}
                className="mx-auto mb-4 text-orange-300"
              />

              <h2 className="text-xl font-bold text-gray-900">
                No orders found
              </h2>

              <p className="mt-2 text-gray-500">
                Your assigned delivery orders
                will appear here.
              </p>

            </div>
          ) : (
            <div className="grid gap-6 lg:grid-cols-2">

              {filteredOrders.map((order) => {
                const requiresPayment =
                  order.paymentMethod === "COD" &&
                  order.paymentStatus !== "paid";

                const canConfirmPayment =
                  order.paymentStatus === "pending";

                const isUpdating =
                  updatingId === order._id;

                return (
                  <article
                    key={order._id}
                    className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm sm:p-6"
                  >

                    {/* Order header */}
                    <div className="flex flex-wrap items-start justify-between gap-3">

                      <div>
                        <h2 className="text-lg font-bold text-gray-900">
                          Order #
                          {order._id
                            .slice(-8)
                            .toUpperCase()}
                        </h2>

                        <p className="mt-1 text-xs text-gray-500">
                          {formatDate(order.createdAt)}
                        </p>
                      </div>

                      <span
                        className={`rounded-full px-3 py-2 text-xs font-semibold ${
                          statusColors[order.status] ||
                          "bg-gray-100 text-gray-700"
                        }`}
                      >
                        {statusLabels[order.status] ||
                          order.status}
                      </span>

                    </div>

                    {/* Customer details */}
                    <div className="mt-5 border-t border-gray-100 pt-4">

                      <h3 className="mb-4 font-bold text-gray-900">
                        Customer Details
                      </h3>

                      <div className="space-y-3 text-sm text-gray-700">

                        <div className="flex items-center gap-3">
                          <User
                            size={17}
                            className="shrink-0 text-orange-500"
                          />

                          <span>
                            {order.customerName}
                          </span>
                        </div>

                        <div className="flex items-center gap-3">
                          <Phone
                            size={17}
                            className="shrink-0 text-orange-500"
                          />

                          <a
                            href={`tel:${order.phone}`}
                            className="hover:text-orange-600"
                          >
                            {order.phone}
                          </a>
                        </div>

                        <div className="flex items-start gap-3">
                          <MapPin
                            size={18}
                            className="mt-0.5 shrink-0 text-orange-500"
                          />

                          <span className="whitespace-pre-wrap">
                            {order.address}
                          </span>
                        </div>

                      </div>

                    </div>

                    {/* Ordered items */}
                    <div className="mt-5 border-t border-gray-100 pt-4">

                      <h3 className="mb-3 font-bold text-gray-900">
                        Ordered Items
                      </h3>

                      <div className="space-y-3">

                        {order.items.map(
                          (item, index) => (
                            <div
                              key={`${item.menuItemId}-${index}`}
                              className="flex justify-between gap-3 text-sm text-gray-700"
                            >
                              <span>
                                {item.quantity} ×{" "}
                                {item.name}
                              </span>

                              <span className="font-medium">
                                {formatMoney(
                                  item.price *
                                    item.quantity
                                )}
                              </span>
                            </div>
                          )
                        )}

                      </div>

                    </div>

                    {/* Pricing details */}
                    <div className="mt-5 space-y-3 border-t border-gray-100 pt-4 text-sm text-gray-700">

                      <div className="flex justify-between">
                        <span>Subtotal</span>

                        <span>
                          {formatMoney(order.subtotal)}
                        </span>
                      </div>

                      <div className="flex justify-between">
                        <span>Delivery Fee</span>

                        <span>
                          {formatMoney(order.deliveryFee)}
                        </span>
                      </div>

                      <div className="flex justify-between">
                        <span>Taxes</span>

                        <span>
                          {formatMoney(order.taxAmount)}
                        </span>
                      </div>

                      <div className="flex justify-between border-t border-gray-100 pt-3 text-lg font-bold text-gray-900">
                        <span>Total Amount</span>

                        <span className="text-orange-600">
                          {formatMoney(order.totalAmount)}
                        </span>
                      </div>

                    </div>

                    {/* Payment information */}
                    <div className="mt-5 rounded-xl bg-gray-50 p-4">

                      <div className="mb-3 flex items-center gap-2">

                        <Wallet
                          size={18}
                          className="text-orange-500"
                        />

                        <h3 className="font-bold text-gray-900">
                          Payment Details
                        </h3>

                      </div>

                      <div className="flex justify-between gap-3 text-sm">

                        <span className="text-gray-500">
                          Payment Method
                        </span>

                        <span className="font-semibold text-gray-900">
                          {order.paymentMethod === "COD"
                            ? "Cash on Delivery"
                            : "Razorpay"}
                        </span>

                      </div>

                      <div className="mt-3 flex items-center justify-between gap-3 text-sm">

                        <span className="text-gray-500">
                          Payment Status
                        </span>

                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${
                            order.paymentStatus === "paid"
                              ? "bg-green-100 text-green-700"
                              : order.paymentStatus === "failed"
                                ? "bg-red-100 text-red-700"
                                : order.paymentStatus === "refunded"
                                  ? "bg-blue-100 text-blue-700"
                                  : "bg-yellow-100 text-yellow-700"
                          }`}
                        >
                          {order.paymentStatus}
                        </span>

                      </div>

                    </div>

                    {/* COD amount to collect */}
                    {requiresPayment &&
                      order.status !== "delivered" &&
                      order.status !== "cancelled" && (
                        <div className="mt-4 rounded-xl border border-orange-200 bg-orange-50 p-4">

                          <p className="text-sm font-semibold text-gray-700">
                            Amount to Collect
                          </p>

                          <p className="mt-1 text-2xl font-bold text-orange-600">
                            {formatMoney(
                              order.totalAmount
                            )}
                          </p>

                          {/* COD confirmation checkbox */}
                          {order.status ===
                            "out_for_delivery" &&
                            canConfirmPayment && (
                              <label className="mt-4 flex cursor-pointer items-start gap-3">

                                <input
                                  type="checkbox"
                                  checked={
                                    paymentCollected[
                                      order._id
                                    ] ?? false
                                  }
                                  disabled={
                                    updatingId !== null
                                  }
                                  onChange={(event) =>
                                    setPaymentCollected(
                                      (previous) => ({
                                        ...previous,
                                        [order._id]:
                                          event.target
                                            .checked,
                                      })
                                    )
                                  }
                                  className="mt-1 h-4 w-4 shrink-0 accent-orange-500"
                                />

                                <span className="text-sm font-medium leading-relaxed text-gray-700">
                                  I have collected the full
                                  payment from the customer.
                                </span>

                              </label>
                            )}

                          {!canConfirmPayment && (
                            <p className="mt-3 text-sm font-medium text-red-600">
                              Payment must be resolved
                              before completing delivery.
                            </p>
                          )}

                        </div>
                      )}

                    {/* Delivery timestamps */}
                    {(order.assignedAt ||
                      order.pickedUpAt ||
                      order.deliveredAt) && (
                        <div className="mt-5 space-y-2 border-t border-gray-100 pt-4 text-xs text-gray-500">

                          {order.assignedAt && (
                            <p>
                              Assigned:{" "}
                              {formatDate(
                                order.assignedAt
                              )}
                            </p>
                          )}

                          {order.pickedUpAt && (
                            <p>
                              Picked up:{" "}
                              {formatDate(
                                order.pickedUpAt
                              )}
                            </p>
                          )}

                          {order.deliveredAt && (
                            <p>
                              Delivered:{" "}
                              {formatDate(
                                order.deliveredAt
                              )}
                            </p>
                          )}

                        </div>
                      )}

                    {/* Delivery actions */}
                    <div className="mt-6">

                      {/* Waiting for preparation */}
                      {(order.status === "pending" ||
                        order.status === "confirmed" ||
                        order.status === "preparing") && (
                          <div className="flex items-center gap-2 rounded-lg bg-yellow-50 p-4 text-sm font-medium text-yellow-700">

                            <Clock3
                              size={19}
                              className="shrink-0"
                            />

                            Waiting for the restaurant
                            to prepare the order.

                          </div>
                        )}

                      {/* Pickup order */}
                      {order.status ===
                        "ready_for_pickup" && (
                          <button
                            type="button"
                            disabled={
                              updatingId !== null
                            }
                            onClick={() =>
                              void handleStatusUpdate(
                                order,
                                "out_for_delivery"
                              )
                            }
                            className="flex w-full items-center justify-center gap-2 rounded-lg bg-orange-500 px-5 py-3 font-semibold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <PackageCheck size={20} />

                            {isUpdating
                              ? "Updating..."
                              : "Pick Up Order"}
                          </button>
                        )}

                      {/* Complete delivery */}
                      {order.status ===
                        "out_for_delivery" && (
                          <button
                            type="button"
                            disabled={
                              updatingId !== null ||
                              (
                                requiresPayment &&
                                (
                                  !canConfirmPayment ||
                                  !paymentCollected[
                                    order._id
                                  ]
                                )
                              )
                            }
                            onClick={() =>
                              void handleStatusUpdate(
                                order,
                                "delivered"
                              )
                            }
                            className="flex w-full items-center justify-center gap-2 rounded-lg bg-green-600 px-5 py-3 font-semibold text-white transition hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <CheckCircle2 size={20} />

                            {isUpdating
                              ? "Completing Delivery..."
                              : "Complete Delivery"}
                          </button>
                        )}

                      {/* Delivered */}
                      {order.status === "delivered" && (
                        <div className="flex items-center gap-3 rounded-xl border border-green-200 bg-green-50 p-4 text-green-700">

                          <CheckCircle2
                            size={24}
                            className="shrink-0"
                          />

                          <div>
                            <p className="font-bold">
                              Delivery Completed
                            </p>

                            <p className="mt-1 text-xs">
                              {order.paymentStatus ===
                              "paid"
                                ? "Order delivered and payment received."
                                : "Order delivered. Payment status requires verification."}
                            </p>
                          </div>

                        </div>
                      )}

                      {/* Cancelled */}
                      {order.status === "cancelled" && (
                        <div className="rounded-lg bg-red-50 p-4 font-medium text-red-700">
                          This order has been cancelled.
                        </div>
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
