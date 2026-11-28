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

const BASE_URL = "/api/admin/orders";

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

function updateStatus(id: string, status: string) {
  return request(app)
    .patch(`${BASE_URL}/${id}/status`)
    .set("Cookie", fixture.admin.cookie)
    .set("Origin", TEST_ORIGIN)
    .send({ status });
}

describe("Admin order retrieval", () => {
  it("should return orders from all restaurants", async () => {
    await createLifecycleOrder(fixture);
    await createOtherRestaurantOrder(fixture);

    const response = await request(app)
      .get(BASE_URL)
      .set("Cookie", fixture.admin.cookie);

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(2);
  });

  it("should include unpaid Razorpay orders", async () => {
    await createLifecycleOrder(fixture, {
      paymentMethod: "RAZORPAY",
      paymentStatus: "pending",
    });

    const response = await request(app)
      .get(BASE_URL)
      .set("Cookie", fixture.admin.cookie);

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(1);
  });

  it("should reject non-admin access", async () => {
    const response = await request(app)
      .get(BASE_URL)
      .set("Cookie", fixture.owner.cookie);

    expect(response.status).toBe(403);
  });
});

describe("Admin status transitions", () => {
  it.each([
    ["pending", "confirmed"],
    ["confirmed", "preparing"],
    ["preparing", "ready_for_pickup"],
    ["pending", "cancelled"],
    ["confirmed", "cancelled"],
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
        .toBe(fixture.admin.userId);

      expect(publishOrderStatus).toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    ["pending", "preparing"],
    ["confirmed", "confirmed"],
    ["preparing", "cancelled"],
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
      expect(publishOrderStatus).not.toHaveBeenCalled();
    },
  );

  it.each([
    "delivered",
    "out_for_delivery",
    "pending",
    "invalid",
  ])(
    "should reject unsupported status %s",
    async (status) => {
      const order = await createLifecycleOrder(fixture);

      const response = await updateStatus(
        String(order._id),
        status,
      );

      expect(response.status).toBe(400);
    },
  );
});

describe("Admin payment restrictions", () => {
  it.each(["pending", "failed", "refunded"] as const)(
    "should reject Razorpay confirmation with payment status %s",
    async (paymentStatus) => {
      const order = await createLifecycleOrder(fixture, {
        paymentMethod: "RAZORPAY",
        paymentStatus,
      });

      const response = await updateStatus(
        String(order._id),
        "confirmed",
      );

      expect(response.status).toBe(409);
    },
  );

  it("should confirm paid Razorpay orders", async () => {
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

  it.each(["pending", "paid"] as const)(
    "should reject Razorpay cancellation with payment status %s",
    async (paymentStatus) => {
      const order = await createLifecycleOrder(fixture, {
        paymentMethod: "RAZORPAY",
        paymentStatus,
      });

      const response = await updateStatus(
        String(order._id),
        "cancelled",
      );

      expect(response.status).toBe(409);
    },
  );

  it("should reject cancellation of paid COD orders", async () => {
    const order = await createLifecycleOrder(fixture, {
      paymentStatus: "paid",
    });

    const response = await updateStatus(
      String(order._id),
      "cancelled",
    );

    expect(response.status).toBe(409);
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
});
