
import {
  describe,
  expect,
  it,
} from "vitest";

import {
  render,
  screen,
} from "@testing-library/react";

import OrderTracking from
  "@/components/orders/OrderTracking";

import type {
  TrackingStatus,
} from "@/components/orders/OrderTracking";

const statuses = [
  ["pending", "Order Placed", "0%"],
  ["confirmed", "Order Confirmed", "20%"],
  ["preparing", "Preparing Food", "40%"],
  ["ready_for_pickup", "Ready for Pickup", "60%"],
  ["out_for_delivery", "Out for Delivery", "80%"],
  ["delivered", "Delivered", "100%"],
] as const;

const timestamp = "2026-11-28T12:00:00.000Z";

describe("OrderTracking rendering", () => {
  it("displays the tracking heading", () => {
    render(<OrderTracking status="pending" />);

    expect(screen.getByRole("heading", {
      name: "Track Your Order",
    })).toBeInTheDocument();
  });

  it("displays all six tracking stages", () => {
    render(<OrderTracking status="pending" />);

    for (const [, title] of statuses) {
      expect(screen.getByRole("heading", {
        name: title,
      })).toBeInTheDocument();
    }
  });

  it("displays tracking descriptions", () => {
    render(<OrderTracking status="pending" />);

    expect(screen.getByText(
      "Your order has been received.",
    )).toBeInTheDocument();

    expect(screen.getByText(
      "Your delivery partner is on the way.",
    )).toBeInTheDocument();
  });
});

// ======================================
// STATUS PROGRESSION
// ======================================

describe("OrderTracking status progression", () => {
  it.each(statuses)(
    "displays the correct progress for %s",
    (status, title, progress) => {
      render(<OrderTracking status={status} />);

      expect(screen.getByText(progress))
        .toBeInTheDocument();

      const heading = screen.getByRole("heading", {
        name: title,
      });

      expect(heading.parentElement)
        .toHaveTextContent("Current Status");
    },
  );

  it.each(statuses)(
    "displays only one current status for %s",
    (status) => {
      render(<OrderTracking status={status} />);

      expect(screen.getAllByText("Current Status"))
        .toHaveLength(1);
    },
  );

  it("updates progress when status changes", () => {
    const { rerender } = render(
      <OrderTracking status="pending" />,
    );

    expect(screen.getByText("0%"))
      .toBeInTheDocument();

    rerender(
      <OrderTracking status="out_for_delivery" />,
    );

    expect(screen.getByText("80%"))
      .toBeInTheDocument();

    expect(screen.queryByText("0%"))
      .not.toBeInTheDocument();
  });

  it("highlights reached stages", () => {
    render(<OrderTracking status="preparing" />);

    expect(screen.getByRole("heading", {
      name: "Order Placed",
    })).toHaveClass("text-gray-900");

    expect(screen.getByRole("heading", {
      name: "Preparing Food",
    })).toHaveClass("text-gray-900");
  });

  it("displays future stages as inactive", () => {
    render(<OrderTracking status="pending" />);

    expect(screen.getByRole("heading", {
      name: "Delivered",
    })).toHaveClass("text-gray-400");
  });
});

// ======================================
// CONNECTION STATUS
// ======================================

describe("OrderTracking connection status", () => {
  it("displays Offline by default", () => {
    render(<OrderTracking status="pending" />);

    expect(screen.getByText("Offline"))
      .toBeInTheDocument();
  });

  it("displays Live Tracking when connected", () => {
    render(
      <OrderTracking
        status="confirmed"
        isConnected={true}
      />,
    );

    expect(screen.getByText("Live Tracking"))
      .toBeInTheDocument();
  });

  it("updates connection status when props change", () => {
    const { rerender } = render(
      <OrderTracking
        status="confirmed"
        isConnected={false}
      />,
    );

    rerender(
      <OrderTracking
        status="confirmed"
        isConnected={true}
      />,
    );

    expect(screen.getByText("Live Tracking"))
      .toBeInTheDocument();

    expect(screen.queryByText("Offline"))
      .not.toBeInTheDocument();
  });
});

// ======================================
// STATUS HISTORY
// ======================================

describe("OrderTracking status history", () => {
  it("displays timestamps for reached stages", () => {
    render(
      <OrderTracking
        status="confirmed"
        statusHistory={[
          {
            status: "pending",
            updatedAt: timestamp,
          },
        ]}
      />,
    );

    expect(screen.getByText(
      new Date(timestamp).toLocaleString("en-IN"),
    )).toBeInTheDocument();
  });

  it("does not display timestamps for future stages", () => {
    render(
      <OrderTracking
        status="pending"
        statusHistory={[
          {
            status: "delivered",
            updatedAt: timestamp,
          },
        ]}
      />,
    );

    expect(screen.queryByText(
      new Date(timestamp).toLocaleString("en-IN"),
    )).not.toBeInTheDocument();
  });

  it("supports multiple status history entries", () => {
    const confirmedAt =
      "2026-11-28T12:05:00.000Z";

    render(
      <OrderTracking
        status="preparing"
        statusHistory={[
          {
            status: "pending",
            updatedAt: timestamp,
          },
          {
            status: "confirmed",
            updatedAt: confirmedAt,
          },
        ]}
      />,
    );

    expect(screen.getByText(
      new Date(timestamp).toLocaleString("en-IN"),
    )).toBeInTheDocument();

    expect(screen.getByText(
      new Date(confirmedAt).toLocaleString("en-IN"),
    )).toBeInTheDocument();
  });

  it("supports an empty status history", () => {
    render(
      <OrderTracking
        status="confirmed"
        statusHistory={[]}
      />,
    );

    expect(screen.getByText("20%"))
      .toBeInTheDocument();
  });
});

// ======================================
// COMPLETED AND CANCELLED ORDERS
// ======================================

describe("OrderTracking terminal statuses", () => {
  it("displays successful delivery", () => {
    render(<OrderTracking status="delivered" />);

    expect(screen.getByText(
      "Successfully Delivered!",
    )).toBeInTheDocument();

    expect(screen.getByText(
      "Thank you for ordering with FoodNest.",
    )).toBeInTheDocument();
  });

  it("does not display success before delivery", () => {
    render(
      <OrderTracking status="out_for_delivery" />,
    );

    expect(screen.queryByText(
      "Successfully Delivered!",
    )).not.toBeInTheDocument();
  });

  it("displays order cancellation", () => {
    render(<OrderTracking status="cancelled" />);

    expect(screen.getByRole("heading", {
      name: "Order Cancelled",
    })).toBeInTheDocument();

    expect(screen.getByText(
      "This order has been cancelled.",
    )).toBeInTheDocument();
  });

  it("hides tracking progress for cancelled orders", () => {
    render(<OrderTracking status="cancelled" />);

    expect(screen.queryByText("Order Progress"))
      .not.toBeInTheDocument();

    expect(screen.queryByText("Current Status"))
      .not.toBeInTheDocument();
  });

  it("updates the UI when an order is cancelled", () => {
    const { rerender } = render(
      <OrderTracking status="confirmed" />,
    );

    rerender(
      <OrderTracking status="cancelled" />,
    );

    expect(screen.getByText("Order Cancelled"))
      .toBeInTheDocument();

    expect(screen.queryByText("Track Your Order"))
      .not.toBeInTheDocument();
  });

  it("handles an unknown runtime status", () => {
    render(
      <OrderTracking
        status={"unknown" as TrackingStatus}
      />,
    );

    expect(screen.getByText("0%"))
      .toBeInTheDocument();

    expect(screen.queryByText("Current Status"))
      .not.toBeInTheDocument();
  });
});
