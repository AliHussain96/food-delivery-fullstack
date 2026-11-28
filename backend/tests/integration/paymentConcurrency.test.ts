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

import { TEST_ORIGIN } from "../setup/authHelpers";

import {
  createPaymentFixture,
  createOnlineOrder,
  createGatewayOrder,
  createCapturedPayment,
  createVerificationPayload,
  TEST_GATEWAY_ORDER_ID,
  TEST_GATEWAY_PAYMENT_ID,
  type PaymentFixture,
} from "../setup/paymentHelpers";

import {
  publishOrderCreated,
  publishOrderStatus,
} from "../../src/services/orderEventService";

// ======================================
// MOCK RAZORPAY
// ======================================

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

let fixture: PaymentFixture;

// ======================================
// TEST SETUP
// ======================================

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

  gateway.fetch.mockResolvedValue(
    createCapturedPayment(),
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

function initializePayment(orderId: string) {
  return request(app)
    .post("/api/payments/create-order")
    .set("Cookie", fixture.customer.cookie)
    .set("Origin", TEST_ORIGIN)
    .send({ orderId });
}

function verifyPayment(
  orderId: string,
  paymentId = TEST_GATEWAY_PAYMENT_ID,
) {
  return request(app)
    .post("/api/payments/verify")
    .set("Cookie", fixture.customer.cookie)
    .set("Origin", TEST_ORIGIN)
    .send(
      createVerificationPayload(
        orderId,
        TEST_GATEWAY_ORDER_ID,
        paymentId,
      ),
    );
}

function sendWebhook(
  overrides: Record<string, unknown> = {},
) {
  const rawBody = JSON.stringify({
    event: "payment.captured",

    payload: {
      payment: {
        entity: createCapturedPayment(overrides),
      },
    },
  });

  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;

  if (process.env.NODE_ENV !== "test" || !secret) {
    throw new Error("Test webhook secret is required");
  }

  const signature = createHmac("sha256", secret)
    .update(rawBody)
    .digest("hex");

  return request(app)
    .post("/api/payments/webhook")
    .set("Content-Type", "application/json")
    .set("x-razorpay-signature", signature)
    .send(rawBody);
}

async function expectSingleConfirmation(
  orderId: string,
  paymentId = TEST_GATEWAY_PAYMENT_ID,
) {
  const updated = await Order.findById(orderId);

  expect(updated).not.toBeNull();
  expect(updated?.paymentStatus).toBe("paid");
  expect(updated?.status).toBe("confirmed");
  expect(updated?.razorpayPaymentId).toBe(paymentId);

  expect(
    updated?.statusHistory.map(
      (entry) => entry.status,
    ),
  ).toEqual([
    "pending",
    "confirmed",
  ]);

  expect(publishOrderCreated)
    .toHaveBeenCalledTimes(1);

  expect(publishOrderStatus)
    .toHaveBeenCalledTimes(1);
}

// ======================================
// CONCURRENT PAYMENT INITIALIZATION
// ======================================

describe("Concurrent payment initialization", () => {
  it("should create only one gateway order", async () => {
    const order = await createOnlineOrder(fixture);
    const id = String(order._id);

    let signalEntered!: () => void;
    let releaseGateway!: () => void;

    const entered = new Promise<void>((resolve) => {
      signalEntered = resolve;
    });

    const released = new Promise<void>((resolve) => {
      releaseGateway = resolve;
    });

    gateway.create.mockImplementationOnce(async () => {
      signalEntered();

      await released;

      return createGatewayOrder();
    });

    const firstRequest = initializePayment(id)
      .then((response) => response);

    try {
      await entered;

      const responses = await Promise.all([
        initializePayment(id),
        initializePayment(id),
      ]);

      expect(
        responses.map((response) => response.status),
      ).toEqual([409, 409]);
    } finally {
      releaseGateway();
      await firstRequest;
    }

    const first = await firstRequest;

    expect(first.status).toBe(201);
    expect(gateway.create).toHaveBeenCalledTimes(1);

    const updated = await Order.findById(id);

    expect(updated?.razorpayOrderId)
      .toBe(TEST_GATEWAY_ORDER_ID);

    expect(updated?.paymentStatus).toBe("pending");
  });

  it("should reuse the order after concurrent initialization", async () => {
    const order = await createOnlineOrder(fixture);
    const id = String(order._id);

    const responses = await Promise.all([
      initializePayment(id),
      initializePayment(id),
      initializePayment(id),
    ]);

    expect(
      responses.filter(
        (response) => response.status === 201,
      ),
    ).toHaveLength(1);

    for (const response of responses) {
      expect([200, 201, 409])
        .toContain(response.status);
    }

    const retry = await initializePayment(id);

    expect(retry.status).toBe(200);

    expect(retry.body.data.razorpayOrderId)
      .toBe(TEST_GATEWAY_ORDER_ID);

    expect(gateway.create).toHaveBeenCalledTimes(1);
  });

  it("should allow initialization for different orders", async () => {
    const firstOrder = await createOnlineOrder(fixture);
    const secondOrder = await createOnlineOrder(fixture);

    gateway.create
      .mockResolvedValueOnce(
        createGatewayOrder({
          id: "order_First123",
        }),
      )
      .mockResolvedValueOnce(
        createGatewayOrder({
          id: "order_Second123",
        }),
      );

    const responses = await Promise.all([
      initializePayment(String(firstOrder._id)),
      initializePayment(String(secondOrder._id)),
    ]);

    expect(
      responses.map((response) => response.status),
    ).toEqual([201, 201]);

    expect(gateway.create).toHaveBeenCalledTimes(2);

    const gatewayIds = responses.map(
      (response) => response.body.data.razorpayOrderId,
    );

    expect(new Set(gatewayIds).size).toBe(2);
  });

  it("should release the initialization lock after failure", async () => {
    const order = await createOnlineOrder(fixture);
    const id = String(order._id);

    gateway.create.mockRejectedValueOnce(
      new Error("Temporary gateway failure"),
    );

    const failed = await initializePayment(id);

    expect(failed.status).toBe(500);

    const retry = await initializePayment(id);

    expect(retry.status).toBe(201);

    expect(gateway.create).toHaveBeenCalledTimes(2);
  });
});

// ======================================
// CONCURRENT PAYMENT VERIFICATION
// ======================================

describe("Concurrent payment verification", () => {
  it("should confirm concurrent verification only once", async () => {
    const order = await createLinkedOrder();
    const id = String(order._id);

    const responses = await Promise.all([
      verifyPayment(id),
      verifyPayment(id),
      verifyPayment(id),
    ]);

    expect(
      responses.map((response) => response.status),
    ).toEqual([200, 200, 200]);

    await expectSingleConfirmation(id);
  });

  it("should reject a competing payment ID", async () => {
    const order = await createLinkedOrder();
    const id = String(order._id);

    const otherPaymentId = "pay_Other123";

    gateway.fetch.mockImplementation(
      async (paymentId: string) => {
        return createCapturedPayment({
          id: paymentId,
        });
      },
    );

    const responses = await Promise.all([
      verifyPayment(id),
      verifyPayment(id, otherPaymentId),
    ]);

    expect(
      responses.map((response) => response.status).sort(),
    ).toEqual([200, 409]);

    const successful = responses.find(
      (response) => response.status === 200,
    );

    await expectSingleConfirmation(
      id,
      successful?.body.data.razorpayPaymentId,
    );
  });
});

// ======================================
// CONCURRENT WEBHOOK PROCESSING
// ======================================

describe("Concurrent webhook processing", () => {
  it("should process simultaneous duplicate webhooks once", async () => {
    const order = await createLinkedOrder();

    const responses = await Promise.all([
      sendWebhook(),
      sendWebhook(),
      sendWebhook(),
    ]);

    expect(
      responses.map((response) => response.status),
    ).toEqual([200, 200, 200]);

    await expectSingleConfirmation(
      String(order._id),
    );
  });

  it("should reject competing webhook payment IDs", async () => {
    const order = await createLinkedOrder();

    const responses = await Promise.all([
      sendWebhook(),

      sendWebhook({
        id: "pay_Other123",
      }),
    ]);

    expect(
      responses.map((response) => response.status).sort(),
    ).toEqual([200, 409]);

    const expectedPaymentId =
      responses[0].status === 200
        ? TEST_GATEWAY_PAYMENT_ID
        : "pay_Other123";

    await expectSingleConfirmation(
      String(order._id),
      expectedPaymentId,
    );
  });
});

// ======================================
// WEBHOOK AND VERIFICATION RACE
// ======================================

describe("Webhook and verification concurrency", () => {
  it("should safely process verification and webhook together", async () => {
    const order = await createLinkedOrder();
    const id = String(order._id);

    const responses = await Promise.all([
      verifyPayment(id),
      sendWebhook(),
    ]);

    expect(
      responses.map((response) => response.status),
    ).toEqual([200, 200]);

    await expectSingleConfirmation(id);
  });

  it("should acknowledge webhook after verification", async () => {
    const order = await createLinkedOrder();
    const id = String(order._id);

    const verification = await verifyPayment(id);
    const webhook = await sendWebhook();

    expect(verification.status).toBe(200);
    expect(webhook.status).toBe(200);

    expect(webhook.body.message)
      .toBe("Payment already processed.");

    await expectSingleConfirmation(id);
  });

  it("should acknowledge verification after webhook", async () => {
    const order = await createLinkedOrder();
    const id = String(order._id);

    const webhook = await sendWebhook();
    const verification = await verifyPayment(id);

    expect(webhook.status).toBe(200);
    expect(verification.status).toBe(200);

    expect(verification.body.message)
      .toBe("Payment already verified.");

    expect(gateway.fetch).not.toHaveBeenCalled();

    await expectSingleConfirmation(id);
  });

  it("should reject conflicting webhook and verification payments", async () => {
    const order = await createLinkedOrder();
    const id = String(order._id);

    const responses = await Promise.all([
      verifyPayment(id),

      sendWebhook({
        id: "pay_Other123",
      }),
    ]);

    expect(
      responses.map((response) => response.status).sort(),
    ).toEqual([200, 409]);

    const expectedPaymentId =
      responses[0].status === 200
        ? TEST_GATEWAY_PAYMENT_ID
        : "pay_Other123";

    await expectSingleConfirmation(
      id,
      expectedPaymentId,
    );
  });
});

// ======================================
// COMPLETE PAYMENT LIFECYCLE
// ======================================

describe("Complete Razorpay payment lifecycle", () => {
  it("should complete initialization and verification", async () => {
    const order = await createOnlineOrder(fixture);
    const id = String(order._id);

    const initialization = await initializePayment(id);

    expect(initialization.status).toBe(201);
    expect(initialization.body.data.amount).toBe(22500);

    expect(initialization.body.data.razorpayOrderId)
      .toBe(TEST_GATEWAY_ORDER_ID);

    const verification = await verifyPayment(id);

    expect(verification.status).toBe(200);

    await expectSingleConfirmation(id);

    const customerOrder = await request(app)
      .get(`/api/orders/${id}`)
      .set("Cookie", fixture.customer.cookie);

    expect(customerOrder.status).toBe(200);

    expect(customerOrder.body.data.paymentStatus)
      .toBe("paid");

    expect(customerOrder.body.data.status)
      .toBe("confirmed");

    expect(customerOrder.body.data.totalAmount)
      .toBe(225);
  });

  it("should complete initialization and webhook confirmation", async () => {
    const order = await createOnlineOrder(fixture);
    const id = String(order._id);

    const initialization = await initializePayment(id);

    expect(initialization.status).toBe(201);

    const webhook = await sendWebhook();

    expect(webhook.status).toBe(200);

    await expectSingleConfirmation(id);
  });

  it("should prevent initialization after successful payment", async () => {
    const order = await createOnlineOrder(fixture);
    const id = String(order._id);

    const initialization = await initializePayment(id);

    expect(initialization.status).toBe(201);

    const verification = await verifyPayment(id);

    expect(verification.status).toBe(200);

    const repeated = await initializePayment(id);

    expect(repeated.status).toBe(404);

    expect(gateway.create).toHaveBeenCalledTimes(1);

    await expectSingleConfirmation(id);
  });

  it("should allow verification retry after gateway failure", async () => {
    const order = await createLinkedOrder();
    const id = String(order._id);

    gateway.fetch.mockRejectedValueOnce(
      new Error("Temporary gateway failure"),
    );

    const failed = await verifyPayment(id);

    expect(failed.status).toBe(500);

    const pending = await Order.findById(id);

    expect(pending?.paymentStatus).toBe("pending");
    expect(pending?.statusHistory).toHaveLength(1);

    const retry = await verifyPayment(id);

    expect(retry.status).toBe(200);

    await expectSingleConfirmation(id);
  });
});
