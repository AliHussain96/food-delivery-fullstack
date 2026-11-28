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
  type LifecycleFixture,
} from "../setup/lifecycleHelpers";

import {
  publishOrderStatus,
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

function ownerUpdate(id: string, status: string) {
  return request(app)
    .patch(`/api/owner/orders/${id}/status`)
    .set("Cookie", fixture.owner.cookie)
    .set("Origin", TEST_ORIGIN)
    .send({ status });
}

function adminUpdate(id: string, status: string) {
  return request(app)
    .patch(`/api/admin/orders/${id}/status`)
    .set("Cookie", fixture.admin.cookie)
    .set("Origin", TEST_ORIGIN)
    .send({ status });
}

function assignPartner(id: string) {
  return request(app)
    .patch(`/api/owner/orders/${id}/assign`)
    .set("Cookie", fixture.owner.cookie)
    .set("Origin", TEST_ORIGIN)
    .send({
      deliveryPartnerId: fixture.partner.userId,
    });
}

function deliveryUpdate(
  id: string,
  status: string,
  paymentCollected = false,
) {
  return request(app)
    .patch(`/api/delivery/orders/${id}/status`)
    .set("Cookie", fixture.partner.cookie)
    .set("Origin", TEST_ORIGIN)
    .send({
      status,
      paymentCollected,
    });
}

describe("Complete order lifecycle", () => {
  it.each(["COD", "RAZORPAY"] as const)(
    "should complete the entire %s order lifecycle",
    async (paymentMethod) => {
      const order = await createLifecycleOrder(fixture, {
        paymentMethod,

        paymentStatus:
          paymentMethod === "COD" ? "pending" : "paid",
      });

      const id = String(order._id);

      // 1. Confirm order
      const confirmed = await ownerUpdate(id, "confirmed");

      expect(confirmed.status).toBe(200);
      expect(confirmed.body.data.status).toBe("confirmed");

      // 2. Start preparing
      const preparing = await ownerUpdate(id, "preparing");

      expect(preparing.status).toBe(200);
      expect(preparing.body.data.status).toBe("preparing");

      // 3. Assign delivery partner
      const assigned = await assignPartner(id);

      expect(assigned.status).toBe(200);

      expect(assigned.body.data.deliveryPartnerId)
        .toBe(fixture.partner.userId);

      // 4. Mark ready for pickup
      const ready = await ownerUpdate(
        id,
        "ready_for_pickup",
      );

      expect(ready.status).toBe(200);

      // 5. Pick up order
      const pickedUp = await deliveryUpdate(
        id,
        "out_for_delivery",
      );

      expect(pickedUp.status).toBe(200);

      // 6. Complete delivery
      const delivered = await deliveryUpdate(
        id,
        "delivered",
        paymentMethod === "COD",
      );

      expect(delivered.status).toBe(200);

      // 7. Verify final database state
      const updated = await Order.findById(id);

      expect(updated?.status).toBe("delivered");
      expect(updated?.paymentStatus).toBe("paid");

      expect(updated?.assignedAt).toBeInstanceOf(Date);
      expect(updated?.pickedUpAt).toBeInstanceOf(Date);
      expect(updated?.deliveredAt).toBeInstanceOf(Date);

      expect(updated?.totalAmount).toBe(225);

      // 8. Verify complete tracking history
      expect(
        updated?.statusHistory.map(
          (entry) => entry.status,
        ),
      ).toEqual([
        "pending",
        "confirmed",
        "preparing",
        "ready_for_pickup",
        "out_for_delivery",
        "delivered",
      ]);

      // 9. Verify customer can track final order
      const customerResponse = await request(app)
        .get(`/api/orders/${id}`)
        .set("Cookie", fixture.customer.cookie);

      expect(customerResponse.status).toBe(200);
      expect(customerResponse.body.data.status)
        .toBe("delivered");

      // 10. Verify event publishing
      expect(publishOrderStatus)
        .toHaveBeenCalledTimes(5);

      expect(publishDeliveryAssignment)
        .toHaveBeenCalledTimes(1);
    },
  );

  it("should prevent duplicate owner and admin transitions", async () => {
    const order = await createLifecycleOrder(fixture);

    const id = String(order._id);

    const responses = await Promise.all([
      ownerUpdate(id, "confirmed"),
      adminUpdate(id, "confirmed"),
    ]);

    expect(
      responses.map((response) => response.status).sort(),
    ).toEqual([200, 409]);

    const updated = await Order.findById(id);

    expect(updated?.status).toBe("confirmed");

    expect(
      updated?.statusHistory.filter(
        (entry) => entry.status === "confirmed",
      ),
    ).toHaveLength(1);

    expect(publishOrderStatus)
      .toHaveBeenCalledTimes(1);
  });

  it("should prevent concurrent duplicate delivery completion", async () => {
    const order = await createLifecycleOrder(fixture, {
      status: "ready_for_pickup",
    });

    const id = String(order._id);

    const assigned = await assignPartner(id);
    expect(assigned.status).toBe(200);

    const pickedUp = await deliveryUpdate(
      id,
      "out_for_delivery",
    );

    expect(pickedUp.status).toBe(200);

    const responses = await Promise.all([
      deliveryUpdate(id, "delivered", true),
      deliveryUpdate(id, "delivered", true),
    ]);

    expect(
      responses.map((response) => response.status).sort(),
    ).toEqual([200, 409]);

    const updated = await Order.findById(id);

    expect(updated?.status).toBe("delivered");
    expect(updated?.paymentStatus).toBe("paid");

    expect(
      updated?.statusHistory.filter(
        (entry) => entry.status === "delivered",
      ),
    ).toHaveLength(1);

    expect(publishOrderStatus).toHaveBeenCalledTimes(2);
  });
});
