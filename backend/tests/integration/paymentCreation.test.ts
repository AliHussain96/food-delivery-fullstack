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

import {
  TEST_ORIGIN,
  createAuthenticatedUser,
} from "../setup/authHelpers";

import {
  createPaymentFixture,
  createOnlineOrder,
  createGatewayOrder,
  TEST_GATEWAY_ORDER_ID,
  type PaymentFixture,
} from "../setup/paymentHelpers";

const gateway = vi.hoisted(() => ({
  create: vi.fn(),
  fetch: vi.fn(),
}));

vi.mock("../../src/config/razorpay", () => ({
  default: {
    orders: {
      create: gateway.create,
    },
    payments: {
      fetch: gateway.fetch,
    },
  },
}));

vi.mock("../../src/services/orderEventService", () => ({
  publishOrderCreated: vi.fn().mockResolvedValue(undefined),
  publishOrderStatus: vi.fn().mockResolvedValue(undefined),
  publishDeliveryAssignment: vi.fn().mockResolvedValue(undefined),
}));

const BASE_URL = "/api/payments/create-order";

let fixture: PaymentFixture;

beforeAll(async () => {
  await connectTestDB();
  await User.init();
  await Order.init();
});

beforeEach(async () => {
  gateway.create.mockReset();
  gateway.fetch.mockReset();

  gateway.create.mockResolvedValue(
    createGatewayOrder(),
  );

  fixture = await createPaymentFixture();
});

afterEach(async () => {
  vi.clearAllMocks();
  await clearTestDB();
});

afterAll(async () => {
  await disconnectTestDB();
});

function initializePayment(
  orderId: string,
  cookie = fixture.customer.cookie,
) {
  return request(app)
    .post(BASE_URL)
    .set("Cookie", cookie)
    .set("Origin", TEST_ORIGIN)
    .send({ orderId });
}

describe("Razorpay payment initialization", () => {
  it("should create a Razorpay payment order", async () => {
    const order = await createOnlineOrder(fixture);

    const response = await initializePayment(
      String(order._id),
    );

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);

    expect(response.body.data).toEqual({
      orderId: String(order._id),
      razorpayOrderId: TEST_GATEWAY_ORDER_ID,
      amount: 22500,
      currency: "INR",
      keyId: process.env.RAZORPAY_KEY_ID,
    });
  });

  it("should send the correct amount to Razorpay", async () => {
    const order = await createOnlineOrder(fixture);

    await initializePayment(String(order._id));

    expect(gateway.create).toHaveBeenCalledWith({
      amount: 22500,
      currency: "INR",
      receipt: String(order._id),
      notes: {
        foodnestOrderId: String(order._id),
      },
    });
  });

  it("should persist the Razorpay order ID", async () => {
    const order = await createOnlineOrder(fixture);

    const response = await initializePayment(
      String(order._id),
    );

    expect(response.status).toBe(201);

    const updated = await Order.findById(order._id);

    expect(updated?.razorpayOrderId)
      .toBe(TEST_GATEWAY_ORDER_ID);

    expect(updated?.paymentStatus).toBe("pending");
    expect(updated?.status).toBe("pending");
  });

  it("should reuse an existing Razorpay order", async () => {
    const order = await createOnlineOrder(fixture, {
      razorpayOrderId: TEST_GATEWAY_ORDER_ID,
    });

    const response = await initializePayment(
      String(order._id),
    );

    expect(response.status).toBe(200);

    expect(response.body.data.razorpayOrderId)
      .toBe(TEST_GATEWAY_ORDER_ID);

    expect(gateway.create).not.toHaveBeenCalled();
  });

  it("should reuse the gateway order on repeated requests", async () => {
    const order = await createOnlineOrder(fixture);

    const first = await initializePayment(
      String(order._id),
    );

    const second = await initializePayment(
      String(order._id),
    );

    expect(first.status).toBe(201);
    expect(second.status).toBe(200);

    expect(first.body.data.razorpayOrderId)
      .toBe(second.body.data.razorpayOrderId);

    expect(gateway.create).toHaveBeenCalledTimes(1);
  });

  it("should convert decimal rupee amounts into paise", async () => {
    const order = await createOnlineOrder(fixture, {
      subtotal: 200.55,
      deliveryFee: 25,
      totalAmount: 225.55,
    });

    gateway.create.mockResolvedValue(
      createGatewayOrder({
        amount: 22555,
      }),
    );

    const response = await initializePayment(
      String(order._id),
    );

    expect(response.status).toBe(201);
    expect(response.body.data.amount).toBe(22555);
  });

  it.each([0, 0.5, 0.99])(
    "should reject invalid payment amount %s",
    async (totalAmount) => {
      const order = await createOnlineOrder(fixture, {
        totalAmount,
      });

      const response = await initializePayment(
        String(order._id),
      );

      expect(response.status).toBe(400);
      expect(gateway.create).not.toHaveBeenCalled();
    },
  );
});

describe("Payment ownership and eligibility", () => {
  it("should reject another customer's order", async () => {
    const order = await createOnlineOrder(fixture);

    const otherCustomer =
      await createAuthenticatedUser("customer");

    const response = await initializePayment(
      String(order._id),
      otherCustomer.cookie,
    );

    expect(response.status).toBe(404);
    expect(gateway.create).not.toHaveBeenCalled();
  });

  it("should reject COD orders", async () => {
    const order = await createOnlineOrder(fixture, {
      paymentMethod: "COD",
    });

    const response = await initializePayment(
      String(order._id),
    );

    expect(response.status).toBe(404);
  });

  it.each(["paid", "failed", "refunded"] as const)(
    "should reject orders with payment status %s",
    async (paymentStatus) => {
      const order = await createOnlineOrder(fixture, {
        paymentStatus,
      });

      const response = await initializePayment(
        String(order._id),
      );

      expect(response.status).toBe(404);
      expect(gateway.create).not.toHaveBeenCalled();
    },
  );

  it.each(["confirmed", "cancelled", "delivered"] as const)(
    "should reject orders with status %s",
    async (status) => {
      const order = await createOnlineOrder(fixture, {
        status,
      });

      const response = await initializePayment(
        String(order._id),
      );

      expect(response.status).toBe(404);
    },
  );

  it("should reject nonexistent orders", async () => {
    const response = await initializePayment(
      new mongoose.Types.ObjectId().toString(),
    );

    expect(response.status).toBe(404);
  });

  it("should reject invalid order IDs", async () => {
    const response = await initializePayment("invalid-id");

    expect(response.status).toBe(400);
  });

  it("should reject missing order IDs", async () => {
    const response = await request(app)
      .post(BASE_URL)
      .set("Cookie", fixture.customer.cookie)
      .set("Origin", TEST_ORIGIN)
      .send({});

    expect(response.status).toBe(400);
  });

  it("should reject client-provided payment amounts", async () => {
    const order = await createOnlineOrder(fixture);

    const response = await request(app)
      .post(BASE_URL)
      .set("Cookie", fixture.customer.cookie)
      .set("Origin", TEST_ORIGIN)
      .send({
        orderId: String(order._id),
        amount: 1,
      });

    expect(response.status).toBe(400);
    expect(gateway.create).not.toHaveBeenCalled();
  });
});

describe("Razorpay gateway failures", () => {
  it("should handle gateway API failures", async () => {
    const order = await createOnlineOrder(fixture);

    gateway.create.mockRejectedValueOnce(
      new Error("Gateway unavailable"),
    );

    const response = await initializePayment(
      String(order._id),
    );

    expect(response.status).toBe(500);

    const updated = await Order.findById(order._id);

    expect(updated?.razorpayOrderId).toBeUndefined();
    expect(updated?.paymentStatus).toBe("pending");
  });

  it("should allow retry after a gateway failure", async () => {
    const order = await createOnlineOrder(fixture);

    gateway.create.mockRejectedValueOnce(
      new Error("Gateway unavailable"),
    );

    const first = await initializePayment(
      String(order._id),
    );

    const second = await initializePayment(
      String(order._id),
    );

    expect(first.status).toBe(500);
    expect(second.status).toBe(201);
    expect(gateway.create).toHaveBeenCalledTimes(2);
  });

  it.each([
    { id: "invalid-order-id" },
    { amount: 100 },
    { currency: "USD" },
  ])(
    "should reject invalid gateway response %j",
    async (overrides) => {
      const order = await createOnlineOrder(fixture);

      gateway.create.mockResolvedValue(
        createGatewayOrder(overrides),
      );

      const response = await initializePayment(
        String(order._id),
      );

      expect(response.status).toBe(500);

      const updated = await Order.findById(order._id);

      expect(updated?.razorpayOrderId).toBeUndefined();
    },
  );
});
