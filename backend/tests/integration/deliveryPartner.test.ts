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
import Order, { type IOrder } from "../../src/models/Orders";

import {
  connectTestDB,
  clearTestDB,
  disconnectTestDB,
} from "../setup/database";

import { TEST_ORIGIN } from "../setup/authHelpers";

import {
  createLifecycleFixture,
  createLifecycleOrder,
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

const BASE_URL = "/api/delivery/orders";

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

function makeAssignedOrder(
  overrides: Partial<IOrder> = {},
) {
  return createLifecycleOrder(fixture, {
    deliveryPartnerId: new mongoose.Types.ObjectId(
      fixture.partner.userId,
    ),

    assignedAt: new Date(),
    status: "ready_for_pickup",

    ...overrides,
  });
}

function updateStatus(
  orderId: string,
  status: string,
  paymentCollected?: boolean,
  cookie = fixture.partner.cookie,
) {
  return request(app)
    .patch(`${BASE_URL}/${orderId}/status`)
    .set("Cookie", cookie)
    .set("Origin", TEST_ORIGIN)
    .send({
      status,
      ...(paymentCollected !== undefined
        ? { paymentCollected }
        : {}),
    });
}

describe("Delivery partner order retrieval", () => {
  it("should return assigned orders", async () => {
    await makeAssignedOrder();

    const response = await request(app)
      .get(BASE_URL)
      .set("Cookie", fixture.partner.cookie);

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(1);
  });

  it("should exclude unassigned orders", async () => {
    await createLifecycleOrder(fixture);

    const response = await request(app)
      .get(BASE_URL)
      .set("Cookie", fixture.partner.cookie);

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(0);
  });

  it("should exclude another partner's orders", async () => {
    await makeAssignedOrder({
      deliveryPartnerId: new mongoose.Types.ObjectId(
        fixture.otherPartner.userId,
      ),
    });

    const response = await request(app)
      .get(BASE_URL)
      .set("Cookie", fixture.partner.cookie);

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(0);
  });

  it("should exclude unpaid Razorpay orders", async () => {
    await makeAssignedOrder({
      paymentMethod: "RAZORPAY",
      paymentStatus: "pending",
    });

    const response = await request(app)
      .get(BASE_URL)
      .set("Cookie", fixture.partner.cookie);

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(0);
  });

  it("should retrieve assigned order details", async () => {
    const order = await makeAssignedOrder();

    const response = await request(app)
      .get(`${BASE_URL}/${order._id}`)
      .set("Cookie", fixture.partner.cookie);

    expect(response.status).toBe(200);
    expect(response.body.data._id).toBe(String(order._id));
  });

  it("should reject another partner's order details", async () => {
    const order = await makeAssignedOrder();

    const response = await request(app)
      .get(`${BASE_URL}/${order._id}`)
      .set("Cookie", fixture.otherPartner.cookie);

    expect(response.status).toBe(404);
  });
});

describe("Order pickup", () => {
  it("should pick up a ready order", async () => {
    const order = await makeAssignedOrder();

    const response = await updateStatus(
      String(order._id),
      "out_for_delivery",
    );

    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe("out_for_delivery");
    expect(response.body.data.pickedUpAt).toBeDefined();

    const updated = await Order.findById(order._id);

    expect(updated?.status).toBe("out_for_delivery");
    expect(updated?.pickedUpAt).toBeInstanceOf(Date);
    expect(updated?.paymentStatus).toBe("pending");

    expect(publishOrderStatus).toHaveBeenCalledTimes(1);
  });

  it.each([
    "pending",
    "confirmed",
    "preparing",
    "out_for_delivery",
    "delivered",
    "cancelled",
  ] as const)(
    "should reject pickup of %s orders",
    async (status) => {
      const order = await makeAssignedOrder({ status });

      const response = await updateStatus(
        String(order._id),
        "out_for_delivery",
      );

      expect(response.status).toBe(409);
    },
  );

  it("should reject unpaid Razorpay pickup", async () => {
    const order = await makeAssignedOrder({
      paymentMethod: "RAZORPAY",
      paymentStatus: "pending",
    });

    const response = await updateStatus(
      String(order._id),
      "out_for_delivery",
    );

    expect(response.status).toBe(409);
  });

  it("should allow paid Razorpay pickup", async () => {
    const order = await makeAssignedOrder({
      paymentMethod: "RAZORPAY",
      paymentStatus: "paid",
    });

    const response = await updateStatus(
      String(order._id),
      "out_for_delivery",
    );

    expect(response.status).toBe(200);
  });
});

describe("Delivery completion", () => {
  it("should complete COD delivery after payment collection", async () => {
    const order = await makeAssignedOrder({
      status: "out_for_delivery",
    });

    const response = await updateStatus(
      String(order._id),
      "delivered",
      true,
    );

    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe("delivered");
    expect(response.body.data.paymentStatus).toBe("paid");

    const updated = await Order.findById(order._id);

    expect(updated?.deliveredAt).toBeInstanceOf(Date);
    expect(updated?.paymentStatus).toBe("paid");

    expect(String(updated?.statusHistory.at(-1)?.updatedBy))
      .toBe(fixture.partner.userId);
  });

  it.each([false, undefined])(
    "should reject unpaid COD completion with paymentCollected=%s",
    async (paymentCollected) => {
      const order = await makeAssignedOrder({
        status: "out_for_delivery",
      });

      const response = await updateStatus(
        String(order._id),
        "delivered",
        paymentCollected,
      );

      expect(response.status).toBe(409);

      const updated = await Order.findById(order._id);

      expect(updated?.status).toBe("out_for_delivery");
      expect(updated?.paymentStatus).toBe("pending");
      expect(updated?.deliveredAt).toBeUndefined();
    },
  );

  it("should complete already paid COD orders", async () => {
    const order = await makeAssignedOrder({
      status: "out_for_delivery",
      paymentStatus: "paid",
    });

    const response = await updateStatus(
      String(order._id),
      "delivered",
    );

    expect(response.status).toBe(200);
  });

  it("should complete paid Razorpay orders", async () => {
    const order = await makeAssignedOrder({
      status: "out_for_delivery",
      paymentMethod: "RAZORPAY",
      paymentStatus: "paid",
    });

    const response = await updateStatus(
      String(order._id),
      "delivered",
    );

    expect(response.status).toBe(200);
    expect(response.body.data.paymentStatus).toBe("paid");
  });

  it("should reject unpaid Razorpay delivery", async () => {
    const order = await makeAssignedOrder({
      status: "out_for_delivery",
      paymentMethod: "RAZORPAY",
      paymentStatus: "pending",
    });

    const response = await updateStatus(
      String(order._id),
      "delivered",
      true,
    );

    expect(response.status).toBe(409);
  });

  it("should reject delivery before pickup", async () => {
    const order = await makeAssignedOrder();

    const response = await updateStatus(
      String(order._id),
      "delivered",
      true,
    );

    expect(response.status).toBe(409);
  });

  it("should reject repeated delivery completion", async () => {
    const order = await makeAssignedOrder({
      status: "out_for_delivery",
    });

    const first = await updateStatus(
      String(order._id),
      "delivered",
      true,
    );

    const second = await updateStatus(
      String(order._id),
      "delivered",
      true,
    );

    expect(first.status).toBe(200);
    expect(second.status).toBe(409);
  });
});

describe("Delivery authorization and validation", () => {
  it("should reject another partner's status update", async () => {
    const order = await makeAssignedOrder();

    const response = await updateStatus(
      String(order._id),
      "out_for_delivery",
      undefined,
      fixture.otherPartner.cookie,
    );

    expect(response.status).toBe(404);
  });

  it("should reject updates to unassigned orders", async () => {
    const order = await createLifecycleOrder(fixture, {
      status: "ready_for_pickup",
    });

    const response = await updateStatus(
      String(order._id),
      "out_for_delivery",
    );

    expect(response.status).toBe(404);
  });

  it("should reject restaurant owner delivery updates", async () => {
    const order = await makeAssignedOrder();

    const response = await updateStatus(
      String(order._id),
      "out_for_delivery",
      undefined,
      fixture.owner.cookie,
    );

    expect(response.status).toBe(403);
  });

  it.each([
    "confirmed",
    "preparing",
    "cancelled",
  ])(
    "should reject unauthorized delivery status %s",
    async (status) => {
      const order = await makeAssignedOrder();

      const response = await updateStatus(
        String(order._id),
        status,
      );

      expect(response.status).toBe(400);
    },
  );

  it("should reject non-boolean payment confirmation", async () => {
    const order = await makeAssignedOrder({
      status: "out_for_delivery",
    });

    const response = await request(app)
      .patch(`${BASE_URL}/${order._id}/status`)
      .set("Cookie", fixture.partner.cookie)
      .set("Origin", TEST_ORIGIN)
      .send({
        status: "delivered",
        paymentCollected: "true",
      });

    expect(response.status).toBe(400);
  });

  it("should reject concurrent duplicate pickups", async () => {
    const order = await makeAssignedOrder();

    const responses = await Promise.all([
      updateStatus(String(order._id), "out_for_delivery"),
      updateStatus(String(order._id), "out_for_delivery"),
    ]);

    expect(
      responses.map((response) => response.status).sort(),
    ).toEqual([200, 409]);

    const updated = await Order.findById(order._id);

    expect(
      updated?.statusHistory.filter(
        (entry) => entry.status === "out_for_delivery",
      ),
    ).toHaveLength(1);

    expect(publishOrderStatus).toHaveBeenCalledTimes(1);
  });
});
