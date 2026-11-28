"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

type OrderDetails = {
  _id: string;
  totalAmount: number;
  paymentMethod: "COD" | "RAZORPAY";
  paymentStatus?: "pending" | "paid" | "failed" | "refunded";
  status: "pending" | "confirmed" | "preparing" | "delivered" | "cancelled";
  customerName: string;
  address: string;
  items: { menuItemId: string; name: string; price: number; quantity: number }[];
  createdAt: string;
};
function OrderSuccessContent() {
  const params = useSearchParams();
  const orderId = params.get("orderId") || "";

  const [refreshKey, setRefreshKey] = useState(0);

  return (
    <OrderSuccessDetails
      key={JSON.stringify([orderId, refreshKey])}
      orderId={orderId}
      onRefresh={() => setRefreshKey((v) => v + 1)}
    />
  );
}

function OrderSuccessDetails({
  orderId,
  onRefresh,
}: {
  orderId: string;
  onRefresh: () => void;
}) {
  const isValidOrderId = /^[a-f\d]{24}$/i.test(orderId);

  const [order, setOrder] =
    useState<OrderDetails | null>(null);

  const [loading, setLoading] =
    useState(isValidOrderId);

  const [error, setError] = useState(
    isValidOrderId ? "" : "Missing or invalid order ID."
  );

  useEffect(() => {
    if (!isValidOrderId) return;

    const controller = new AbortController();

    fetch(
      `${API_URL}/api/orders/${encodeURIComponent(orderId)}`,
      {
        credentials: "include",
        cache: "no-store",
        signal: controller.signal,
      }
    )
      .then(async (response) => {
        const result = await response.json();

        if (!response.ok || !result.success || !result.data) {
          throw new Error(
            result.message || "Unable to load order details."
          );
        }

        return result.data as OrderDetails;
      })
      .then((data) => {
        if (!controller.signal.aborted) {
          setOrder(data);
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;

        setError(
          err instanceof Error
            ? err.message
            : "Unable to load order details."
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [orderId, isValidOrderId]);

  const isOnline = order?.paymentMethod === "RAZORPAY";
  const isPaid = isOnline && order?.paymentStatus === "paid";
  const isPending = isOnline && order?.paymentStatus !== "paid";
  const isCancelled = order?.status === "cancelled";
  const isSuccess = !!order && !isCancelled && (!isOnline || isPaid);

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-12 text-gray-900">
      <div className="mx-auto max-w-2xl rounded-2xl bg-white p-6 shadow-sm sm:p-10">
        {loading ? (
          <p className="text-center text-gray-600" role="status">Loading your order...</p>
        ) : error ? (
          <div role="alert" className="space-y-4 text-center">
            <h1 className="text-2xl font-bold text-red-700">Unable to load order</h1>
            <p className="text-gray-700">{error}</p>
            <button type="button" onClick={onRefresh} className="rounded-lg bg-orange-500 px-5 py-2 font-semibold text-white">Try Again</button>
          </div>
        ) : order ? (
          <>
            <div className="text-center">
              <div className="mb-3 text-4xl" aria-hidden="true">{isSuccess ? "✅" : "⏳"}</div>
              <h1 className="text-2xl font-extrabold sm:text-3xl">
                {isCancelled ? "Order Cancelled" : isPending ? "Payment Confirmation Pending" : "Order Placed Successfully!"}
              </h1>
              <p className="mt-3 text-gray-600">
                {isCancelled
                  ? "This order has been cancelled. If you paid online, contact support about reconciliation or a refund."
                  : isPending
                    ? "We have not confirmed your online payment yet. Check again before trying another payment."
                    : isOnline
                      ? "Your payment has been verified and your food order is confirmed."
                      : "Your Cash on Delivery order has been received."}
              </p>
            </div>

            <div className="mt-8 space-y-3 rounded-xl bg-orange-50 p-5 text-sm">
              <div className="flex flex-wrap justify-between gap-2"><span className="text-gray-600">Order ID</span><span className="break-all font-semibold">{order._id}</span></div>
              <div className="flex justify-between gap-2"><span className="text-gray-600">Order status</span><span className="font-semibold capitalize">{order.status}</span></div>
              <div className="flex justify-between gap-2"><span className="text-gray-600">Payment method</span><span className="font-semibold">{isOnline ? "Razorpay" : "Cash on Delivery"}</span></div>
              <div className="flex justify-between gap-2"><span className="text-gray-600">Payment status</span><span className="font-semibold">{isOnline ? order.paymentStatus || "pending" : "Pay on delivery"}</span></div>
              <div className="flex justify-between gap-2"><span className="text-gray-600">Total</span><span className="font-bold">₹{order.totalAmount.toFixed(2)}</span></div>
            </div>

            <section className="mt-6">
              <h2 className="mb-3 text-lg font-bold">Items</h2>
              <ul className="space-y-2">
                {order.items.map((item, index) => (
                  <li key={`${item.menuItemId}-${index}`} className="flex justify-between gap-3 border-b border-gray-100 pb-2 text-sm">
                    <span>{item.name} × {item.quantity}</span>
                    <span>₹{(item.price * item.quantity).toFixed(2)}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="mt-6">
              <h2 className="mb-2 text-lg font-bold">Delivery Address</h2>
              <p className="text-sm text-gray-600">{order.address}</p>
            </section>

            <div className="mt-8 flex flex-wrap justify-center gap-3">
              {isPending && (
                <button type="button" onClick={onRefresh} className="rounded-lg bg-orange-500 px-5 py-3 font-semibold text-white">Check Payment Status</button>
              )}
              <Link href={`/orders/${encodeURIComponent(order._id)}`} className="rounded-lg border border-orange-400 px-5 py-3 font-semibold text-orange-700">View Order</Link>
              <Link href="/restaurants" className="rounded-lg bg-gray-900 px-5 py-3 font-semibold text-white">Browse Restaurants</Link>
            </div>
          </>
        ) : null}
      </div>
    </main>
  );
}

export default function OrderSuccessPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-gray-50 p-12 text-center">Loading order...</main>}>
      <OrderSuccessContent />
    </Suspense>
  );
}
