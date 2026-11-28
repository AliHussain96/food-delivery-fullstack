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
import Address from "../../src/models/Address";
import Restaurant from "../../src/models/Restaurant";
import MenuItem from "../../src/models/MenuItem";

import {
  connectTestDB,
  clearTestDB,
  disconnectTestDB,
} from "../setup/database";

import {
  createAuthenticatedUser,
  TEST_ORIGIN,
} from "../setup/authHelpers";

import {
  createCheckoutFixture,
  createOrderPayload,
  createTestAddress,
} from "../setup/orderHelpers";

import {
  publishOrderCreated,
} from "../../src/services/orderEventService";

// Isolate notification and socket side effects.
vi.mock("../../src/services/orderEventService", () => ({
  publishOrderCreated: vi.fn().mockResolvedValue(undefined),
  publishOrderStatus: vi.fn().mockResolvedValue(undefined),
  publishDeliveryAssignment: vi.fn().mockResolvedValue(undefined),
}));

const BASE_URL = "/api/orders";

let customerId: string;
let cookie: string;

let fixture: Awaited<
  ReturnType<typeof createCheckoutFixture>
>;

beforeAll(async () => {
  await connectTestDB();

  await Promise.all([
    User.init(),
    Order.init(),
    Address.init(),
    Restaurant.init(),
    MenuItem.init(),
  ]);
});

beforeEach(async () => {
  vi.stubEnv("FOOD_TAX_RATE", "0");

  const customer = await createAuthenticatedUser(
    "customer",
  );

  customerId = customer.userId;
  cookie = customer.cookie;

  fixture = await createCheckoutFixture();
});

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();

  await clearTestDB();
});

afterAll(async () => {
  await disconnectTestDB();
});

function submitOrder(
  overrides: Record<string, unknown> = {},
) {
  return request(app)
    .post(BASE_URL)
    .set("Cookie", cookie)
    .set("Origin", TEST_ORIGIN)
    .send(
      createOrderPayload(
        fixture.firstItemId,
        overrides,
      ),
    );
}

// ======================================
// SUCCESSFUL CHECKOUT
// ======================================

describe("Order creation", () => {
  it("should create a valid COD order", async () => {
    const response = await submitOrder();

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);

    expect(response.body.data).toMatchObject({
      userId: customerId,
      restaurantId: fixture.restaurantId,
      subtotal: 200,
      deliveryFee: 25,
      taxAmount: 0,
      totalAmount: 225,
      paymentMethod: "COD",
      paymentStatus: "pending",
      status: "pending",
    });

    const order = await Order.findById(
      response.body.data._id,
    );

    expect(order).not.toBeNull();
    expect(await Order.countDocuments()).toBe(1);
  });

  it("should initialize order status history", async () => {
    const response = await submitOrder();

    expect(response.status).toBe(201);

    expect(response.body.data.statusHistory).toHaveLength(1);

    expect(
      response.body.data.statusHistory[0],
    ).toMatchObject({
      status: "pending",
      updatedBy: customerId,
    });
  });

  it("should publish COD order creation", async () => {
    const response = await submitOrder();

    expect(response.status).toBe(201);

    expect(publishOrderCreated).toHaveBeenCalledTimes(1);
  });

  it("should create a pending Razorpay order", async () => {
    const response = await submitOrder({
      paymentMethod: "RAZORPAY",
    });

    expect(response.status).toBe(201);

    expect(response.body.data).toMatchObject({
      paymentMethod: "RAZORPAY",
      paymentStatus: "pending",
      status: "pending",
    });

    expect(publishOrderCreated).not.toHaveBeenCalled();
  });

  it("should calculate multiple menu items", async () => {
    const response = await submitOrder({
      items: [
        {
          menuItemId: fixture.firstItemId,
          quantity: 2,
        },
        {
          menuItemId: fixture.secondItemId,
          quantity: 1,
        },
      ],
    });

    expect(response.status).toBe(201);

    expect(response.body.data).toMatchObject({
      subtotal: 550,
      deliveryFee: 0,
      totalAmount: 550,
    });

    expect(response.body.data.items).toHaveLength(2);
  });

  it("should combine duplicate menu items", async () => {
    const response = await submitOrder({
      items: [
        {
          menuItemId: fixture.firstItemId,
          quantity: 1,
        },
        {
          menuItemId: fixture.firstItemId,
          quantity: 2,
        },
      ],
    });

    expect(response.status).toBe(201);

    expect(response.body.data.items).toHaveLength(1);

    expect(response.body.data.items[0].quantity).toBe(3);
    expect(response.body.data.subtotal).toBe(600);
  });

  it("should ignore client-controlled prices and status", async () => {
    const response = await submitOrder({
      subtotal: 1,
      totalAmount: 1,
      deliveryFee: 0,
      taxAmount: 0,
      paymentStatus: "paid",
      status: "delivered",
      userId: new mongoose.Types.ObjectId().toString(),
      items: [
        {
          menuItemId: fixture.firstItemId,
          quantity: 2,
          price: 1,
          name: "Fake Name",
        },
      ],
    });

    expect(response.status).toBe(201);

    expect(response.body.data).toMatchObject({
      userId: customerId,
      subtotal: 400,
      deliveryFee: 25,
      totalAmount: 425,
      paymentStatus: "pending",
      status: "pending",
    });

    expect(response.body.data.items[0]).toMatchObject({
      name: "Paneer Tikka",
      price: 200,
      quantity: 2,
    });
  });

  it("should use the latest database price", async () => {
    await MenuItem.findByIdAndUpdate(
      fixture.firstItemId,
      { price: 275 },
    );

    const response = await submitOrder();

    expect(response.status).toBe(201);
    expect(response.body.data.subtotal).toBe(275);
    expect(response.body.data.totalAmount).toBe(300);
  });

  it("should apply configured tax", async () => {
    vi.stubEnv("FOOD_TAX_RATE", "0.05");

    const response = await submitOrder();

    expect(response.status).toBe(201);

    expect(response.body.data).toMatchObject({
      subtotal: 200,
      deliveryFee: 25,
      taxAmount: 10,
      totalAmount: 235,
    });
  });
});

// ======================================
// CART VALIDATION
// ======================================

describe("Checkout cart validation", () => {
  it("should reject an empty cart", async () => {
    const response = await submitOrder({
      items: [],
    });

    expect(response.status).toBe(400);
    expect(await Order.countDocuments()).toBe(0);
  });

  it.each([0, -1, 101, 1.5, "2"])(
    "should reject invalid quantity %s",
    async (quantity) => {
      const response = await submitOrder({
        items: [
          {
            menuItemId: fixture.firstItemId,
            quantity,
          },
        ],
      });

      expect(response.status).toBe(400);
      expect(await Order.countDocuments()).toBe(0);
    },
  );

  it("should reject excessive combined quantities", async () => {
    const response = await submitOrder({
      items: [
        {
          menuItemId: fixture.firstItemId,
          quantity: 60,
        },
        {
          menuItemId: fixture.firstItemId,
          quantity: 50,
        },
      ],
    });

    expect(response.status).toBe(400);
    expect(await Order.countDocuments()).toBe(0);
  });

  it("should reject unavailable menu items", async () => {
    await MenuItem.findByIdAndUpdate(
      fixture.firstItemId,
      { isAvailable: false },
    );

    const response = await submitOrder();

    expect(response.status).toBe(400);
    expect(await Order.countDocuments()).toBe(0);
  });

  it("should reject nonexistent menu items", async () => {
    const response = await submitOrder({
      items: [
        {
          menuItemId: new mongoose.Types.ObjectId().toString(),
          quantity: 1,
        },
      ],
    });

    expect(response.status).toBe(400);
    expect(await Order.countDocuments()).toBe(0);
  });

  it("should reject mixed restaurant orders", async () => {
    const other = await createCheckoutFixture();

    const response = await submitOrder({
      items: [
        {
          menuItemId: fixture.firstItemId,
          quantity: 1,
        },
        {
          menuItemId: other.firstItemId,
          quantity: 1,
        },
      ],
    });

    expect(response.status).toBe(400);
    expect(await Order.countDocuments()).toBe(0);
  });

  it("should reject orders for deleted restaurants", async () => {
    await Restaurant.findByIdAndDelete(
      fixture.restaurantId,
    );

    const response = await submitOrder();

    expect(response.status).toBe(404);
    expect(await Order.countDocuments()).toBe(0);
  });
});

// ======================================
// DELIVERY VALIDATION
// ======================================

describe("Checkout delivery validation", () => {
  it("should reject unsupported cities", async () => {
    const response = await submitOrder({
      city: "Jaipur",
    });

    expect(response.status).toBe(422);
    expect(await Order.countDocuments()).toBe(0);
  });

  it("should reject unsupported areas", async () => {
    const response = await submitOrder({
      area: "Unknown Area",
    });

    expect(response.status).toBe(422);
    expect(await Order.countDocuments()).toBe(0);
  });

  it("should accept normalized delivery locations", async () => {
    const response = await submitOrder({
      city: " UDAIPUR ",
      area: " HIRAN   MAGRI ",
    });

    expect(response.status).toBe(201);
  });

  it("should reject restaurants without delivery areas", async () => {
    await Restaurant.findByIdAndUpdate(
      fixture.restaurantId,
      { deliveryAreas: [] },
    );

    const response = await submitOrder();

    expect(response.status).toBe(422);
    expect(await Order.countDocuments()).toBe(0);
  });

  it("should use an owned saved address", async () => {
    const address = await createTestAddress(customerId);

    const response = await submitOrder({
      addressId: String(address._id),
      customerName: undefined,
      phone: undefined,
      address: undefined,
      city: undefined,
      area: undefined,
    });

    expect(response.status).toBe(201);

    expect(response.body.data.customerName)
      .toBe("Saved Address Customer");

    expect(response.body.data.address).toBe(
      "456 Test Street, Hiran Magri, Udaipur, Rajasthan, 313001",
    );
  });

  it("should prioritize saved address over manual details", async () => {
    const address = await createTestAddress(customerId);

    const response = await submitOrder({
      addressId: String(address._id),
      customerName: "Fake Customer",
      city: "Jaipur",
      area: "Unknown Area",
    });

    expect(response.status).toBe(201);

    expect(response.body.data.customerName)
      .toBe("Saved Address Customer");
  });

  it("should reject another customer's saved address", async () => {
    const other = await createAuthenticatedUser("customer");

    const address = await createTestAddress(other.userId);

    const response = await submitOrder({
      addressId: String(address._id),
    });

    expect(response.status).toBe(404);
    expect(await Order.countDocuments()).toBe(0);
  });

  it("should reject nonexistent saved addresses", async () => {
    const response = await submitOrder({
      addressId: new mongoose.Types.ObjectId().toString(),
    });

    expect(response.status).toBe(404);
    expect(await Order.countDocuments()).toBe(0);
  });

  it("should reject unsupported saved address locations", async () => {
    const address = await createTestAddress(
      customerId,
      { city: "Jaipur" },
    );

    const response = await submitOrder({
      addressId: String(address._id),
    });

    expect(response.status).toBe(422);
    expect(await Order.countDocuments()).toBe(0);
  });
});

// ======================================
// AUTHORIZATION AND CONFIGURATION
// ======================================

describe("Checkout security", () => {
  it("should reject unauthenticated checkout", async () => {
    const response = await request(app)
      .post(BASE_URL)
      .set("Origin", TEST_ORIGIN)
      .send(createOrderPayload(fixture.firstItemId));

    expect(response.status).toBe(401);
    expect(await Order.countDocuments()).toBe(0);
  });

  it.each([
    "admin",
    "restaurant_owner",
    "delivery_partner",
  ] as const)(
    "should reject checkout by %s",
    async (role) => {
      const user = await createAuthenticatedUser(role);

      const response = await request(app)
        .post(BASE_URL)
        .set("Cookie", user.cookie)
        .set("Origin", TEST_ORIGIN)
        .send(createOrderPayload(fixture.firstItemId));

      expect(response.status).toBe(403);
      expect(await Order.countDocuments()).toBe(0);
    },
  );

  it("should reject checkout without a trusted origin", async () => {
    const response = await request(app)
      .post(BASE_URL)
      .set("Cookie", cookie)
      .send(createOrderPayload(fixture.firstItemId));

    expect(response.status).toBe(403);
    expect(await Order.countDocuments()).toBe(0);
  });

  it.each(["invalid", "-0.01", "1.01"])(
    "should reject invalid tax configuration %s",
    async (taxRate) => {
      vi.stubEnv("FOOD_TAX_RATE", taxRate);

      const response = await submitOrder();

      expect(response.status).toBe(500);
      expect(await Order.countDocuments()).toBe(0);
    },
  );
});
