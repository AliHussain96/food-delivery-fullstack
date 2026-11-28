
import {
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  render,
  screen,
} from "@testing-library/react";

import type {
  ComponentProps,
} from "react";

import OrderCard from "@/components/OrderCard";

import type {
  Order,
  OrderStatus,
} from "@/types/order";

vi.mock("next/link", () => ({
  default: ({
    children,
    ...props
  }: ComponentProps<"a">) => (
    <a {...props}>{children}</a>
  ),
}));

const order = {
  _id: "507f1f77bcf86cd799439011",
  userId: "507f1f77bcf86cd799439012",
  restaurantId: "507f1f77bcf86cd799439013",

  customerName: "Test Customer",
  phone: "9876543210",
  address: "123 Test Street",

  items: [
    {
      menuItemId: "507f1f77bcf86cd799439014",
      name: "Paneer Tikka",
      price: 200,
      quantity: 2,
    },
    {
      menuItemId: "507f1f77bcf86cd799439015",
      name: "Dal Makhani",
      price: 150,
      quantity: 1,
    },
  ],

  subtotal: 550,
  deliveryFee: 0,
  taxAmount: 0,
  totalAmount: 550,

  paymentMethod: "COD",
  paymentStatus: "pending",
  status: "pending",

  statusHistory: [],

  createdAt: "2026-11-28T12:00:00.000Z",
  updatedAt: "2026-11-28T12:00:00.000Z",
} as Order;

function createOrder(
  overrides: Partial<Order> = {},
): Order {
  return {
    ...order,
    ...overrides,
  };
}

const currency = new Intl.NumberFormat(
  "en-IN",
  {
    style: "currency",
    currency: "INR",
  },
);

const statuses: Array<
  [OrderStatus, string, number]
> = [
  ["pending", "Pending", 0],
  ["confirmed", "Confirmed", 20],
  ["preparing", "Preparing", 40],
  ["ready_for_pickup", "Ready for Pickup", 60],
  ["out_for_delivery", "Out for Delivery", 80],
  ["delivered", "Delivered", 100],
  ["cancelled", "Cancelled", 0],
];

// ======================================
// ORDER DETAILS
// ======================================

describe("OrderCard details", () => {
  it("should render an order article", () => {
    render(<OrderCard order={order} />);

    expect(
      screen.getByRole("article"),
    ).toBeInTheDocument();
  });

  it("should display the shortened uppercase order ID", () => {
    render(<OrderCard order={order} />);

    expect(
      screen.getByRole("heading", {
        name: "Order #99439011",
      }),
    ).toBeInTheDocument();
  });

  it("should display the formatted order date", () => {
    render(<OrderCard order={order} />);

    const expectedDate = new Date(
      order.createdAt,
    ).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });

    expect(
      screen.getByText(expectedDate),
    ).toBeInTheDocument();
  });

  it("should display all ordered items", () => {
    render(<OrderCard order={order} />);

    expect(
      screen.getByText("Paneer Tikka × 2"),
    ).toBeInTheDocument();

    expect(
      screen.getByText("Dal Makhani × 1"),
    ).toBeInTheDocument();
  });

  it("should calculate individual item totals", () => {
    render(<OrderCard order={order} />);

    expect(
      screen.getByText(currency.format(400)),
    ).toBeInTheDocument();

    expect(
      screen.getByText(currency.format(150)),
    ).toBeInTheDocument();
  });

  it("should display the total order amount", () => {
    render(<OrderCard order={order} />);

    expect(
      screen.getByText("Total Amount"),
    ).toBeInTheDocument();

    expect(
      screen.getByText(currency.format(550)),
    ).toBeInTheDocument();
  });

  it("should display the supplied total including charges", () => {
    render(
      <OrderCard
        order={createOrder({
          totalAmount: 600,
          deliveryFee: 25,
          taxAmount: 25,
        })}
      />,
    );

    expect(
      screen.getByText(currency.format(600)),
    ).toBeInTheDocument();
  });

  it("should format decimal currency values", () => {
    render(
      <OrderCard
        order={createOrder({
          totalAmount: 599.75,
        })}
      />,
    );

    expect(
      screen.getByText(currency.format(599.75)),
    ).toBeInTheDocument();
  });
});

// ======================================
// ORDER STATUS
// ======================================

describe("OrderCard status labels", () => {
  it.each(statuses)(
    "should display the correct label for %s",
    (status, label) => {
      render(
        <OrderCard
          order={createOrder({ status })}
        />,
      );

      expect(
        screen.getByText(label, {
          exact: true,
        }),
      ).toBeInTheDocument();
    },
  );
});

// ======================================
// ORDER PROGRESS
// ======================================

describe("OrderCard delivery progress", () => {
  it.each(
    statuses.filter(
      ([status]) => status !== "cancelled",
    ),
  )(
    "should display correct progress for %s",
    (status, _label, progress) => {
      render(
        <OrderCard
          order={createOrder({ status })}
        />,
      );

      expect(
        screen.getByText(`${progress}%`),
      ).toBeInTheDocument();

      expect(
        screen.getByRole("progressbar", {
          name: "Order progress",
        }),
      ).toHaveAttribute(
        "aria-valuenow",
        String(progress),
      );
    },
  );

  it("should provide accessible progress boundaries", () => {
    render(<OrderCard order={order} />);

    const progress = screen.getByRole(
      "progressbar",
    );

    expect(progress).toHaveAttribute(
      "aria-valuemin",
      "0",
    );

    expect(progress).toHaveAttribute(
      "aria-valuemax",
      "100",
    );
  });

  it("should update progress when order status changes", () => {
    const { rerender } = render(
      <OrderCard order={order} />,
    );

    rerender(
      <OrderCard
        order={createOrder({
          status: "out_for_delivery",
        })}
      />,
    );

    expect(
      screen.getByRole("progressbar"),
    ).toHaveAttribute(
      "aria-valuenow",
      "80",
    );
  });

  it("should hide progress for cancelled orders", () => {
    render(
      <OrderCard
        order={createOrder({
          status: "cancelled",
        })}
      />,
    );

    expect(
      screen.queryByRole("progressbar"),
    ).not.toBeInTheDocument();
  });
});

// ======================================
// COMPLETED AND CANCELLED ORDERS
// ======================================

describe("OrderCard completion states", () => {
  it("should display the cancelled order message", () => {
    render(
      <OrderCard
        order={createOrder({
          status: "cancelled",
        })}
      />,
    );

    expect(
      screen.getByText(
        "This order has been cancelled.",
      ),
    ).toBeInTheDocument();
  });

  it("should display the successful delivery message", () => {
    render(
      <OrderCard
        order={createOrder({
          status: "delivered",
        })}
      />,
    );

    expect(
      screen.getByText(
        "Order successfully delivered.",
      ),
    ).toBeInTheDocument();
  });

  it("should hide completion messages for active orders", () => {
    render(<OrderCard order={order} />);

    expect(
      screen.queryByText(
        "Order successfully delivered.",
      ),
    ).not.toBeInTheDocument();

    expect(
      screen.queryByText(
        "This order has been cancelled.",
      ),
    ).not.toBeInTheDocument();
  });
});

// ======================================
// ORDER NAVIGATION
// ======================================

describe("OrderCard navigation", () => {
  it.each([
    "pending",
    "confirmed",
    "preparing",
    "ready_for_pickup",
    "out_for_delivery",
  ] as OrderStatus[])(
    "should provide order tracking for %s",
    (status) => {
      render(
        <OrderCard
          order={createOrder({ status })}
        />,
      );

      expect(
        screen.getByRole("link", {
          name: /Track Order/i,
        }),
      ).toHaveAttribute(
        "href",
        `/orders/${order._id}`,
      );
    },
  );

  it.each([
    "delivered",
    "cancelled",
  ] as OrderStatus[])(
    "should provide view details for %s",
    (status) => {
      render(
        <OrderCard
          order={createOrder({ status })}
        />,
      );

      expect(
        screen.getByRole("link", {
          name: /View Details/i,
        }),
      ).toHaveAttribute(
        "href",
        `/orders/${order._id}`,
      );

      expect(
        screen.queryByRole("link", {
          name: /Track Order/i,
        }),
      ).not.toBeInTheDocument();
    },
  );
});

// ======================================
// FALLBACK BEHAVIOR
// ======================================

describe("OrderCard fallback behavior", () => {
  it("should support an empty items array", () => {
    render(
      <OrderCard
        order={createOrder({
          items: [],
          totalAmount: 0,
        })}
      />,
    );

    expect(
      screen.getByText("Total Amount"),
    ).toBeInTheDocument();

    expect(
      screen.getByText(currency.format(0)),
    ).toBeInTheDocument();
  });

  it("should display unknown status using fallback behavior", () => {
    render(
      <OrderCard
        order={createOrder({
          status: "unknown_status" as OrderStatus,
        })}
      />,
    );

    expect(
      screen.getByText("unknown_status"),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("progressbar"),
    ).toHaveAttribute(
      "aria-valuenow",
      "0",
    );
  });
});
