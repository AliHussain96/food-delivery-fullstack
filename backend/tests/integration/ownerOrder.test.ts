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

import {
  connectTestDB,
  clearTestDB,
  disconnectTestDB,
} from "../setup/database";

import { TEST_ORIGIN } from "../setup/authHelpers";

import {
  createLifecycleFixture,
  createLifecycleOrder,
  createOtherRestaurantOrder,
  type LifecycleFixture,
} from "../setup/lifecycleHelpers";

import {
  publishOrderStatus,
} from "../../src/services/orderEventService";

vi.mock("../../src/services/orderEventService", () => ({
  publishOrderCreated: vi.fn().mockResolvedValue(undefined),
  publishOrderStatus: vi.fn().mockResolvedValue(undefined),
  publishDeliveryAssignment: vi.fn().mockResolvedValue(undefined),
}));

const BASE_URL = "/api/owner/orders";

let fixture: LifecycleFixture;

beforeAll(async () => {
  await connectTestDB();
  await User.init();
  await Order.init();
});

beforeEach(async () => {
  fixture = await createLifecycleFixture();
});

afterEach(async () => {
  vi.clearAllMocks();
  await clearTestDB();
});

afterAll(async () => {
  await disconnectTestDB();
});

function getOrders() {
  return request(app)
    .get(BASE_URL)
    .set("Cookie", fixture.owner.cookie);
}

function updateStatus(
  id: string,
  status: string,
  cookie = fixture.owner.cookie,
) {
  return request(app)
    .patch(`${BASE_URL}/${id}/status`)
    .set("Cookie", cookie)
    .set("Origin", TEST_ORIGIN)
    .send({ status });
}

describe("Restaurant owner order retrieval", () => {
  it("should return empty orders", async () => {
    const response = await getOrders();

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(0);
    expect(response.body.data).toEqual([]);
  });

  it("should return owned restaurant orders", async () => {
    await createLifecycleOrder(fixture);

    const response = await getOrders();

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(1);
  });

  it("should exclude other restaurant orders", async () => {
    await createLifecycleOrder(fixture);
    await createOtherRestaurantOrder(fixture);

    const response = await getOrders();

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(1);

    expect(response.body.data[0].restaurantId)
      .toBe(String(fixture.restaurant._id));
  });

  it("should exclude unpaid Razorpay orders", async () => {
    await createLifecycleOrder(fixture, {
      paymentMethod: "RAZORPAY",
      paymentStatus: "pending",
    });

    const response = await getOrders();

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(0);
  });

  it("should include paid Razorpay orders", async () => {
    await createLifecycleOrder(fixture, {
      paymentMethod: "RAZORPAY",
      paymentStatus: "paid",
    });

    const response = await getOrders();

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(1);
  });

  it("should retrieve an owned order by ID", async () => {
    const order = await createLifecycleOrder(fixture);

    const response = await request(app)
      .get(`${BASE_URL}/${order._id}`)
      .set("Cookie", fixture.owner.cookie);

    expect(response.status).toBe(200);
    expect(response.body.data._id).toBe(String(order._id));
  });

  it("should reject another restaurant order", async () => {
    const order = await createOtherRestaurantOrder(fixture);

    const response = await request(app)
      .get(`${BASE_URL}/${order._id}`)
      .set("Cookie", fixture.owner.cookie);

    expect(response.status).toBe(404);
  });

  it("should hide unpaid Razorpay order details", async () => {
    const order = await createLifecycleOrder(fixture, {
      paymentMethod: "RAZORPAY",
      paymentStatus: "pending",
    });

    const response = await request(app)
      .get(`${BASE_URL}/${order._id}`)
      .set("Cookie", fixture.owner.cookie);

    expect(response.status).toBe(404);
  });
});

describe("Restaurant owner status transitions", () => {
  it.each([
    ["pending", "confirmed"],
    ["confirmed", "preparing"],
    ["preparing", "ready_for_pickup"],
  ] as const)(
    "should transition from %s to %s",
    async (current, next) => {
      const order = await createLifecycleOrder(fixture, {
        status: current,
      });

      const response = await updateStatus(
        String(order._id),
        next,
      );

      expect(response.status).toBe(200);
      expect(response.body.data.status).toBe(next);

      const updated = await Order.findById(order._id);

      expect(updated?.status).toBe(next);
      expect(updated?.statusHistory).toHaveLength(2);

      expect(String(updated?.statusHistory[1].updatedBy))
        .toBe(fixture.owner.userId);

      expect(publishOrderStatus).toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    ["pending", "preparing"],
    ["pending", "ready_for_pickup"],
    ["confirmed", "confirmed"],
    ["preparing", "confirmed"],
    ["delivered", "confirmed"],
    ["cancelled", "confirmed"],
  ] as const)(
    "should reject transition from %s to %s",
    async (current, next) => {
      const order = await createLifecycleOrder(fixture, {
        status: current,
      });

      const response = await updateStatus(
        String(order._id),
        next,
      );

      expect(response.status).toBe(409);

      const updated = await Order.findById(order._id);

      expect(updated?.status).toBe(current);
      expect(updated?.statusHistory).toHaveLength(1);
      expect(publishOrderStatus).not.toHaveBeenCalled();
    },
  );

  it.each([
    "cancelled",
    "delivered",
    "out_for_delivery",
    "invalid",
  ])(
    "should reject unauthorized status %s",
    async (status) => {
      const order = await createLifecycleOrder(fixture);

      const response = await updateStatus(
        String(order._id),
        status,
      );

      expect(response.status).toBe(400);
    },
  );

  it("should reject unpaid Razorpay confirmation", async () => {
    const order = await createLifecycleOrder(fixture, {
      paymentMethod: "RAZORPAY",
      paymentStatus: "pending",
    });

    const response = await updateStatus(
      String(order._id),
      "confirmed",
    );

    expect(response.status).toBe(409);
    expect(response.body.message).toBe("Payment is not completed");
  });

  it("should allow paid Razorpay confirmation", async () => {
    const order = await createLifecycleOrder(fixture, {
      paymentMethod: "RAZORPAY",
      paymentStatus: "paid",
    });

    const response = await updateStatus(
      String(order._id),
      "confirmed",
    );

    expect(response.status).toBe(200);
  });

  it.each(["failed", "refunded"] as const)(
    "should reject COD payment status %s",
    async (paymentStatus) => {
      const order = await createLifecycleOrder(fixture, {
        paymentStatus,
      });

      const response = await updateStatus(
        String(order._id),
        "confirmed",
      );

      expect(response.status).toBe(409);
    },
  );

  it("should prevent updating another owner's order", async () => {
    const order = await createOtherRestaurantOrder(fixture);

    const response = await updateStatus(
      String(order._id),
      "confirmed",
    );

    expect(response.status).toBe(404);

    const updated = await Order.findById(order._id);

    expect(updated?.status).toBe("pending");
  });

  it("should reject nonexistent orders", async () => {
    const response = await updateStatus(
      new mongoose.Types.ObjectId().toString(),
      "confirmed",
    );

    expect(response.status).toBe(404);
  });

  it("should reject invalid order IDs", async () => {
    const response = await updateStatus(
      "invalid-id",
      "confirmed",
    );

    expect(response.status).toBe(400);
  });

  it("should reject customer status updates", async () => {
    const order = await createLifecycleOrder(fixture);

    const response = await updateStatus(
      String(order._id),
      "confirmed",
      fixture.customer.cookie,
    );

    expect(response.status).toBe(403);
  });
});

describe("Restaurant owner order statistics", () => {
  it("should calculate owned restaurant statistics", async () => {
    await createLifecycleOrder(fixture);

    await createLifecycleOrder(fixture, {
      status: "delivered",
      paymentStatus: "paid",
    });

    await createLifecycleOrder(fixture, {
      status: "cancelled",
    });

    await createOtherRestaurantOrder(fixture);

    await createLifecycleOrder(fixture, {
      paymentMethod: "RAZORPAY",
      paymentStatus: "pending",
    });

    const response = await request(app)
      .get(`${BASE_URL}/stats`)
      .set("Cookie", fixture.owner.cookie);

    expect(response.status).toBe(200);

    expect(response.body.data).toEqual({
      totalOrders: 3,
      pendingOrders: 1,
      confirmedOrders: 0,
      preparingOrders: 0,
      readyForPickupOrders: 0,
      outForDeliveryOrders: 0,
      deliveredOrders: 1,
      cancelledOrders: 1,
      revenue: 225,
    });
  });
});
