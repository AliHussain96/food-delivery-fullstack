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
  publishDeliveryAssignment,
} from "../../src/services/orderEventService";

vi.mock("../../src/services/orderEventService", () => ({
  publishOrderCreated: vi.fn().mockResolvedValue(undefined),
  publishOrderStatus: vi.fn().mockResolvedValue(undefined),
  publishDeliveryAssignment: vi.fn().mockResolvedValue(undefined),
}));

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

function assign(
  orderId: string,
  deliveryPartnerId = fixture.partner.userId,
  cookie = fixture.owner.cookie,
) {
  return request(app)
    .patch(`/api/owner/orders/${orderId}/assign`)
    .set("Cookie", cookie)
    .set("Origin", TEST_ORIGIN)
    .send({ deliveryPartnerId });
}

describe("Delivery partner listing", () => {
  it("should return only delivery partners", async () => {
    const response = await request(app)
      .get("/api/owner/delivery-partners")
      .set("Cookie", fixture.owner.cookie);

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(2);

    const ids = response.body.data.map(
      (partner: { _id: string }) => partner._id,
    );

    expect(ids).toEqual(
      expect.arrayContaining([
        fixture.partner.userId,
        fixture.otherPartner.userId,
      ]),
    );
  });

  it("should not expose sensitive partner information", async () => {
    const response = await request(app)
      .get("/api/owner/delivery-partners")
      .set("Cookie", fixture.owner.cookie);

    expect(response.status).toBe(200);

    for (const partner of response.body.data) {
      expect(Object.keys(partner).sort()).toEqual([
        "_id",
        "name",
      ]);
    }
  });

  it("should reject customer access", async () => {
    const response = await request(app)
      .get("/api/owner/delivery-partners")
      .set("Cookie", fixture.customer.cookie);

    expect(response.status).toBe(403);
  });
});

describe("Delivery partner assignment", () => {
  it.each([
    "preparing",
    "ready_for_pickup",
  ] as const)(
    "should assign a partner to a %s order",
    async (status) => {
      const order = await createLifecycleOrder(fixture, {
        status,
      });

      const response = await assign(String(order._id));

      expect(response.status).toBe(200);

      expect(response.body.data.deliveryPartnerId)
        .toBe(fixture.partner.userId);

      expect(response.body.data.assignedAt).toBeDefined();

      const updated = await Order.findById(order._id);

      expect(String(updated?.deliveryPartnerId))
        .toBe(fixture.partner.userId);

      expect(updated?.status).toBe(status);

      expect(publishDeliveryAssignment)
        .toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    "pending",
    "confirmed",
    "out_for_delivery",
    "delivered",
    "cancelled",
  ] as const)(
    "should reject assignment for %s orders",
    async (status) => {
      const order = await createLifecycleOrder(fixture, {
        status,
      });

      const response = await assign(String(order._id));

      expect(response.status).toBe(409);

      const updated = await Order.findById(order._id);

      expect(updated?.deliveryPartnerId).toBeFalsy();
    },
  );

  it("should reject reassignment", async () => {
    const order = await createLifecycleOrder(fixture, {
      status: "preparing",
    });

    const first = await assign(String(order._id));

    const second = await assign(
      String(order._id),
      fixture.otherPartner.userId,
    );

    expect(first.status).toBe(200);
    expect(second.status).toBe(409);

    const updated = await Order.findById(order._id);

    expect(String(updated?.deliveryPartnerId))
      .toBe(fixture.partner.userId);
  });

  it("should reject assignment of another owner's order", async () => {
    const order = await createOtherRestaurantOrder(fixture, {
      status: "preparing",
    });

    const response = await assign(String(order._id));

    expect(response.status).toBe(404);
  });

  it("should reject assigning a customer", async () => {
    const order = await createLifecycleOrder(fixture, {
      status: "preparing",
    });

    const response = await assign(
      String(order._id),
      fixture.customer.userId,
    );

    expect(response.status).toBe(404);
  });

  it("should reject nonexistent delivery partners", async () => {
    const order = await createLifecycleOrder(fixture, {
      status: "preparing",
    });

    const response = await assign(
      String(order._id),
      new mongoose.Types.ObjectId().toString(),
    );

    expect(response.status).toBe(404);
  });

  it("should reject invalid partner IDs", async () => {
    const order = await createLifecycleOrder(fixture, {
      status: "preparing",
    });

    const response = await assign(
      String(order._id),
      "invalid-id",
    );

    expect(response.status).toBe(400);
  });

  it("should reject nonexistent orders", async () => {
    const response = await assign(
      new mongoose.Types.ObjectId().toString(),
    );

    expect(response.status).toBe(404);
  });

  it("should reject unpaid Razorpay orders", async () => {
    const order = await createLifecycleOrder(fixture, {
      status: "preparing",
      paymentMethod: "RAZORPAY",
      paymentStatus: "pending",
    });

    const response = await assign(String(order._id));

    expect(response.status).toBe(409);
  });

  it("should allow paid Razorpay orders", async () => {
    const order = await createLifecycleOrder(fixture, {
      status: "preparing",
      paymentMethod: "RAZORPAY",
      paymentStatus: "paid",
    });

    const response = await assign(String(order._id));

    expect(response.status).toBe(200);
  });

  it("should reject assignment by customers", async () => {
    const order = await createLifecycleOrder(fixture, {
      status: "preparing",
    });

    const response = await assign(
      String(order._id),
      fixture.partner.userId,
      fixture.customer.cookie,
    );

    expect(response.status).toBe(403);
  });

  it("should allow only one concurrent assignment", async () => {
    const order = await createLifecycleOrder(fixture, {
      status: "preparing",
    });

    const responses = await Promise.all([
      assign(String(order._id), fixture.partner.userId),
      assign(String(order._id), fixture.otherPartner.userId),
    ]);

    expect(
      responses.map((response) => response.status).sort(),
    ).toEqual([200, 409]);

    const updated = await Order.findById(order._id);

    const successfulResponse = responses.find(
      (response) => response.status === 200,
    );

    expect(String(updated?.deliveryPartnerId))
      .toBe(successfulResponse?.body.data.deliveryPartnerId);

    expect(publishDeliveryAssignment)
      .toHaveBeenCalledTimes(1);
  });
});
