
import {
  describe,
  expect,
  it,
} from "vitest";

import {
  render,
  screen,
} from "@testing-library/react";

import OrderStatusTracker from
  "@/components/OrderStatusTracker";

import type {
  OrderStatus,
} from "@/types/order";

const statuses = [
  ["pending", "Pending", 0],
  ["confirmed", "Confirmed", 1],
  ["preparing", "Preparing", 2],
  ["delivered", "Delivered", 3],
] as const;

describe("OrderStatusTracker rendering", () => {
  it("displays the tracking heading", () => {
    render(
      <OrderStatusTracker status="pending" />,
    );

    expect(screen.getByRole("heading", {
      name: "Order Tracking",
    })).toBeInTheDocument();
  });

  it("displays all four tracking stages", () => {
    render(
      <OrderStatusTracker status="pending" />,
    );

    expect(screen.getAllByRole("listitem"))
      .toHaveLength(4);
  });

  it("displays the status descriptions", () => {
    render(
      <OrderStatusTracker status="pending" />,
    );

    for (const description of [
      "Order placed",
      "Order accepted",
      "Food being prepared",
      "Order completed",
    ]) {
      expect(screen.getByText(description))
        .toBeInTheDocument();
    }
  });
});

// ======================================
// STATUS PROGRESSION
// ======================================

describe("OrderStatusTracker progression", () => {
  it.each(statuses)(
    "identifies the current step for %s",
    (status, label, index) => {
      render(
        <OrderStatusTracker status={status} />,
      );

      const items =
        screen.getAllByRole("listitem");

      expect(items[index])
        .toHaveAttribute("aria-current", "step");

      expect(items[index])
        .toHaveTextContent(label);

      expect(items[index])
        .toHaveTextContent("Current");
    },
  );

  it.each(statuses)(
    "displays one current indicator for %s",
    (status) => {
      render(
        <OrderStatusTracker status={status} />,
      );

      expect(screen.getAllByText("Current"))
        .toHaveLength(1);
    },
  );

  it("does not display completed checkmarks for pending orders", () => {
    render(
      <OrderStatusTracker status="pending" />,
    );

    expect(screen.queryByText("✓"))
      .not.toBeInTheDocument();
  });

  it("displays one completed step for confirmed orders", () => {
    render(
      <OrderStatusTracker status="confirmed" />,
    );

    expect(screen.getAllByText("✓"))
      .toHaveLength(1);
  });

  it("displays two completed steps for preparing orders", () => {
    render(
      <OrderStatusTracker status="preparing" />,
    );

    expect(screen.getAllByText("✓"))
      .toHaveLength(2);
  });

  it("displays three completed steps for delivered orders", () => {
    render(
      <OrderStatusTracker status="delivered" />,
    );

    expect(screen.getAllByText("✓"))
      .toHaveLength(3);
  });

  it("updates the current step when props change", () => {
    const { rerender } = render(
      <OrderStatusTracker status="pending" />,
    );

    rerender(
      <OrderStatusTracker status="preparing" />,
    );

    const items =
      screen.getAllByRole("listitem");

    expect(items[0])
      .not.toHaveAttribute("aria-current");

    expect(items[2])
      .toHaveAttribute("aria-current", "step");
  });

  it("styles reached stages correctly", () => {
    render(
      <OrderStatusTracker status="preparing" />,
    );

    expect(screen.getByRole("heading", {
      name: "Pending",
    })).toHaveClass("text-gray-900");
  });

  it("styles future stages as inactive", () => {
    render(
      <OrderStatusTracker status="pending" />,
    );

    expect(screen.getByRole("heading", {
      name: "Delivered",
    })).toHaveClass("text-gray-400");
  });
});

// ======================================
// CANCELLED ORDERS
// ======================================

describe("OrderStatusTracker cancellation", () => {
  it("displays the cancelled order message", () => {
    render(
      <OrderStatusTracker status="cancelled" />,
    );

    expect(screen.getByRole("status"))
      .toHaveTextContent("Order Cancelled");

    expect(screen.getByText(
      "This order has been cancelled.",
    )).toBeInTheDocument();
  });

  it("hides tracking stages for cancelled orders", () => {
    render(
      <OrderStatusTracker status="cancelled" />,
    );

    expect(screen.queryByRole("list"))
      .not.toBeInTheDocument();

    expect(screen.queryByText("Current"))
      .not.toBeInTheDocument();
  });

  it("updates the UI after cancellation", () => {
    const { rerender } = render(
      <OrderStatusTracker status="confirmed" />,
    );

    rerender(
      <OrderStatusTracker status="cancelled" />,
    );

    expect(screen.getByRole("status"))
      .toHaveTextContent("Order Cancelled");

    expect(screen.queryByRole("list"))
      .not.toBeInTheDocument();
  });
});

// ======================================
// UNSUPPORTED STATUSES
// ======================================

describe("OrderStatusTracker unsupported statuses", () => {
  it.each([
    "ready_for_pickup",
    "out_for_delivery",
  ])(
    "renders without crashing for %s",
    (status) => {
      render(
        <OrderStatusTracker
          status={status as OrderStatus}
        />,
      );

      expect(screen.getAllByRole("listitem"))
        .toHaveLength(4);

      // Documents the current limitation:
      // these statuses have no matching step.
      expect(screen.queryByText("Current"))
        .not.toBeInTheDocument();
    },
  );
});
