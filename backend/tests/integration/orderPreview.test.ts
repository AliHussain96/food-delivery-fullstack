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
  createTestAddress,
} from "../setup/orderHelpers";

const BASE_URL = "/api/orders/preview";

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

  const customer =
    await createAuthenticatedUser("customer");

  customerId = customer.userId;
  cookie = customer.cookie;

  fixture = await createCheckoutFixture();
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await clearTestDB();
});

afterAll(async () => {
  await disconnectTestDB();
});

function previewPayload(
  overrides: Record<string, unknown> = {},
) {
  return {
    items: [
      {
        menuItemId: fixture.firstItemId,
        quantity: 1,
      },
    ],
    city: "Udaipur",
    area: "Hiran Magri",
    ...overrides,
  };
}

function submitPreview(
  overrides: Record<string, unknown> = {},
) {
  return request(app)
    .post(BASE_URL)
    .set("Cookie", cookie)
    .set("Origin", TEST_ORIGIN)
    .send(previewPayload(overrides));
}

// ======================================
// PRICE CALCULATION
// ======================================

describe("Order price preview", () => {
  it("should return correct pricing", async () => {
    const response = await submitPreview();

    expect(response.status).toBe(200);

    expect(response.body).toMatchObject({
      success: true,
      data: {
        subtotal: 200,
        deliveryFee: 25,
        taxAmount: 0,
        totalAmount: 225,
      },
    });
  });

  it("should not create an order", async () => {
    const response = await submitPreview();

    expect(response.status).toBe(200);
    expect(await Order.countDocuments()).toBe(0);
  });

  it("should calculate multiple menu items", async () => {
    const response = await submitPreview({
      items: [
        {
          menuItemId: fixture.firstItemId,
          quantity: 1,
        },
        {
          menuItemId: fixture.secondItemId,
          quantity: 1,
        },
      ],
    });

    expect(response.status).toBe(200);

    expect(response.body.data).toEqual({
      subtotal: 350,
      deliveryFee: 25,
      taxAmount: 0,
      totalAmount: 375,
    });
  });

  it("should apply free delivery", async () => {
    const response = await submitPreview({
      items: [
        {
          menuItemId: fixture.firstItemId,
          quantity: 3,
        },
      ],
    });

    expect(response.status).toBe(200);

    expect(response.body.data).toEqual({
      subtotal: 600,
      deliveryFee: 0,
      taxAmount: 0,
      totalAmount: 600,
    });
  });

  it("should apply delivery fee below 200", async () => {
    const response = await submitPreview({
      items: [
        {
          menuItemId: fixture.secondItemId,
          quantity: 1,
        },
      ],
    });

    expect(response.status).toBe(200);

    expect(response.body.data).toEqual({
      subtotal: 150,
      deliveryFee: 40,
      taxAmount: 0,
      totalAmount: 190,
    });
  });

  it("should apply configured tax", async () => {
    vi.stubEnv("FOOD_TAX_RATE", "0.05");

    const response = await submitPreview();

    expect(response.status).toBe(200);

    expect(response.body.data).toEqual({
      subtotal: 200,
      deliveryFee: 25,
      taxAmount: 10,
      totalAmount: 235,
    });
  });

  it("should combine duplicate menu items", async () => {
    const response = await submitPreview({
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

    expect(response.status).toBe(200);
    expect(response.body.data.subtotal).toBe(600);
  });

  it("should ignore client-controlled prices", async () => {
    const response = await submitPreview({
      subtotal: 1,
      deliveryFee: 0,
      taxAmount: 0,
      totalAmount: 1,
      items: [
        {
          menuItemId: fixture.firstItemId,
          quantity: 2,
          price: 1,
        },
      ],
    });

    expect(response.status).toBe(200);

    expect(response.body.data).toEqual({
      subtotal: 400,
      deliveryFee: 25,
      taxAmount: 0,
      totalAmount: 425,
    });
  });

  it("should use the latest database price", async () => {
    await MenuItem.findByIdAndUpdate(
      fixture.firstItemId,
      { price: 350 },
    );

    const response = await submitPreview();

    expect(response.status).toBe(200);
    expect(response.body.data.subtotal).toBe(350);
    expect(response.body.data.totalAmount).toBe(375);
  });
});

// ======================================
// CART VALIDATION
// ======================================

describe("Price preview cart validation", () => {
  it("should reject an empty cart", async () => {
    const response = await submitPreview({
      items: [],
    });

    expect(response.status).toBe(400);
  });

  it.each([0, -1, 101, 1.5, "2"])(
    "should reject invalid quantity %s",
    async (quantity) => {
      const response = await submitPreview({
        items: [
          {
            menuItemId: fixture.firstItemId,
            quantity,
          },
        ],
      });

      expect(response.status).toBe(400);
    },
  );

  it("should reject invalid menu item IDs", async () => {
    const response = await submitPreview({
      items: [
        {
          menuItemId: "invalid-id",
          quantity: 1,
        },
      ],
    });

    expect(response.status).toBe(400);
  });

  it("should reject excessive duplicate quantities", async () => {
    const response = await submitPreview({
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
  });

  it("should reject unavailable menu items", async () => {
    await MenuItem.findByIdAndUpdate(
      fixture.firstItemId,
      { isAvailable: false },
    );

    const response = await submitPreview();

    expect(response.status).toBe(400);
  });

  it("should reject nonexistent menu items", async () => {
    const response = await submitPreview({
      items: [
        {
          menuItemId:
            new mongoose.Types.ObjectId().toString(),
          quantity: 1,
        },
      ],
    });

    expect(response.status).toBe(400);
  });

  it("should reject mixed restaurant carts", async () => {
    const other = await createCheckoutFixture();

    const response = await submitPreview({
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
  });

  it("should reject deleted restaurants", async () => {
    await Restaurant.findByIdAndDelete(
      fixture.restaurantId,
    );

    const response = await submitPreview();

    expect(response.status).toBe(404);
  });
});

// ======================================
// DELIVERY LOCATION
// ======================================

describe("Price preview delivery validation", () => {
  it.each([
    { city: "Jaipur" },
    { area: "Unknown Area" },
  ])(
    "should reject unsupported location %j",
    async (location) => {
      const response =
        await submitPreview(location);

      expect(response.status).toBe(422);
    },
  );

  it("should normalize delivery locations", async () => {
    const response = await submitPreview({
      city: " UDAIPUR ",
      area: " HIRAN   MAGRI ",
    });

    expect(response.status).toBe(200);
  });

  it.each([
    { city: undefined },
    { area: undefined },
    { city: " " },
    { area: " " },
  ])(
    "should reject missing location %j",
    async (location) => {
      const response =
        await submitPreview(location);

      expect(response.status).toBe(400);
    },
  );

  it("should reject restaurants without delivery areas", async () => {
    await Restaurant.findByIdAndUpdate(
      fixture.restaurantId,
      { deliveryAreas: [] },
    );

    const response = await submitPreview();

    expect(response.status).toBe(422);
  });
});

// ======================================
// SAVED ADDRESS
// ======================================

describe("Price preview saved address", () => {
  it("should accept an owned saved address", async () => {
    const address =
      await createTestAddress(customerId);

    const response = await submitPreview({
      addressId: String(address._id),
      city: undefined,
      area: undefined,
    });

    expect(response.status).toBe(200);
    expect(response.body.data.totalAmount).toBe(225);
  });

  it("should prioritize saved address", async () => {
    const address =
      await createTestAddress(customerId);

    const response = await submitPreview({
      addressId: String(address._id),
      city: "Jaipur",
      area: "Unknown Area",
    });

    expect(response.status).toBe(200);
  });

  it("should reject another customer's address", async () => {
    const other =
      await createAuthenticatedUser("customer");

    const address =
      await createTestAddress(other.userId);

    const response = await submitPreview({
      addressId: String(address._id),
    });

    expect(response.status).toBe(404);
  });

  it("should reject nonexistent saved addresses", async () => {
    const response = await submitPreview({
      addressId:
        new mongoose.Types.ObjectId().toString(),
    });

    expect(response.status).toBe(404);
  });

  it("should reject invalid address IDs", async () => {
    const response = await submitPreview({
      addressId: "invalid-id",
    });

    expect(response.status).toBe(400);
  });

  it("should reject unsupported saved address locations", async () => {
    const address = await createTestAddress(
      customerId,
      { city: "Jaipur" },
    );

    const response = await submitPreview({
      addressId: String(address._id),
    });

    expect(response.status).toBe(422);
  });
});

// ======================================
// AUTHORIZATION
// ======================================

describe("Price preview security", () => {
  it("should reject unauthenticated requests", async () => {
    const response = await request(app)
      .post(BASE_URL)
      .set("Origin", TEST_ORIGIN)
      .send(previewPayload());

    expect(response.status).toBe(401);
  });

  it.each([
    "admin",
    "restaurant_owner",
    "delivery_partner",
  ] as const)(
    "should reject requests from %s",
    async (role) => {
      const user =
        await createAuthenticatedUser(role);

      const response = await request(app)
        .post(BASE_URL)
        .set("Cookie", user.cookie)
        .set("Origin", TEST_ORIGIN)
        .send(previewPayload());

      expect(response.status).toBe(403);
    },
  );

  it("should reject missing origin", async () => {
    const response = await request(app)
      .post(BASE_URL)
      .set("Cookie", cookie)
      .send(previewPayload());

    expect(response.status).toBe(403);
  });

  it("should reject untrusted origin", async () => {
    const response = await request(app)
      .post(BASE_URL)
      .set("Cookie", cookie)
      .set("Origin", "https://untrusted.example")
      .send(previewPayload());

    expect(response.status).toBe(403);
  });

  it.each(["invalid", "-0.01", "1.01"])(
    "should reject invalid tax configuration %s",
    async (taxRate) => {
      vi.stubEnv("FOOD_TAX_RATE", taxRate);

      const response = await submitPreview();

      expect(response.status).toBe(500);

      expect(response.body.message).toBe(
        "Pricing configuration unavailable.",
      );
    },
  );
});
