import type { Order, OrderStatus } from "@/types/order";
import Link from "next/link";

interface OrderCardProps {
  order: Order;
}

const statusColors: Record<OrderStatus, string> = {
  pending: "bg-yellow-100 text-yellow-800",
  confirmed: "bg-blue-100 text-blue-800",
  preparing: "bg-orange-100 text-orange-800",
  ready_for_pickup: "bg-purple-100 text-purple-800",
  out_for_delivery: "bg-cyan-100 text-cyan-800",
  delivered: "bg-green-100 text-green-800",
  cancelled: "bg-red-100 text-red-800",
};

const statusLabels: Record<OrderStatus, string> = {
  pending: "Pending",
  confirmed: "Confirmed",
  preparing: "Preparing",
  ready_for_pickup: "Ready for Pickup",
  out_for_delivery: "Out for Delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

const statusProgress: Record<OrderStatus, number> = {
  pending: 0,
  confirmed: 20,
  preparing: 40,
  ready_for_pickup: 60,
  out_for_delivery: 80,
  delivered: 100,
  cancelled: 0,
};

const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
});

export default function OrderCard({
  order,
}: OrderCardProps) {
  const formattedDate = new Date(
    order.createdAt
  ).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const progress = statusProgress[order.status] ?? 0;

  const isCompleted =
    order.status === "delivered" ||
    order.status === "cancelled";

  return (
    <article className="rounded-xl bg-white p-6 shadow-md">

      {/* Order header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-gray-900">
            Order #{order._id.slice(-8).toUpperCase()}
          </h2>

          <p className="mt-1 text-sm text-gray-500">
            {formattedDate}
          </p>
        </div>

        <span
          className={`rounded-full px-4 py-2 text-sm font-semibold ${
            statusColors[order.status] ||
            "bg-gray-100 text-gray-700"
          }`}
        >
          {statusLabels[order.status] || order.status}
        </span>
      </div>

      {/* Ordered items */}
      <div className="mt-5 space-y-3 border-t border-gray-100 pt-4">
        {order.items.map((item, index) => (
          <div
            key={`${item.menuItemId}-${index}`}
            className="flex justify-between gap-4 text-gray-700"
          >
            <span>
              {item.name} × {item.quantity}
            </span>

            <span>
              {currency.format(
                item.price * item.quantity
              )}
            </span>
          </div>
        ))}
      </div>

      {/* Total amount */}
      <div className="mt-5 flex justify-between border-t border-gray-100 pt-4">
        <span className="font-semibold text-gray-900">
          Total Amount
        </span>

        <span className="text-xl font-bold text-orange-600">
          {currency.format(order.totalAmount)}
        </span>
      </div>

      {/* Order progress */}
      {order.status !== "cancelled" && (
        <div className="mt-5">
          <div className="mb-2 flex items-center justify-between text-xs font-semibold">
            <span className="text-gray-500">
              Order Progress
            </span>

            <span
              className={
                order.status === "delivered"
                  ? "text-green-600"
                  : "text-orange-600"
              }
            >
              {progress}%
            </span>
          </div>

          <div
            role="progressbar"
            aria-label="Order progress"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-2 overflow-hidden rounded-full bg-gray-100"
          >
            <div
              className={`h-full rounded-full transition-all duration-700 ${
                order.status === "delivered"
                  ? "bg-green-500"
                  : "bg-orange-500"
              }`}
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}

      {/* Cancelled message */}
      {order.status === "cancelled" && (
        <div className="mt-5 rounded-lg bg-red-50 p-3 text-sm font-medium text-red-600">
          This order has been cancelled.
        </div>
      )}

      {/* Delivery completed message */}
      {order.status === "delivered" && (
        <div className="mt-5 rounded-lg bg-green-50 p-3 text-sm font-medium text-green-700">
          Order successfully delivered.
        </div>
      )}

      {/* Order details */}
      <div className="mt-6">
        <Link
          href={`/orders/${order._id}`}
          className="inline-block rounded-lg bg-orange-500 px-5 py-3 font-semibold text-white transition hover:bg-orange-600"
        >
          {isCompleted
            ? "View Details →"
            : "Track Order →"}
        </Link>
      </div>
    </article>
  );
}
