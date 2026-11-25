"use client";

import {
  ShoppingBag,
  ClipboardCheck,
  CookingPot,
  PackageCheck,
  Bike,
  CheckCircle2,
  XCircle,
  Check,
} from "lucide-react";

export type TrackingStatus =
  | "pending"
  | "confirmed"
  | "preparing"
  | "ready_for_pickup"
  | "out_for_delivery"
  | "delivered"
  | "cancelled";

interface StatusHistory {
  status: TrackingStatus;
  updatedAt: string;
  updatedBy?: string;
}

interface OrderTrackingProps {
  status: TrackingStatus;
  statusHistory?: StatusHistory[];
  isConnected?: boolean;
}

const trackingSteps = [
  {
    status: "pending",
    title: "Order Placed",
    description: "Your order has been received.",
    icon: ShoppingBag,
  },
  {
    status: "confirmed",
    title: "Order Confirmed",
    description: "Your order has been confirmed.",
    icon: ClipboardCheck,
  },
  {
    status: "preparing",
    title: "Preparing Food",
    description: "Your food is being prepared.",
    icon: CookingPot,
  },
  {
    status: "ready_for_pickup",
    title: "Ready for Pickup",
    description: "Your food is ready for collection.",
    icon: PackageCheck,
  },
  {
    status: "out_for_delivery",
    title: "Out for Delivery",
    description: "Your delivery partner is on the way.",
    icon: Bike,
  },
  {
    status: "delivered",
    title: "Delivered",
    description: "Your order has been delivered.",
    icon: CheckCircle2,
  },
] as const;

export default function OrderTracking({
  status,
  statusHistory = [],
  isConnected = false,
}: OrderTrackingProps) {
  const currentIndex = trackingSteps.findIndex(
    (step) => step.status === status
  );

  if (status === "cancelled") {
    return (
      <div className="mt-5 flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-4">
        <XCircle className="h-8 w-8 shrink-0 text-red-600" />

        <div>
          <h3 className="font-semibold text-red-700">
            Order Cancelled
          </h3>

          <p className="text-sm text-red-600">
            This order has been cancelled.
          </p>
        </div>
      </div>
    );
  }

  const progress =
    currentIndex >= 0
      ? (currentIndex / (trackingSteps.length - 1)) * 100
      : 0;

  return (
    <section className="mt-5 rounded-2xl border border-orange-100 bg-white p-5 shadow-sm">
      {/* Header */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-lg font-bold text-gray-900">
          Track Your Order
        </h3>

        <div
          className={`flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${
            isConnected
              ? "bg-green-50 text-green-700"
              : "bg-gray-100 text-gray-600"
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              isConnected
                ? "animate-pulse bg-green-500"
                : "bg-gray-400"
            }`}
          />

          {isConnected ? "Live Tracking" : "Offline"}
        </div>
      </div>

      {/* Progress bar */}
      <div className="mb-6">
        <div className="mb-2 flex justify-between text-xs font-medium text-gray-500">
          <span>Order Progress</span>

          <span>{Math.round(progress)}%</span>
        </div>

        <div className="h-2 overflow-hidden rounded-full bg-gray-100">
          <div
            className="h-full rounded-full bg-orange-500 transition-all duration-700"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {/* Tracking timeline */}
      <div>
        {trackingSteps.map((step, index) => {
          const Icon = step.icon;

          const completed = index < currentIndex;
          const current = index === currentIndex;
          const reached = index <= currentIndex;

          const history = statusHistory.find(
            (item) => item.status === step.status
          );

          return (
            <div
              key={step.status}
              className="relative flex gap-4"
            >
              {/* Timeline icon and connector */}
              <div className="flex flex-col items-center">
                <div
                  className={`relative z-10 flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-all duration-300 ${
                    reached
                      ? "bg-orange-500 text-white"
                      : "bg-gray-100 text-gray-400"
                  } ${
                    current
                      ? "ring-4 ring-orange-100"
                      : ""
                  }`}
                >
                  {completed ? (
                    <Check className="h-5 w-5" />
                  ) : (
                    <Icon className="h-5 w-5" />
                  )}
                </div>

                {index !== trackingSteps.length - 1 && (
                  <div
                    className={`min-h-10 w-0.5 flex-1 ${
                      completed
                        ? "bg-orange-500"
                        : "bg-gray-200"
                    }`}
                  />
                )}
              </div>

              {/* Status information */}
              <div className="flex-1 pb-6 pt-1">
                <h4
                  className={`font-semibold ${
                    reached
                      ? "text-gray-900"
                      : "text-gray-400"
                  }`}
                >
                  {step.title}
                </h4>

                <p className="mt-1 text-sm text-gray-500">
                  {step.description}
                </p>

                {reached && history?.updatedAt && (
                  <p className="mt-1 text-xs text-gray-500">
                    {new Date(
                      history.updatedAt
                    ).toLocaleString("en-IN")}
                  </p>
                )}

                {current && (
                  <span className="mt-2 inline-block rounded-full bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-600">
                    Current Status
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Delivery success */}
      {status === "delivered" && (
        <div className="rounded-xl bg-green-50 p-4 text-center">
          <CheckCircle2 className="mx-auto mb-2 h-8 w-8 text-green-600" />

          <h4 className="font-bold text-green-700">
            Successfully Delivered!
          </h4>

          <p className="mt-1 text-sm text-green-600">
            Thank you for ordering with FoodNest.
          </p>
        </div>
      )}
    </section>
  );
}