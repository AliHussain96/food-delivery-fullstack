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

vi.mock("../../src/services/orderEventService", () => ({
  publishOrderCreated: vi.fn().mockResolvedValue(undefined),
  publishOrderStatus: vi.fn().mockResolvedValue(undefined),
  publishDeliveryAssignment: vi.fn().mockResolvedValue(undefined),
}));

let customerId: string;
let cookie: string;

let fixture: Awaited<
  ReturnType<typeof createCheckoutFixture>
>;

beforeAll(async () => {
  await connectTestDB();
  await User.init();
  await Order.init();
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

function preview(
  overrides: Record<string, unknown> = {},
) {
  return request(app)
    .post("/api/orders/preview")
    .set("Cookie", cookie)
    .set("Origin", TEST_ORIGIN)
    .send({
      items: [
        {
          menuItemId: fixture.firstItemId,
          quantity: 1,
        },
      ],
      city: "Udaipur",
      area: "Hiran Magri",
      ...overrides,
    });
}

function checkout(
  overrides: Record<string, unknown> = {},
) {
  return request(app)
    .post("/api/orders")
    .set("Cookie", cookie)
    .set("Origin", TEST_ORIGIN)
    .send(
      createOrderPayload(
        fixture.firstItemId,
        overrides,
      ),
    );
}

describe("Checkout pricing consistency", () => {
  it.each([1, 2, 3])(
    "should match preview pricing for quantity %s",
    async (quantity) => {
      const items = [
        {
          menuItemId: fixture.firstItemId,
          quantity,
        },
      ];

      const quote = await preview({ items });
      const order = await checkout({ items });

      expect(quote.status).toBe(200);
      expect(order.status).toBe(201);

      expect(order.body.data).toMatchObject(
        quote.body.data,
      );
    },
  );

  it("should match pricing with configured tax", async () => {
    vi.stubEnv("FOOD_TAX_RATE", "0.05");

    const quote = await preview();
    const order = await checkout();

    expect(quote.status).toBe(200);
    expect(order.status).toBe(201);

    expect(order.body.data).toMatchObject(
      quote.body.data,
    );
  });

  it("should match pricing using saved addresses", async () => {
    const address =
      await createTestAddress(customerId);

    const addressId = String(address._id);

    const quote = await preview({ addressId });
    const order = await checkout({ addressId });

    expect(quote.status).toBe(200);
    expect(order.status).toBe(201);

    expect(order.body.data).toMatchObject(
      quote.body.data,
    );
  });

  it("should recalculate pricing if menu price changes", async () => {
    const quote = await preview();

    expect(quote.status).toBe(200);
    expect(quote.body.data.totalAmount).toBe(225);

    await MenuItem.findByIdAndUpdate(
      fixture.firstItemId,
      { price: 300 },
    );

    const order = await checkout();

    expect(order.status).toBe(201);
    expect(order.body.data.subtotal).toBe(300);
    expect(order.body.data.totalAmount).toBe(325);
  });

  it("should reject checkout if an item becomes unavailable", async () => {
    const quote = await preview();

    expect(quote.status).toBe(200);

    await MenuItem.findByIdAndUpdate(
      fixture.firstItemId,
      { isAvailable: false },
    );

    const order = await checkout();

    expect(order.status).toBe(400);
    expect(await Order.countDocuments()).toBe(0);
  });

  it("should not persist multiple price previews", async () => {
    const first = await preview();
    const second = await preview();

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);

    expect(await Order.countDocuments()).toBe(0);
  });
});
