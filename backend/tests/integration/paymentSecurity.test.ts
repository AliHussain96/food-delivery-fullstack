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

import {
  TEST_ORIGIN,
  createAuthenticatedUser,
} from "../setup/authHelpers";

import {
  createPaymentFixture,
  createOnlineOrder,
  createVerificationPayload,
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

const CREATE_URL = "/api/payments/create-order";
const VERIFY_URL = "/api/payments/verify";

let fixture: PaymentFixture;
let orderId: string;

beforeAll(async () => {
  await connectTestDB();
  await User.init();
  await Order.init();
});

beforeEach(async () => {
  gateway.create.mockReset();
  gateway.fetch.mockReset();

  fixture = await createPaymentFixture();

  const order = await createOnlineOrder(fixture, {
    razorpayOrderId: TEST_GATEWAY_ORDER_ID,
  });

  orderId = String(order._id);
});

afterEach(async () => {
  vi.clearAllMocks();
  await clearTestDB();
});

afterAll(async () => {
  await disconnectTestDB();
});

function getPayload(url: string) {
  return url === CREATE_URL
    ? { orderId }
    : createVerificationPayload(orderId);
}

// ======================================
// AUTHENTICATION
// ======================================

describe("Payment API authentication", () => {
  it.each([CREATE_URL, VERIFY_URL])(
    "should reject unauthenticated requests to %s",
    async (url) => {
      const response = await request(app)
        .post(url)
        .set("Origin", TEST_ORIGIN)
        .send(getPayload(url));

      expect(response.status).toBe(401);

      expect(gateway.create).not.toHaveBeenCalled();
      expect(gateway.fetch).not.toHaveBeenCalled();
    },
  );

  it.each([CREATE_URL, VERIFY_URL])(
    "should reject invalid authentication cookies at %s",
    async (url) => {
      const response = await request(app)
        .post(url)
        .set("Origin", TEST_ORIGIN)
        .set("Cookie", "foodnest_token=invalid-token")
        .send(getPayload(url));

      expect(response.status).toBe(401);
    },
  );
});

// ======================================
// ROLE-BASED AUTHORIZATION
// ======================================

describe("Payment API authorization", () => {
  it.each([
    ["admin", CREATE_URL],
    ["admin", VERIFY_URL],

    ["restaurant_owner", CREATE_URL],
    ["restaurant_owner", VERIFY_URL],

    ["delivery_partner", CREATE_URL],
    ["delivery_partner", VERIFY_URL],
  ] as const)(
    "should reject %s access to %s",
    async (role, url) => {
      const user = await createAuthenticatedUser(role);

      const response = await request(app)
        .post(url)
        .set("Origin", TEST_ORIGIN)
        .set("Cookie", user.cookie)
        .send(getPayload(url));

      expect(response.status).toBe(403);

      expect(gateway.create).not.toHaveBeenCalled();
      expect(gateway.fetch).not.toHaveBeenCalled();
    },
  );
});

// ======================================
// CSRF PROTECTION
// ======================================

describe("Payment API CSRF protection", () => {
  it.each([CREATE_URL, VERIFY_URL])(
    "should reject missing origin at %s",
    async (url) => {
      const response = await request(app)
        .post(url)
        .set("Cookie", fixture.customer.cookie)
        .send(getPayload(url));

      expect(response.status).toBe(403);
    },
  );

  it.each([CREATE_URL, VERIFY_URL])(
    "should reject untrusted origin at %s",
    async (url) => {
      const response = await request(app)
        .post(url)
        .set("Cookie", fixture.customer.cookie)
        .set("Origin", "https://untrusted.example.com")
        .send(getPayload(url));

      expect(response.status).toBe(403);
    },
  );

  it.each([CREATE_URL, VERIFY_URL])(
    "should reject null origin at %s",
    async (url) => {
      const response = await request(app)
        .post(url)
        .set("Cookie", fixture.customer.cookie)
        .set("Origin", "null")
        .send(getPayload(url));

      expect(response.status).toBe(403);
    },
  );
});

// ======================================
// PAYMENT INPUT VALIDATION
// ======================================

describe("Payment request validation", () => {
  it.each([
    { amount: 1 },
    { currency: "USD" },
    { paymentStatus: "paid" },
    { status: "confirmed" },
    { userId: "507f1f77bcf86cd799439011" },
  ])(
    "should reject unexpected creation fields %j",
    async (extraFields) => {
      const response = await request(app)
        .post(CREATE_URL)
        .set("Cookie", fixture.customer.cookie)
        .set("Origin", TEST_ORIGIN)
        .send({
          orderId,
          ...extraFields,
        });

      expect(response.status).toBe(400);
      expect(gateway.create).not.toHaveBeenCalled();
    },
  );

  it.each([
    { amount: 1 },
    { paymentStatus: "paid" },
    { status: "confirmed" },
    { paymentCollected: true },
    { userId: "507f1f77bcf86cd799439011" },
  ])(
    "should reject unexpected verification fields %j",
    async (extraFields) => {
      const response = await request(app)
        .post(VERIFY_URL)
        .set("Cookie", fixture.customer.cookie)
        .set("Origin", TEST_ORIGIN)
        .send({
          ...createVerificationPayload(orderId),
          ...extraFields,
        });

      expect(response.status).toBe(400);
      expect(gateway.fetch).not.toHaveBeenCalled();
    },
  );

  it.each([
    "",
    null,
    123,
    "invalid-id",
    { $ne: null },
  ])(
    "should reject invalid order ID %j",
    async (invalidOrderId) => {
      const response = await request(app)
        .post(CREATE_URL)
        .set("Cookie", fixture.customer.cookie)
        .set("Origin", TEST_ORIGIN)
        .send({
          orderId: invalidOrderId,
        });

      expect(response.status).toBe(400);
    },
  );

  it.each([
    { razorpay_order_id: "invalid-order" },
    { razorpay_payment_id: "invalid-payment" },
    { razorpay_signature: "invalid-signature" },
    { razorpay_order_id: null },
    { razorpay_payment_id: 123 },
  ])(
    "should reject invalid verification details %j",
    async (overrides) => {
      const response = await request(app)
        .post(VERIFY_URL)
        .set("Cookie", fixture.customer.cookie)
        .set("Origin", TEST_ORIGIN)
        .send({
          ...createVerificationPayload(orderId),
          ...overrides,
        });

      expect(response.status).toBe(400);
      expect(gateway.fetch).not.toHaveBeenCalled();
    },
  );
});

// ======================================
// NOSQL INJECTION PROTECTION
// ======================================

describe("Payment NoSQL injection protection", () => {
  it("should reject order ID injection", async () => {
    const response = await request(app)
      .post(CREATE_URL)
      .set("Cookie", fixture.customer.cookie)
      .set("Origin", TEST_ORIGIN)
      .send({
        orderId: {
          $gt: "",
        },
      });

    expect(response.status).toBe(400);
  });

  it("should reject gateway order ID injection", async () => {
    const response = await request(app)
      .post(VERIFY_URL)
      .set("Cookie", fixture.customer.cookie)
      .set("Origin", TEST_ORIGIN)
      .send({
        ...createVerificationPayload(orderId),

        razorpay_order_id: {
          $ne: null,
        },
      });

    expect(response.status).toBe(400);
  });

  it("should reject gateway payment ID injection", async () => {
    const response = await request(app)
      .post(VERIFY_URL)
      .set("Cookie", fixture.customer.cookie)
      .set("Origin", TEST_ORIGIN)
      .send({
        ...createVerificationPayload(orderId),

        razorpay_payment_id: {
          $regex: ".*",
        },
      });

    expect(response.status).toBe(400);
  });
});

// ======================================
// PAYMENT RATE LIMITING
// ======================================

describe("Payment rate limiting", () => {
  it("should limit repeated payment initialization requests", async () => {
    for (let i = 0; i < 15; i++) {
      const response = await request(app)
        .post(CREATE_URL)
        .set("Cookie", fixture.customer.cookie)
        .set("Origin", TEST_ORIGIN)
        .send({ orderId });

      expect(response.status).toBe(200);
    }

    const blocked = await request(app)
      .post(CREATE_URL)
      .set("Cookie", fixture.customer.cookie)
      .set("Origin", TEST_ORIGIN)
      .send({ orderId });

    expect(blocked.status).toBe(429);
    expect(gateway.create).not.toHaveBeenCalled();
  });

  it("should limit repeated payment verification requests", async () => {
    const payload = {
      ...createVerificationPayload(orderId),

      razorpay_signature: "0".repeat(64),
    };

    for (let i = 0; i < 30; i++) {
      const response = await request(app)
        .post(VERIFY_URL)
        .set("Cookie", fixture.customer.cookie)
        .set("Origin", TEST_ORIGIN)
        .send(payload);

      expect(response.status).toBe(400);
    }

    const blocked = await request(app)
      .post(VERIFY_URL)
      .set("Cookie", fixture.customer.cookie)
      .set("Origin", TEST_ORIGIN)
      .send(payload);

    expect(blocked.status).toBe(429);
    expect(gateway.fetch).not.toHaveBeenCalled();
  });
});
