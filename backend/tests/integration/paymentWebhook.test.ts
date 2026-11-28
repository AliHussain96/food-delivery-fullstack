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

import { createHmac } from "node:crypto";
import request from "supertest";

import app from "../../src/app";
import User from "../../src/models/User";
import Order, { type IOrder } from "../../src/models/Orders";

import {
  connectTestDB,
  clearTestDB,
  disconnectTestDB,
} from "../setup/database";

import {
  createPaymentFixture,
  createOnlineOrder,
  createCapturedPayment,
  TEST_GATEWAY_ORDER_ID,
  TEST_GATEWAY_PAYMENT_ID,
  type PaymentFixture,
} from "../setup/paymentHelpers";

import {
  publishOrderCreated,
  publishOrderStatus,
} from "../../src/services/orderEventService";

vi.mock("../../src/config/razorpay", () => ({
  default: {
    orders: {
      create: vi.fn(),
    },
    payments: {
      fetch: vi.fn(),
    },
  },
}));

vi.mock("../../src/services/orderEventService", () => ({
  publishOrderCreated: vi.fn().mockResolvedValue(undefined),
  publishOrderStatus: vi.fn().mockResolvedValue(undefined),
  publishDeliveryAssignment: vi.fn().mockResolvedValue(undefined),
}));

const BASE_URL = "/api/payments/webhook";

let fixture: PaymentFixture;

beforeAll(async () => {
  await connectTestDB();
  await User.init();
  await Order.init();
});

beforeEach(async () => {
  fixture = await createPaymentFixture();

  vi.mocked(publishOrderCreated)
    .mockReset()
    .mockResolvedValue(undefined);

  vi.mocked(publishOrderStatus)
    .mockReset()
    .mockResolvedValue(undefined);
});

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
  await clearTestDB();
});

afterAll(async () => {
  await disconnectTestDB();
});

// ======================================
// TEST HELPERS
// ======================================

function createLinkedOrder(
  overrides: Partial<IOrder> = {},
) {
  return createOnlineOrder(fixture, {
    razorpayOrderId: TEST_GATEWAY_ORDER_ID,
    ...overrides,
  });
}

function createWebhookPayload(
  paymentOverrides: Record<string, unknown> = {},
  event = "payment.captured",
) {
  return {
    event,

    payload: {
      payment: {
        entity: createCapturedPayment(paymentOverrides),
      },
    },
  };
}

function createWebhookSignature(rawBody: string) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;

  if (process.env.NODE_ENV !== "test" || !secret) {
    throw new Error("Test webhook secret is required");
  }

  return createHmac("sha256", secret)
    .update(rawBody)
    .digest("hex");
}

function sendRawWebhook(
  rawBody: string,
  signature = createWebhookSignature(rawBody),
) {
  return request(app)
    .post(BASE_URL)
    .set("Content-Type", "application/json")
    .set("x-razorpay-signature", signature)
    .send(rawBody);
}

function sendWebhook(
  payload = createWebhookPayload(),
) {
  return sendRawWebhook(JSON.stringify(payload));
}

// ======================================
// SUCCESSFUL WEBHOOK PROCESSING
// ======================================

describe("Successful webhook processing", () => {
  it("should confirm a captured payment", async () => {
    const order = await createLinkedOrder();

    const response = await sendWebhook();

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.message).toBe("Payment confirmed.");

    const updated = await Order.findById(order._id);

    expect(updated?.paymentStatus).toBe("paid");
    expect(updated?.status).toBe("confirmed");
  });

  it("should persist the Razorpay payment ID", async () => {
    const order = await createLinkedOrder();

    const response = await sendWebhook();

    expect(response.status).toBe(200);

    const updated = await Order.findById(order._id);

    expect(updated?.razorpayPaymentId)
      .toBe(TEST_GATEWAY_PAYMENT_ID);

    expect(updated?.razorpayOrderId)
      .toBe(TEST_GATEWAY_ORDER_ID);
  });

  it("should append confirmed status to history", async () => {
    const order = await createLinkedOrder();

    const response = await sendWebhook();

    expect(response.status).toBe(200);

    const updated = await Order.findById(order._id);

    expect(
      updated?.statusHistory.map((entry) => entry.status),
    ).toEqual([
      "pending",
      "confirmed",
    ]);
  });

  it("should preserve the original order amount", async () => {
    const order = await createLinkedOrder();

    const response = await sendWebhook();

    expect(response.status).toBe(200);

    const updated = await Order.findById(order._id);

    expect(updated?.totalAmount).toBe(225);
    expect(updated?.subtotal).toBe(200);
    expect(updated?.deliveryFee).toBe(25);
  });

  it("should publish payment events", async () => {
    await createLinkedOrder();

    const response = await sendWebhook();

    expect(response.status).toBe(200);

    expect(publishOrderCreated).toHaveBeenCalledTimes(1);
    expect(publishOrderStatus).toHaveBeenCalledTimes(1);
  });

  it("should preserve payment when events fail", async () => {
    const order = await createLinkedOrder();

    vi.mocked(publishOrderCreated).mockRejectedValueOnce(
      new Error("Notification unavailable"),
    );

    vi.mocked(publishOrderStatus).mockRejectedValueOnce(
      new Error("Socket unavailable"),
    );

    const response = await sendWebhook();

    expect(response.status).toBe(200);

    const updated = await Order.findById(order._id);

    expect(updated?.paymentStatus).toBe("paid");
    expect(updated?.status).toBe("confirmed");
  });
});

// ======================================
// WEBHOOK SIGNATURE VALIDATION
// ======================================

describe("Webhook signature validation", () => {
  it("should reject missing webhook signatures", async () => {
    const order = await createLinkedOrder();

    const response = await request(app)
      .post(BASE_URL)
      .set("Content-Type", "application/json")
      .send(JSON.stringify(createWebhookPayload()));

    expect(response.status).toBe(400);

    const updated = await Order.findById(order._id);

    expect(updated?.paymentStatus).toBe("pending");
  });

  it.each([
    "invalid-signature",
    "a".repeat(63),
    "a".repeat(65),
    "z".repeat(64),
    "0".repeat(64),
  ])(
    "should reject invalid signature %s",
    async (signature) => {
      const order = await createLinkedOrder();

      const response = await sendRawWebhook(
        JSON.stringify(createWebhookPayload()),
        signature,
      );

      expect(response.status).toBe(400);

      const updated = await Order.findById(order._id);

      expect(updated?.paymentStatus).toBe("pending");
      expect(publishOrderCreated).not.toHaveBeenCalled();
    },
  );

  it("should reject a modified webhook body", async () => {
    const order = await createLinkedOrder();

    const originalBody = JSON.stringify(
      createWebhookPayload(),
    );

    const signature = createWebhookSignature(originalBody);

    const modifiedBody = JSON.stringify(
      createWebhookPayload({
        amount: 100,
      }),
    );

    const response = await sendRawWebhook(
      modifiedBody,
      signature,
    );

    expect(response.status).toBe(400);

    const updated = await Order.findById(order._id);

    expect(updated?.paymentStatus).toBe("pending");
  });

  it("should reject signatures generated with another secret", async () => {
    const rawBody = JSON.stringify(createWebhookPayload());

    const signature = createHmac(
      "sha256",
      "incorrect-test-secret",
    )
      .update(rawBody)
      .digest("hex");

    const response = await sendRawWebhook(
      rawBody,
      signature,
    );

    expect(response.status).toBe(400);
  });

  it("should reject requests when the webhook secret is missing", async () => {
    const rawBody = JSON.stringify(createWebhookPayload());

    const signature = createWebhookSignature(rawBody);

    vi.stubEnv("RAZORPAY_WEBHOOK_SECRET", "");

    const response = await sendRawWebhook(
      rawBody,
      signature,
    );

    expect(response.status).toBe(400);
  });
});

// ======================================
// WEBHOOK PAYLOAD VALIDATION
// ======================================

describe("Webhook payload validation", () => {
  it("should reject invalid JSON", async () => {
    const response = await sendRawWebhook(
      '{"event":',
    );

    expect(response.status).toBe(400);
    expect(response.body.message).toBe("Invalid webhook JSON.");
  });

  it.each([
    null,
    {},
    [],
    { event: 123 },
    { event: null },
  ])(
    "should reject invalid webhook payload %j",
    async (payload) => {
      const response = await sendRawWebhook(
        JSON.stringify(payload),
      );

      expect(response.status).toBe(400);
    },
  );

  it.each([
    "payment.authorized",
    "payment.failed",
    "order.paid",
    "refund.processed",
  ])(
    "should acknowledge unsupported event %s",
    async (event) => {
      const order = await createLinkedOrder();

      const response = await sendWebhook(
        createWebhookPayload({}, event),
      );

      expect(response.status).toBe(200);

      expect(response.body.message)
        .toBe("Event acknowledged.");

      const updated = await Order.findById(order._id);

      expect(updated?.paymentStatus).toBe("pending");
      expect(publishOrderCreated).not.toHaveBeenCalled();
    },
  );

  it("should reject a missing payment entity", async () => {
    const response = await sendRawWebhook(
      JSON.stringify({
        event: "payment.captured",
        payload: {},
      }),
    );

    expect(response.status).toBe(400);
  });

  it.each([
    { id: "invalid-payment" },
    { order_id: "invalid-order" },
    { status: "authorized" },
    { status: "failed" },
    { currency: "USD" },
    { amount: 0 },
    { amount: 99 },
    { amount: -100 },
    { amount: 22500.5 },
    { amount: "22500" },
    { amount: null },
  ])(
    "should reject invalid payment entity %j",
    async (overrides) => {
      const order = await createLinkedOrder();

      const response = await sendWebhook(
        createWebhookPayload(overrides),
      );

      expect(response.status).toBe(400);

      const updated = await Order.findById(order._id);

      expect(updated?.paymentStatus).toBe("pending");
      expect(publishOrderCreated).not.toHaveBeenCalled();
    },
  );
});

// ======================================
// PAYMENT RECONCILIATION
// ======================================

describe("Webhook payment reconciliation", () => {
  it("should reject unknown gateway orders", async () => {
    const response = await sendWebhook();

    expect(response.status).toBe(503);
    expect(response.body.message).toBe("Payment order not found.");
  });

  it("should reject COD orders", async () => {
    await createLinkedOrder({
      paymentMethod: "COD",
    });

    const response = await sendWebhook();

    expect(response.status).toBe(503);
  });

  it.each([100, 22499, 22501, 50000])(
    "should reject mismatched amount %s",
    async (amount) => {
      const order = await createLinkedOrder();

      const response = await sendWebhook(
        createWebhookPayload({ amount }),
      );

      expect(response.status).toBe(409);

      const updated = await Order.findById(order._id);

      expect(updated?.paymentStatus).toBe("pending");
      expect(updated?.razorpayPaymentId).toBeUndefined();
    },
  );

  it.each([
    "cancelled",
    "confirmed",
    "preparing",
    "delivered",
  ] as const)(
    "should reject payment confirmation for %s orders",
    async (status) => {
      const order = await createLinkedOrder({ status });

      const response = await sendWebhook();

      expect(response.status).toBe(409);

      const updated = await Order.findById(order._id);

      expect(updated?.status).toBe(status);
      expect(updated?.paymentStatus).toBe("pending");
    },
  );

  it.each(["failed", "refunded"] as const)(
    "should reject payment status %s",
    async (paymentStatus) => {
      const order = await createLinkedOrder({
        paymentStatus,
      });

      const response = await sendWebhook();

      expect(response.status).toBe(409);

      const updated = await Order.findById(order._id);

      expect(updated?.paymentStatus).toBe(paymentStatus);
    },
  );
});

// ======================================
// IDEMPOTENT WEBHOOK PROCESSING
// ======================================

describe("Webhook idempotency", () => {
  it("should safely process duplicate webhooks", async () => {
    const order = await createLinkedOrder();

    const first = await sendWebhook();
    const second = await sendWebhook();

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);

    expect(second.body.message)
      .toBe("Payment already processed.");

    const updated = await Order.findById(order._id);

    expect(updated?.statusHistory).toHaveLength(2);

    expect(publishOrderCreated).toHaveBeenCalledTimes(1);
    expect(publishOrderStatus).toHaveBeenCalledTimes(1);
  });

  it("should acknowledge an already verified payment", async () => {
    await createLinkedOrder({
      status: "confirmed",
      paymentStatus: "paid",
      razorpayPaymentId: TEST_GATEWAY_PAYMENT_ID,
    });

    const response = await sendWebhook();

    expect(response.status).toBe(200);

    expect(response.body.message)
      .toBe("Payment already processed.");

    expect(publishOrderCreated).not.toHaveBeenCalled();
  });

  it("should reject a different payment for a paid order", async () => {
    const order = await createLinkedOrder({
      status: "confirmed",
      paymentStatus: "paid",
      razorpayPaymentId: TEST_GATEWAY_PAYMENT_ID,
    });

    const response = await sendWebhook(
      createWebhookPayload({
        id: "pay_Another123",
      }),
    );

    expect(response.status).toBe(409);

    const updated = await Order.findById(order._id);

    expect(updated?.razorpayPaymentId)
      .toBe(TEST_GATEWAY_PAYMENT_ID);
  });
});
