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
import Order, { type IOrder } from "../../src/models/Orders";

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

const BASE_URL = "/api/payments/verify";

let fixture: PaymentFixture;

beforeAll(async () => {
  await connectTestDB();
  await User.init();
  await Order.init();
});

beforeEach(async () => {
  gateway.create.mockReset();
  gateway.fetch.mockReset();

  gateway.fetch.mockResolvedValue(
    createCapturedPayment(),
  );

  vi.mocked(publishOrderCreated)
    .mockReset()
    .mockResolvedValue(undefined);

  vi.mocked(publishOrderStatus)
    .mockReset()
    .mockResolvedValue(undefined);

  fixture = await createPaymentFixture();
});

afterEach(async () => {
  vi.clearAllMocks();
  await clearTestDB();
});

afterAll(async () => {
  await disconnectTestDB();
});

function createLinkedOrder(
  overrides: Partial<IOrder> = {},
) {
  return createOnlineOrder(fixture, {
    razorpayOrderId: TEST_GATEWAY_ORDER_ID,
    ...overrides,
  });
}

function verify(
  orderId: string,
  overrides: Record<string, unknown> = {},
  cookie = fixture.customer.cookie,
) {
  return request(app)
    .post(BASE_URL)
    .set("Cookie", cookie)
    .set("Origin", TEST_ORIGIN)
    .send({
      ...createVerificationPayload(orderId),
      ...overrides,
    });
}

describe("Successful payment verification", () => {
  it("should verify a captured Razorpay payment", async () => {
    const order = await createLinkedOrder();

    const response = await verify(String(order._id));

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);

    expect(response.body.data.paymentStatus).toBe("paid");
    expect(response.body.data.status).toBe("confirmed");

    expect(response.body.data.razorpayPaymentId)
      .toBe(TEST_GATEWAY_PAYMENT_ID);
  });

  it("should fetch payment details from Razorpay", async () => {
    const order = await createLinkedOrder();

    await verify(String(order._id));

    expect(gateway.fetch).toHaveBeenCalledTimes(1);

    expect(gateway.fetch).toHaveBeenCalledWith(
      TEST_GATEWAY_PAYMENT_ID,
    );
  });

  it("should persist successful payment details", async () => {
    const order = await createLinkedOrder();

    const response = await verify(String(order._id));

    expect(response.status).toBe(200);

    const updated = await Order.findById(order._id);

    expect(updated?.paymentStatus).toBe("paid");
    expect(updated?.status).toBe("confirmed");

    expect(updated?.razorpayPaymentId)
      .toBe(TEST_GATEWAY_PAYMENT_ID);

    expect(updated?.totalAmount).toBe(225);
  });

  it("should append confirmed status to order history", async () => {
    const order = await createLinkedOrder();

    await verify(String(order._id));

    const updated = await Order.findById(order._id);

    expect(
      updated?.statusHistory.map((entry) => entry.status),
    ).toEqual([
      "pending",
      "confirmed",
    ]);

    expect(updated?.statusHistory[1].updatedAt)
      .toBeInstanceOf(Date);
  });

  it("should publish payment confirmation events", async () => {
    const order = await createLinkedOrder();

    const response = await verify(String(order._id));

    expect(response.status).toBe(200);

    expect(publishOrderCreated).toHaveBeenCalledTimes(1);
    expect(publishOrderStatus).toHaveBeenCalledTimes(1);
  });

  it("should preserve payment when event publishing fails", async () => {
    const order = await createLinkedOrder();

    vi.mocked(publishOrderCreated).mockRejectedValueOnce(
      new Error("Notification unavailable"),
    );

    vi.mocked(publishOrderStatus).mockRejectedValueOnce(
      new Error("Socket unavailable"),
    );

    const response = await verify(String(order._id));

    expect(response.status).toBe(200);

    const updated = await Order.findById(order._id);

    expect(updated?.paymentStatus).toBe("paid");
    expect(updated?.status).toBe("confirmed");

    expect(publishOrderStatus).toHaveBeenCalledTimes(1);
  });
});

describe("Payment signature validation", () => {
  it("should reject an incorrect signature", async () => {
    const order = await createLinkedOrder();

    const response = await verify(String(order._id), {
      razorpay_signature: "0".repeat(64),
    });

    expect(response.status).toBe(400);
    expect(gateway.fetch).not.toHaveBeenCalled();

    const updated = await Order.findById(order._id);

    expect(updated?.paymentStatus).toBe("pending");
  });

  it.each([
    "",
    "invalid-signature",
    "a".repeat(63),
    "a".repeat(65),
    "z".repeat(64),
  ])(
    "should reject malformed signature %s",
    async (razorpay_signature) => {
      const order = await createLinkedOrder();

      const response = await verify(String(order._id), {
        razorpay_signature,
      });

      expect(response.status).toBe(400);
      expect(gateway.fetch).not.toHaveBeenCalled();
    },
  );

  it("should reject a mismatched gateway order ID", async () => {
    const order = await createLinkedOrder();

    const response = await verify(
      String(order._id),
      createVerificationPayload(
        String(order._id),
        "order_Other123",
      ),
    );

    expect(response.status).toBe(404);
    expect(gateway.fetch).not.toHaveBeenCalled();
  });

  it("should reject a modified payment ID", async () => {
    const order = await createLinkedOrder();

    const response = await verify(String(order._id), {
      razorpay_payment_id: "pay_Modified123",
    });

    expect(response.status).toBe(400);
    expect(gateway.fetch).not.toHaveBeenCalled();
  });
});

describe("Gateway payment validation", () => {
  it.each([
    { status: "authorized" },
    { status: "failed" },
    { status: "refunded" },
    { amount: 100 },
    { amount: 22501 },
    { currency: "USD" },
    { order_id: "order_Other123" },
    { id: "pay_Other123" },
  ])(
    "should reject invalid captured payment %j",
    async (overrides) => {
      const order = await createLinkedOrder();

      gateway.fetch.mockResolvedValue(
        createCapturedPayment(overrides),
      );

      const response = await verify(String(order._id));

      expect(response.status).toBe(409);

      const updated = await Order.findById(order._id);

      expect(updated?.paymentStatus).toBe("pending");
      expect(updated?.status).toBe("pending");

      expect(publishOrderCreated).not.toHaveBeenCalled();
      expect(publishOrderStatus).not.toHaveBeenCalled();
    },
  );

  it("should handle Razorpay API errors", async () => {
    const order = await createLinkedOrder();

    gateway.fetch.mockRejectedValueOnce(
      new Error("Gateway unavailable"),
    );

    const response = await verify(String(order._id));

    expect(response.status).toBe(500);

    const updated = await Order.findById(order._id);

    expect(updated?.paymentStatus).toBe("pending");
    expect(updated?.razorpayPaymentId).toBeUndefined();
  });

  it("should reject an invalid stored payment amount", async () => {
    const order = await createLinkedOrder({
      totalAmount: 0.5,
    });

    const response = await verify(String(order._id));

    expect(response.status).toBe(409);
    expect(gateway.fetch).not.toHaveBeenCalled();
  });
});

describe("Payment ownership and order state", () => {
  it("should reject another customer's payment verification", async () => {
    const order = await createLinkedOrder();

    const otherCustomer =
      await createAuthenticatedUser("customer");

    const response = await verify(
      String(order._id),
      {},
      otherCustomer.cookie,
    );

    expect(response.status).toBe(404);
    expect(gateway.fetch).not.toHaveBeenCalled();
  });

  it("should reject unlinked payment orders", async () => {
    const order = await createOnlineOrder(fixture);

    const response = await verify(String(order._id));

    expect(response.status).toBe(404);
  });

  it("should reject COD payment verification", async () => {
    const order = await createLinkedOrder({
      paymentMethod: "COD",
    });

    const response = await verify(String(order._id));

    expect(response.status).toBe(404);
  });

  it.each(["cancelled", "confirmed", "delivered"] as const)(
    "should reject verification for %s orders",
    async (status) => {
      const order = await createLinkedOrder({
        status,
      });

      const response = await verify(String(order._id));

      expect(response.status).toBe(409);
      expect(gateway.fetch).not.toHaveBeenCalled();
    },
  );

  it.each(["failed", "refunded"] as const)(
    "should reject verification with payment status %s",
    async (paymentStatus) => {
      const order = await createLinkedOrder({
        paymentStatus,
      });

      const response = await verify(String(order._id));

      expect(response.status).toBe(409);
    },
  );
});

describe("Idempotent payment verification", () => {
  it("should safely verify the same payment twice", async () => {
    const order = await createLinkedOrder();

    const first = await verify(String(order._id));
    const second = await verify(String(order._id));

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);

    expect(second.body.message)
      .toBe("Payment already verified.");

    expect(gateway.fetch).toHaveBeenCalledTimes(1);

    expect(publishOrderCreated).toHaveBeenCalledTimes(1);
    expect(publishOrderStatus).toHaveBeenCalledTimes(1);

    const updated = await Order.findById(order._id);

    expect(updated?.statusHistory).toHaveLength(2);
  });

  it("should reject a different payment for a paid order", async () => {
    const order = await createLinkedOrder({
      paymentStatus: "paid",
      status: "confirmed",
      razorpayPaymentId: TEST_GATEWAY_PAYMENT_ID,
    });

    const response = await verify(
      String(order._id),
      createVerificationPayload(
        String(order._id),
        TEST_GATEWAY_ORDER_ID,
        "pay_Another123",
      ),
    );

    expect(response.status).toBe(409);
    expect(gateway.fetch).not.toHaveBeenCalled();

    const updated = await Order.findById(order._id);

    expect(updated?.razorpayPaymentId)
      .toBe(TEST_GATEWAY_PAYMENT_ID);
  });
});
