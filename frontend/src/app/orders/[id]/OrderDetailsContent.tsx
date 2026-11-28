"use client";

import {
  useCallback,
  useEffect,
  useState,
  useRef,
} from "react";

import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { RefreshCw } from "lucide-react";

import { getOrderById } from "@/services/orderService";

import { useAuth } from "@/context/AuthContext";
import { useSocket } from "@/context/SocketContext";

import OrderTracking from "@/components/orders/OrderTracking";
import CancelOrderButton from "@/components/orders/CancelOrderButton";

import type { Order } from "@/types/order";

const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
});

interface OrderSocketEvent {
  orderId: string;
  status?: string;
}

export default function OrderDetailsContent() {
  const params = useParams<{ id: string }>();
  const { user, authLoading } = useAuth();

  return (
    <OrderDetailsView
      key={JSON.stringify([
        params.id,
        user?._id,
        authLoading,
      ])}
    />
  );
}

function OrderDetailsView() {
  const params = useParams<{ id: string }>();
  const router = useRouter();

  const orderId = params.id;

  // Authentication
  const { user, authLoading } = useAuth();

  const userId = user?._id;

  // Socket.IO
  const { socket, isConnected } = useSocket();

  // Order states
  const [order, setOrder] =
    useState<Order | null>(null);

  const [loading, setLoading] = useState(true);

  const [refreshing, setRefreshing] =
    useState(false);

  const [error, setError] = useState("");

  const [lastUpdated, setLastUpdated] =
    useState<Date | null>(null);

  // Store active API request
  const requestRef =
    useRef<AbortController | null>(null);

  // Fetch latest order details
  const loadOrder = useCallback(
    async (showLoading = false) => {
      if (!orderId || !userId) return;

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

        const data = await getOrderById(
          orderId,
          controller.signal
        );

        // Ignore cancelled or outdated requests
        if (
          controller.signal.aborted ||
          requestRef.current !== controller
        ) {
          return;
        }

        setOrder(data);
        setLastUpdated(new Date());
      } catch (err) {
        // Ignore intentional cancellation
        if (controller.signal.aborted) {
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
            : "Failed to load order details"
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
    [orderId, userId]
  );

  // Initial authentication and order loading
  useEffect(() => {
  if (authLoading) return;

  if (!userId) {
    router.replace("/login");
    return;
  }

  if (!orderId) return;

  const controller = new AbortController();

  requestRef.current = controller;

  getOrderById(orderId, controller.signal)
    .then((data) => {
      if (
        controller.signal.aborted ||
        requestRef.current !== controller
      ) {
        return;
      }

      setOrder(data);
      setLastUpdated(new Date());
    })
    .catch((err: unknown) => {
      if (controller.signal.aborted) return;

      setError(
        err instanceof Error
          ? err.message
          : "Failed to load order details"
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
}, [authLoading, userId, orderId, router]);

  // Socket.IO real-time updates
  useEffect(() => {
    if (
      !socket ||
      authLoading ||
      !userId ||
      !orderId
    ) {
      return;
    }

    // Refresh only the currently viewed order
    const handleOrderUpdate = (
      data: OrderSocketEvent
    ) => {
      if (data?.orderId !== orderId) {
        return;
      }

      void loadOrder();
    };

    // Refresh after reconnection
    const handleReconnect = () => {
      void loadOrder();
    };

    socket.on(
      "order:created",
      handleOrderUpdate
    );

    socket.on(
      "order:status_updated",
      handleOrderUpdate
    );

    socket.on(
      "delivery:assigned",
      handleOrderUpdate
    );

    socket.on(
      "connect",
      handleReconnect
    );

    // if (socket.connected) {
    //   handleReconnect();
    // }

    return () => {
      socket.off(
        "order:created",
        handleOrderUpdate
      );

      socket.off(
        "order:status_updated",
        handleOrderUpdate
      );

      socket.off(
        "delivery:assigned",
        handleOrderUpdate
      );

      socket.off(
        "connect",
        handleReconnect
      );
    };
  }, [
    socket,
    authLoading,
    userId,
    orderId,
    loadOrder,
  ]);

  // Fallback polling when disconnected
  useEffect(() => {
    if (
      authLoading ||
      !userId ||
      isConnected
    ) {
      return;
    }

    // Stop polling completed orders
    if (
      order?.status === "delivered" ||
      order?.status === "cancelled"
    ) {
      return;
    }

    const interval = window.setInterval(() => {
      if (
        document.visibilityState === "visible" &&
        !requestRef.current
      ) {
        void loadOrder();
      }
    }, 30000);

    return () => {
      window.clearInterval(interval);
    };
  }, [
    authLoading,
    userId,
    isConnected,
    order?.status,
    loadOrder,
  ]);

  // Manual refresh
  async function handleRefresh() {
    await loadOrder();
  }

  // Called after successful cancellation
  async function handleOrderCancelled() {
    await loadOrder();
  }

  // Authentication and loading state
  if (authLoading || loading || !userId) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-orange-200 border-t-orange-500" />

          <p className="font-medium text-gray-600">
            Loading order details...
          </p>
        </div>
      </main>
    );
  }

  // Order not found
  if (!order || order._id !== orderId) {
    return (
      <main className="min-h-screen bg-gray-50 p-10 text-center">
        <p role="alert" className="text-red-600">
          {error || "Order not found"}
        </p>

        <button
          type="button"
          onClick={() => void handleRefresh()}
          disabled={refreshing}
          className="mt-5 rounded-lg bg-orange-500 px-5 py-2 font-semibold text-white disabled:opacity-50"
        >
          {refreshing ? "Refreshing..." : "Try Again"}
        </button>

        <div>
          <Link
            href="/orders"
            className="mt-5 inline-block text-orange-600"
          >
            Back to My Orders
          </Link>
        </div>
      </main>
    );
  }

  const formattedDate = new Date(
    order.createdAt
  ).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });

  // Match existing backend cancellation rules
  const canCancel =
    order.paymentMethod === "COD" &&
    (
      order.status === "pending" ||
      order.status === "confirmed"
    );

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-5xl">

        {/* Back navigation */}
        <Link
          href="/orders"
          className="text-sm font-semibold text-orange-600 hover:underline"
        >
          ← Back to My Orders
        </Link>

        {/* Order header */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">
              Order #{order._id.slice(-8).toUpperCase()}
            </h1>

            <p className="mt-2 text-gray-500">
              Placed on {formattedDate}
            </p>

            {lastUpdated && (
              <p className="mt-2 text-xs text-gray-500">
                Last updated:{" "}
                {lastUpdated.toLocaleTimeString("en-IN")}
              </p>
            )}
          </div>

          {/* Live connection and refresh */}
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
                : "Live Updates Disconnected"}
            </span>

            <button
              type="button"
              onClick={() => void handleRefresh()}
              disabled={refreshing}
              className="flex items-center gap-2 rounded-lg bg-orange-500 px-5 py-3 font-semibold text-white hover:bg-orange-600 disabled:opacity-50"
            >
              <RefreshCw
                size={16}
                className={
                  refreshing ? "animate-spin" : ""
                }
              />

              {refreshing
                ? "Refreshing..."
                : "Refresh Status"}
            </button>
          </div>
        </div>

        {/* Error message */}
        {error && (
          <p
            role="alert"
            className="mt-5 rounded-lg bg-red-50 p-4 text-red-700"
          >
            {error}
          </p>
        )}

        {/* Main content */}
        <div className="mt-8 grid gap-6 lg:grid-cols-3">

          {/* Left content */}
          <div className="space-y-6 lg:col-span-2">

            {/* Real-time order tracking */}
            <OrderTracking
              status={order.status}
              statusHistory={order.statusHistory ?? []}
              isConnected={isConnected}
            />

            {/* Delivery partner assignment */}
            {order.deliveryPartnerId &&
              order.status !== "cancelled" && (
                <section className="rounded-xl border border-orange-100 bg-orange-50 p-5">
                  <h2 className="font-bold text-gray-900">
                    🛵 Delivery Partner Assigned
                  </h2>

                  <p className="mt-2 text-sm text-gray-600">
                    {order.status === "delivered"
                      ? "Your delivery has been completed."
                      : order.status === "out_for_delivery"
                        ? "Your delivery partner is on the way."
                        : "A delivery partner has been assigned to your order."}
                  </p>

                  {order.assignedAt && (
                    <p className="mt-2 text-xs text-gray-500">
                      Assigned at:{" "}
                      {new Date(
                        order.assignedAt
                      ).toLocaleString("en-IN")}
                    </p>
                  )}
                </section>
              )}

            {/* Order cancellation */}
            {canCancel && (
              <section className="rounded-xl border border-red-100 bg-white p-6 shadow-sm">
                <h2 className="mb-2 text-xl font-bold text-gray-900">
                  Cancel Order
                </h2>

                <p className="mb-4 text-sm text-gray-600">
                  You can cancel this order before the
                  restaurant starts preparing your food.
                </p>

                <CancelOrderButton
                  orderId={order._id}
                  status={order.status}
                  onCancelled={handleOrderCancelled}
                />
              </section>
            )}

            {/* Ordered items */}
            <section className="rounded-xl bg-white p-6 shadow-sm">
              <h2 className="mb-5 text-xl font-bold text-gray-900">
                Ordered Items
              </h2>

              <div className="space-y-4">
                {order.items.map((item, index) => (
                  <div
                    key={`${item.menuItemId}-${index}`}
                    className="flex justify-between gap-4 border-b border-gray-100 pb-4"
                  >
                    <div>
                      <p className="font-semibold text-gray-900">
                        {item.name}
                      </p>

                      <p className="text-sm text-gray-500">
                        {currency.format(item.price)}
                        {" × "}
                        {item.quantity}
                      </p>
                    </div>

                    <p className="font-semibold text-gray-900">
                      {currency.format(
                        item.price * item.quantity
                      )}
                    </p>
                  </div>
                ))}
              </div>

              {/* Pricing breakdown */}
              <div className="mt-5 space-y-3 text-sm text-gray-600">

                {typeof order.subtotal === "number" && (
                  <div className="flex justify-between">
                    <span>Subtotal</span>

                    <span>
                      {currency.format(order.subtotal)}
                    </span>
                  </div>
                )}

                {typeof order.deliveryFee === "number" && (
                  <div className="flex justify-between">
                    <span>Delivery Fee</span>

                    <span>
                      {currency.format(order.deliveryFee)}
                    </span>
                  </div>
                )}

                {typeof order.taxAmount === "number" && (
                  <div className="flex justify-between">
                    <span>Taxes</span>

                    <span>
                      {currency.format(order.taxAmount)}
                    </span>
                  </div>
                )}

                <div className="flex justify-between border-t border-gray-100 pt-4 text-lg font-bold text-gray-900">
                  <span>Total Amount</span>

                  <span className="text-orange-600">
                    {currency.format(order.totalAmount)}
                  </span>
                </div>
              </div>
            </section>
          </div>

          {/* Right sidebar */}
          <aside className="space-y-6">

            {/* Delivery details */}
            <section className="rounded-xl bg-white p-6 shadow-sm">
              <h2 className="mb-4 text-xl font-bold text-gray-900">
                Delivery Details
              </h2>

              <p className="font-semibold text-gray-900">
                {order.customerName}
              </p>

              <p className="mt-2 text-gray-600">
                {order.phone}
              </p>

              <p className="mt-3 whitespace-pre-wrap text-gray-600">
                {order.address}
              </p>
            </section>

            {/* Payment details */}
            <section className="rounded-xl bg-white p-6 shadow-sm">
              <h2 className="mb-4 text-xl font-bold text-gray-900">
                Payment Details
              </h2>

              <p className="text-gray-600">
                Method:{" "}
                <span className="font-semibold">
                  {order.paymentMethod === "COD"
                    ? "Cash on Delivery"
                    : order.paymentMethod === "RAZORPAY"
                      ? "Razorpay"
                      : order.paymentMethod}
                </span>
              </p>

              <div className="mt-4">
                <p className="mb-2 text-sm text-gray-500">
                  Payment Status
                </p>

                <span
                  className={`inline-block rounded-full px-3 py-1 text-xs font-semibold capitalize ${
                    order.paymentStatus === "paid"
                      ? "bg-green-100 text-green-700"
                      : order.paymentStatus === "failed"
                        ? "bg-red-100 text-red-700"
                        : order.paymentStatus === "refunded"
                          ? "bg-blue-100 text-blue-700"
                          : "bg-yellow-100 text-yellow-700"
                  }`}
                >
                  {order.paymentStatus ?? "Unknown"}
                </span>
              </div>

              <div className="mt-5 border-t border-gray-100 pt-4">
                <p className="text-sm text-gray-500">
                  Order Amount
                </p>

                <p className="mt-1 text-xl font-bold text-orange-600">
                  {currency.format(order.totalAmount)}
                </p>
              </div>
            </section>

            {/* Delivery timestamps */}
            {(order.pickedUpAt || order.deliveredAt) && (
              <section className="rounded-xl bg-white p-6 shadow-sm">
                <h2 className="mb-4 text-lg font-bold text-gray-900">
                  Delivery Timeline
                </h2>

                {order.pickedUpAt && (
                  <div className="mb-4">
                    <p className="text-sm font-semibold text-gray-700">
                      Picked Up
                    </p>

                    <p className="mt-1 text-sm text-gray-500">
                      {new Date(
                        order.pickedUpAt
                      ).toLocaleString("en-IN")}
                    </p>
                  </div>
                )}

                {order.deliveredAt && (
                  <div>
                    <p className="text-sm font-semibold text-green-700">
                      Delivered
                    </p>

                    <p className="mt-1 text-sm text-gray-500">
                      {new Date(
                        order.deliveredAt
                      ).toLocaleString("en-IN")}
                    </p>
                  </div>
                )}
              </section>
            )}
          </aside>
        </div>
      </div>
    </main>
  );
}
