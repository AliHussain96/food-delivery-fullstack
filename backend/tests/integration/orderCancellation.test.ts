import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import request from "supertest";
import mongoose from "mongoose";

import app from "../../src/app";

import User from "../../src/models/User";
import Order from "../../src/models/Orders";

import type {
  IOrder,
} from "../../src/models/Orders";

import {
  connectTestDB,
  clearTestDB,
  disconnectTestDB,
} from "../setup/database";

import {
  createAuthenticatedUser,
  TEST_ORIGIN,
} from "../setup/authHelpers";

import {
  createCheckoutFixture,
  createTestOrder,
} from "../setup/orderHelpers";

import {
  publishOrderStatus,
} from "../../src/services/orderEventService";

vi.mock("../../src/services/orderEventService", () => ({
  publishOrderCreated: vi.fn().mockResolvedValue(undefined),
  publishOrderStatus: vi.fn().mockResolvedValue(undefined),
  publishDeliveryAssignment: vi.fn().mockResolvedValue(undefined),
}));

const BASE_URL = "/api/orders";

let customerId: string;
let cookie: string;

let fixture: Awaited<
  ReturnType<typeof createCheckoutFixture>
>;

beforeAll(async () => {
  await connectTestDB();
  await User.init();
  await Order.init();
});

beforeEach(async () => {
  const customer =
    await createAuthenticatedUser("customer");

  customerId = customer.userId;
  cookie = customer.cookie;

  fixture = await createCheckoutFixture();
});

afterEach(async () => {
  vi.clearAllMocks();
  await clearTestDB();
});

afterAll(async () => {
  await disconnectTestDB();
});

function makeOrder(
  overrides: Partial<IOrder> = {},
  userId = customerId,
) {
  return createTestOrder(
    userId,
    fixture.restaurantId,
    fixture.firstItemId,
    overrides,
  );
}

function cancelOrder(id: string) {
  return request(app)
    .patch(`${BASE_URL}/${id}/cancel`)
    .set("Cookie", cookie)
    .set("Origin", TEST_ORIGIN);
}

// ======================================
// SUCCESSFUL CANCELLATION
// ======================================

describe("Order cancellation", () => {
  it.each([
    "pending",
    "confirmed",
  ] as const)(
    "should cancel a %s COD order",
    async (status) => {
      const order = await makeOrder({
        status,
      });

      const response = await cancelOrder(
        String(order._id),
      );

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);

      expect(response.body.data.status)
        .toBe("cancelled");

      const updated = await Order.findById(
        order._id,
      );

      expect(updated?.status).toBe("cancelled");
    },
  );

  it("should append cancellation to status history", async () => {
    const order = await makeOrder();

    const response = await cancelOrder(
      String(order._id),
    );

    expect(response.status).toBe(200);

    const history =
      response.body.data.statusHistory;

    expect(history).toHaveLength(2);

    expect(history[0].status).toBe("pending");

    expect(history[1]).toMatchObject({
      status: "cancelled",
      updatedBy: customerId,
    });

    expect(history[1].updatedAt).toBeDefined();
  });

  it("should publish order cancellation event", async () => {
    const order = await makeOrder();

    const response = await cancelOrder(
      String(order._id),
    );

    expect(response.status).toBe(200);

    expect(publishOrderStatus)
      .toHaveBeenCalledTimes(1);

    expect(publishOrderStatus)
      .toHaveBeenCalledWith(
        expect.objectContaining({
          status: "cancelled",
        }),
      );
  });

  it("should preserve pricing and payment details", async () => {
    const order = await makeOrder();

    const response = await cancelOrder(
      String(order._id),
    );

    expect(response.status).toBe(200);

    expect(response.body.data).toMatchObject({
      subtotal: 200,
      deliveryFee: 25,
      taxAmount: 0,
      totalAmount: 225,
      paymentMethod: "COD",
      paymentStatus: "pending",
    });
  });
});

// ======================================
// INVALID CANCELLATION
// ======================================

describe("Cancellation restrictions", () => {
  it.each([
    "preparing",
    "ready_for_pickup",
    "out_for_delivery",
    "delivered",
    "cancelled",
  ] as const)(
    "should reject cancellation of %s orders",
    async (status) => {
      const order = await makeOrder({
        status,
      });

      const response = await cancelOrder(
        String(order._id),
      );

      expect(response.status).toBe(409);

      const updated = await Order.findById(
        order._id,
      );

      expect(updated?.status).toBe(status);

      expect(publishOrderStatus)
        .not.toHaveBeenCalled();
    },
  );

  it.each([
    "paid",
    "failed",
    "refunded",
  ] as const)(
    "should reject COD orders with payment status %s",
    async (paymentStatus) => {
      const order = await makeOrder({
        paymentStatus,
      });

      const response = await cancelOrder(
        String(order._id),
      );

      expect(response.status).toBe(409);

      const updated = await Order.findById(
        order._id,
      );

      expect(updated?.status).toBe("pending");
      expect(updated?.paymentStatus)
        .toBe(paymentStatus);
    },
  );

  it.each([
    "pending",
    "paid",
    "failed",
    "refunded",
  ] as const)(
    "should reject Razorpay cancellation with payment status %s",
    async (paymentStatus) => {
      const order = await makeOrder({
        paymentMethod: "RAZORPAY",
        paymentStatus,
      });

      const response = await cancelOrder(
        String(order._id),
      );

      expect(response.status).toBe(409);

      const updated = await Order.findById(
        order._id,
      );

      expect(updated?.status).toBe("pending");
    },
  );

  it("should reject repeated cancellation", async () => {
    const order = await makeOrder();

    const first = await cancelOrder(
      String(order._id),
    );

    const second = await cancelOrder(
      String(order._id),
    );

    expect(first.status).toBe(200);
    expect(second.status).toBe(409);

    expect(publishOrderStatus)
      .toHaveBeenCalledTimes(1);
  });
});

// ======================================
// OWNERSHIP AND SECURITY
// ======================================

describe("Cancellation security", () => {
  it("should reject another customer's order", async () => {
    const other =
      await createAuthenticatedUser("customer");

    const order = await makeOrder(
      {},
      other.userId,
    );

    const response = await cancelOrder(
      String(order._id),
    );

    expect(response.status).toBe(404);

    const updated = await Order.findById(
      order._id,
    );

    expect(updated?.status).toBe("pending");
  });

  it("should reject nonexistent orders", async () => {
    const response = await cancelOrder(
      new mongoose.Types.ObjectId().toString(),
    );

    expect(response.status).toBe(404);
  });

  it("should reject invalid order IDs", async () => {
    const response = await cancelOrder(
      "invalid-id",
    );

    expect(response.status).toBe(400);
  });

  it("should reject unauthenticated cancellation", async () => {
    const order = await makeOrder();

    const response = await request(app)
      .patch(`${BASE_URL}/${order._id}/cancel`)
      .set("Origin", TEST_ORIGIN);

    expect(response.status).toBe(401);
  });

  it.each([
    "admin",
    "restaurant_owner",
    "delivery_partner",
  ] as const)(
    "should reject customer cancellation by %s",
    async (role) => {
      const user =
        await createAuthenticatedUser(role);

      const order = await makeOrder();

      const response = await request(app)
        .patch(`${BASE_URL}/${order._id}/cancel`)
        .set("Cookie", user.cookie)
        .set("Origin", TEST_ORIGIN);

      expect(response.status).toBe(403);
    },
  );

  it("should reject cancellation without origin", async () => {
    const order = await makeOrder();

    const response = await request(app)
      .patch(`${BASE_URL}/${order._id}/cancel`)
      .set("Cookie", cookie);

    expect(response.status).toBe(403);
  });

  it("should reject cancellation from untrusted origin", async () => {
    const order = await makeOrder();

    const response = await request(app)
      .patch(`${BASE_URL}/${order._id}/cancel`)
      .set("Cookie", cookie)
      .set("Origin", "https://untrusted.example");

    expect(response.status).toBe(403);
  });
});

// ======================================
// CONCURRENT CANCELLATION
// ======================================

describe("Atomic order cancellation", () => {
  it("should allow only one concurrent cancellation", async () => {
    const order = await makeOrder();

    const responses = await Promise.all([
      cancelOrder(String(order._id)),
      cancelOrder(String(order._id)),
      cancelOrder(String(order._id)),
    ]);

    const statuses = responses
      .map((response) => response.status)
      .sort((a, b) => a - b);

    expect(statuses).toEqual([
      200,
      409,
      409,
    ]);

    const updated = await Order.findById(
      order._id,
    );

    expect(updated?.status).toBe("cancelled");

    const cancellationEntries =
      updated?.statusHistory.filter(
        (entry) => entry.status === "cancelled",
      );

    expect(cancellationEntries).toHaveLength(1);

    expect(publishOrderStatus)
      .toHaveBeenCalledTimes(1);
  });
});
