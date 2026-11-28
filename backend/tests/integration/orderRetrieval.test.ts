import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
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
  createAuthenticatedUser,
} from "../setup/authHelpers";

import {
  createCheckoutFixture,
  createTestOrder,
} from "../setup/orderHelpers";

const BASE_URL = "/api/orders";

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
  const customer =
    await createAuthenticatedUser("customer");

  customerId = customer.userId;
  cookie = customer.cookie;

  fixture = await createCheckoutFixture();
});

afterEach(async () => {
  await clearTestDB();
});

afterAll(async () => {
  await disconnectTestDB();
});

function makeOrder(
  userId = customerId,
) {
  return createTestOrder(
    userId,
    fixture.restaurantId,
    fixture.firstItemId,
  );
}

function getOrders(
  query: Record<string, unknown> = {},
) {
  return request(app)
    .get(BASE_URL)
    .set("Cookie", cookie)
    .query(query);
}

function getOrderById(id: string) {
  return request(app)
    .get(`${BASE_URL}/${id}`)
    .set("Cookie", cookie);
}

// ======================================
// CUSTOMER ORDER HISTORY
// ======================================

describe("Customer order history", () => {
  it("should return empty order history", async () => {
    const response = await getOrders();

    expect(response.status).toBe(200);

    expect(response.body).toEqual({
      success: true,
      count: 0,
      data: [],
    });
  });

  it("should return customer orders", async () => {
    await makeOrder();
    await makeOrder();

    const response = await getOrders();

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(2);

    for (const order of response.body.data) {
      expect(order.userId).toBe(customerId);
    }
  });

  it("should exclude other customer orders", async () => {
    const other =
      await createAuthenticatedUser("customer");

    await makeOrder();
    await makeOrder(other.userId);

    const response = await getOrders();

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(1);

    expect(response.body.data[0].userId)
      .toBe(customerId);
  });

  it("should ignore client-supplied user IDs", async () => {
    const other =
      await createAuthenticatedUser("customer");

    await makeOrder();
    await makeOrder(other.userId);

    const response = await getOrders({
      userId: other.userId,
    });

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(1);

    expect(response.body.data[0].userId)
      .toBe(customerId);
  });

  it("should return newest orders first", async () => {
    const older = await makeOrder();
    const newer = await makeOrder();

    await Order.collection.updateOne(
      { _id: older._id },
      {
        $set: {
          createdAt: new Date("2025-01-01"),
        },
      },
    );

    await Order.collection.updateOne(
      { _id: newer._id },
      {
        $set: {
          createdAt: new Date("2025-02-01"),
        },
      },
    );

    const response = await getOrders();

    expect(response.status).toBe(200);

    expect(response.body.data[0]._id)
      .toBe(String(newer._id));

    expect(response.body.data[1]._id)
      .toBe(String(older._id));
  });

  it("should preserve non-paginated response format", async () => {
    await makeOrder();

    const response = await getOrders();

    expect(response.status).toBe(200);
    expect(response.body).not.toHaveProperty("pagination");
  });
});

// ======================================
// PAGINATION
// ======================================

describe("Order history pagination", () => {
  it("should return first page", async () => {
    await makeOrder();
    await makeOrder();
    await makeOrder();

    const response = await getOrders({
      page: 1,
      limit: 2,
    });

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(2);

    expect(response.body.pagination).toEqual({
      page: 1,
      limit: 2,
      total: 3,
      totalPages: 2,
      hasNextPage: true,
      hasPreviousPage: false,
    });
  });

  it("should return second page", async () => {
    await makeOrder();
    await makeOrder();
    await makeOrder();

    const response = await getOrders({
      page: 2,
      limit: 2,
    });

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(1);

    expect(response.body.pagination).toEqual({
      page: 2,
      limit: 2,
      total: 3,
      totalPages: 2,
      hasNextPage: false,
      hasPreviousPage: true,
    });
  });

  it("should not duplicate orders across pages", async () => {
    await makeOrder();
    await makeOrder();
    await makeOrder();

    const first = await getOrders({
      page: 1,
      limit: 2,
    });

    const second = await getOrders({
      page: 2,
      limit: 2,
    });

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);

    const ids = [
      ...first.body.data,
      ...second.body.data,
    ].map((order) => order._id);

    expect(ids).toHaveLength(3);
    expect(new Set(ids).size).toBe(3);
  });

  it("should default page to one", async () => {
    const response = await getOrders({
      limit: 5,
    });

    expect(response.status).toBe(200);
    expect(response.body.pagination.page).toBe(1);
  });

  it("should default limit to twenty", async () => {
    const response = await getOrders({
      page: 1,
    });

    expect(response.status).toBe(200);
    expect(response.body.pagination.limit).toBe(20);
  });

  it("should return empty results beyond the last page", async () => {
    await makeOrder();

    const response = await getOrders({
      page: 5,
      limit: 10,
    });

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(0);
    expect(response.body.data).toEqual([]);
    expect(response.body.pagination.total).toBe(1);
  });

  it("should count only authenticated customer orders", async () => {
    const other =
      await createAuthenticatedUser("customer");

    await makeOrder();
    await makeOrder(other.userId);

    const response = await getOrders({
      page: 1,
      limit: 10,
    });

    expect(response.status).toBe(200);
    expect(response.body.pagination.total).toBe(1);
  });

  it.each([
    { page: 0 },
    { page: -1 },
    { page: 1.5 },
    { page: "invalid" },
    { page: 10001 },
    { limit: 0 },
    { limit: -1 },
    { limit: 1.5 },
    { limit: "invalid" },
    { limit: 101 },
  ])(
    "should reject invalid pagination %j",
    async (query) => {
      const response = await getOrders(query);

      expect(response.status).toBe(400);
    },
  );

  it("should accept maximum pagination limit", async () => {
    const response = await getOrders({
      page: 1,
      limit: 100,
    });

    expect(response.status).toBe(200);
    expect(response.body.pagination.limit).toBe(100);
  });
});

// ======================================
// INDIVIDUAL ORDER
// ======================================

describe("Individual order retrieval", () => {
  it("should return an owned order", async () => {
    const order = await makeOrder();

    const response = await getOrderById(
      String(order._id),
    );

    expect(response.status).toBe(200);

    expect(response.body.data).toMatchObject({
      _id: String(order._id),
      userId: customerId,
      status: "pending",
      totalAmount: 225,
    });
  });

  it("should include order items and status history", async () => {
    const order = await makeOrder();

    const response = await getOrderById(
      String(order._id),
    );

    expect(response.status).toBe(200);

    expect(response.body.data.items).toHaveLength(1);

    expect(response.body.data.items[0])
      .toMatchObject({
        menuItemId: fixture.firstItemId,
        name: "Paneer Tikka",
        price: 200,
        quantity: 1,
      });

    expect(response.body.data.statusHistory)
      .toHaveLength(1);
  });

  it("should reject another customer's order", async () => {
    const other =
      await createAuthenticatedUser("customer");

    const order = await makeOrder(other.userId);

    const response = await getOrderById(
      String(order._id),
    );

    expect(response.status).toBe(404);
  });

  it("should reject nonexistent orders", async () => {
    const response = await getOrderById(
      new mongoose.Types.ObjectId().toString(),
    );

    expect(response.status).toBe(404);
  });

  it("should reject invalid order IDs", async () => {
    const response = await getOrderById(
      "invalid-id",
    );

    expect(response.status).toBe(400);
  });
});

// ======================================
// AUTHORIZATION
// ======================================

describe("Order retrieval authorization", () => {
  it("should reject unauthenticated order history", async () => {
    const response = await request(app)
      .get(BASE_URL);

    expect(response.status).toBe(401);
  });

  it("should reject unauthenticated order details", async () => {
    const order = await makeOrder();

    const response = await request(app)
      .get(`${BASE_URL}/${order._id}`);

    expect(response.status).toBe(401);
  });

  it.each([
    "admin",
    "restaurant_owner",
    "delivery_partner",
  ] as const)(
    "should reject customer order history for %s",
    async (role) => {
      const user =
        await createAuthenticatedUser(role);

      const response = await request(app)
        .get(BASE_URL)
        .set("Cookie", user.cookie);

      expect(response.status).toBe(403);
    },
  );
});
