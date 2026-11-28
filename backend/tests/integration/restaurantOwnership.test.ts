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
  createTestRestaurant,
} from "../setup/restaurantHelpers";

import {
  createTestMenuItem,
  createMenuPayload,
} from "../setup/menuHelpers";

// ======================================
// TEST DATA
// ======================================

const OWNER_RESTAURANT_PAYLOAD = {
  name: "Owner Restaurant",
  cuisine: "Indian",
  description: "Fresh Indian food",
  deliveryTime: "25-35 mins",
  image: "https://example.com/restaurant.jpg",
  city: "Udaipur",
  area: "Hiran Magri",
  deliveryAreas: ["Hiran Magri", "Surajpole"],
};

const BASE_URL = "/api/owner/restaurants";

let ownerCookie: string;
let ownerId: string;

let otherOwnerCookie: string;
let otherOwnerId: string;

let restaurantId: string;
let otherRestaurantId: string;

let itemId: string;
let otherItemId: string;

// ======================================
// DATABASE SETUP
// ======================================

beforeAll(async () => {
  await connectTestDB();

  await User.init();
  await Restaurant.init();
  await MenuItem.init();
});

beforeEach(async () => {
  const owner = await createAuthenticatedUser(
    "restaurant_owner",
  );

  const otherOwner = await createAuthenticatedUser(
    "restaurant_owner",
  );

  ownerCookie = owner.cookie;
  ownerId = owner.userId;

  otherOwnerCookie = otherOwner.cookie;
  otherOwnerId = otherOwner.userId;

  const restaurant = await createTestRestaurant({
    name: "First Owner Restaurant",
    ownerId: new mongoose.Types.ObjectId(ownerId),
  });

  const otherRestaurant = await createTestRestaurant({
    name: "Second Owner Restaurant",
    ownerId: new mongoose.Types.ObjectId(otherOwnerId),
  });

  restaurantId = String(restaurant._id);
  otherRestaurantId = String(otherRestaurant._id);

  const item = await createTestMenuItem(restaurantId);

  const otherItem = await createTestMenuItem(
    otherRestaurantId,
    { name: "Other Owner Pizza" },
  );

  itemId = String(item._id);
  otherItemId = String(otherItem._id);
});

afterEach(async () => {
  await clearTestDB();
});

afterAll(async () => {
  await disconnectTestDB();
});

// ======================================
// RESTAURANT OWNERSHIP
// ======================================

describe("Restaurant ownership", () => {
  it("should return only the authenticated owner's restaurants", async () => {
    const response = await request(app)
      .get(BASE_URL)
      .set("Cookie", ownerCookie);

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(1);

    expect(response.body.data[0]._id)
      .toBe(restaurantId);

    expect(response.body.data[0].ownerId)
      .toBe(ownerId);
  });

  it("should isolate restaurants belonging to different owners", async () => {
    const response = await request(app)
      .get(BASE_URL)
      .set("Cookie", otherOwnerCookie);

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(1);

    expect(response.body.data[0]._id)
      .toBe(otherRestaurantId);
  });

  it("should allow an owner to retrieve their restaurant", async () => {
    const response = await request(app)
      .get(`${BASE_URL}/${restaurantId}`)
      .set("Cookie", ownerCookie);

    expect(response.status).toBe(200);

    expect(response.body.data._id)
      .toBe(restaurantId);
  });

  it("should prevent access to another owner's restaurant", async () => {
    const response = await request(app)
      .get(`${BASE_URL}/${otherRestaurantId}`)
      .set("Cookie", ownerCookie);

    expect(response.status).toBe(404);
    expect(response.body.success).toBe(false);
    expect(response.body.data).toBeUndefined();
  });

  it("should allow an owner to create a restaurant", async () => {
    const response = await request(app)
      .post(BASE_URL)
      .set("Cookie", ownerCookie)
      .set("Origin", TEST_ORIGIN)
      .send(OWNER_RESTAURANT_PAYLOAD);

    expect(response.status).toBe(201);

    expect(response.body.data).toMatchObject({
      ownerId,
      rating: 0,
      totalReviews: 0,
    });

    const created = await Restaurant.findById(
      response.body.data._id,
    );

    expect(String(created?.ownerId)).toBe(ownerId);
  });

  it.each([
    { ownerId: "other-owner" },
    { rating: 5 },
    { totalReviews: 100 },
  ])(
    "should reject protected restaurant creation fields: %j",
    async (fields) => {
      const response = await request(app)
        .post(BASE_URL)
        .set("Cookie", ownerCookie)
        .set("Origin", TEST_ORIGIN)
        .send({
          ...OWNER_RESTAURANT_PAYLOAD,
          ...fields,
        });

      expect(response.status).toBe(400);
      expect(await Restaurant.countDocuments()).toBe(2);
    },
  );

  it.each([
    "city",
    "area",
    "deliveryAreas",
  ])(
    "should reject missing location field: %s",
    async (field) => {
      const response = await request(app)
        .post(BASE_URL)
        .set("Cookie", ownerCookie)
        .set("Origin", TEST_ORIGIN)
        .send({
          ...OWNER_RESTAURANT_PAYLOAD,
          [field]: undefined,
        });

      expect(response.status).toBe(400);
    },
  );

  it("should reject empty delivery areas during creation", async () => {
    const response = await request(app)
      .post(BASE_URL)
      .set("Cookie", ownerCookie)
      .set("Origin", TEST_ORIGIN)
      .send({
        ...OWNER_RESTAURANT_PAYLOAD,
        deliveryAreas: [],
      });

    expect(response.status).toBe(400);
  });

  it("should allow an owner to update their restaurant", async () => {
    const response = await request(app)
      .patch(`${BASE_URL}/${restaurantId}`)
      .set("Cookie", ownerCookie)
      .set("Origin", TEST_ORIGIN)
      .send({
        name: "Updated Owner Restaurant",
      });

    expect(response.status).toBe(200);

    const updated = await Restaurant.findById(
      restaurantId,
    );

    expect(updated?.name)
      .toBe("Updated Owner Restaurant");

    expect(String(updated?.ownerId))
      .toBe(ownerId);
  });

  it("should prevent updating another owner's restaurant", async () => {
    const response = await request(app)
      .patch(`${BASE_URL}/${otherRestaurantId}`)
      .set("Cookie", ownerCookie)
      .set("Origin", TEST_ORIGIN)
      .send({
        name: "Unauthorized Update",
      });

    expect(response.status).toBe(404);

    const unchanged = await Restaurant.findById(
      otherRestaurantId,
    );

    expect(unchanged?.name)
      .toBe("Second Owner Restaurant");
  });

  it("should prevent transferring restaurant ownership", async () => {
    const response = await request(app)
      .patch(`${BASE_URL}/${restaurantId}`)
      .set("Cookie", ownerCookie)
      .set("Origin", TEST_ORIGIN)
      .send({
        ownerId: otherOwnerId,
      });

    expect(response.status).toBe(400);

    const unchanged = await Restaurant.findById(
      restaurantId,
    );

    expect(String(unchanged?.ownerId))
      .toBe(ownerId);
  });

  it("should normalize and deduplicate delivery areas", async () => {
    const response = await request(app)
      .patch(`${BASE_URL}/${restaurantId}`)
      .set("Cookie", ownerCookie)
      .set("Origin", TEST_ORIGIN)
      .send({
        deliveryAreas: [
          " Hiran Magri ",
          "Surajpole",
          "Hiran Magri",
        ],
      });

    expect(response.status).toBe(200);

    expect(response.body.data.deliveryAreas)
      .toEqual(["Hiran Magri", "Surajpole"]);
  });
});

// ======================================
// MENU OWNERSHIP
// ======================================

describe("Menu ownership", () => {
  it("should allow owners to retrieve their restaurant menu", async () => {
    const response = await request(app)
      .get(`${BASE_URL}/${restaurantId}/menu`)
      .set("Cookie", ownerCookie);

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(1);
    expect(response.body.data[0]._id).toBe(itemId);
  });

  it("should prevent access to another owner's menu", async () => {
    const response = await request(app)
      .get(`${BASE_URL}/${otherRestaurantId}/menu`)
      .set("Cookie", ownerCookie);

    expect(response.status).toBe(404);
  });

  it("should allow creating a menu item in an owned restaurant", async () => {
    const response = await request(app)
      .post(`${BASE_URL}/${restaurantId}/menu`)
      .set("Cookie", ownerCookie)
      .set("Origin", TEST_ORIGIN)
      .send(createMenuPayload());

    expect(response.status).toBe(201);

    expect(response.body.data.restaurantId)
      .toBe(restaurantId);

    expect(
      await MenuItem.countDocuments({ restaurantId }),
    ).toBe(2);
  });

  it("should prevent creating menu items in another owner's restaurant", async () => {
    const response = await request(app)
      .post(`${BASE_URL}/${otherRestaurantId}/menu`)
      .set("Cookie", ownerCookie)
      .set("Origin", TEST_ORIGIN)
      .send(createMenuPayload());

    expect(response.status).toBe(404);
    expect(await MenuItem.countDocuments()).toBe(2);
  });

  it("should allow updating an owned menu item", async () => {
    const response = await request(app)
      .patch(`${BASE_URL}/${restaurantId}/menu/${itemId}`)
      .set("Cookie", ownerCookie)
      .set("Origin", TEST_ORIGIN)
      .send({ price: 399 });

    expect(response.status).toBe(200);

    const updated = await MenuItem.findById(itemId);

    expect(updated?.price).toBe(399);
  });

  it("should prevent updating another owner's menu item", async () => {
    const response = await request(app)
      .patch(
        `${BASE_URL}/${otherRestaurantId}/menu/${otherItemId}`,
      )
      .set("Cookie", ownerCookie)
      .set("Origin", TEST_ORIGIN)
      .send({ price: 1 });

    expect(response.status).toBe(404);

    const unchanged = await MenuItem.findById(otherItemId);

    expect(unchanged?.price).toBe(249);
  });

  it("should reject a foreign menu item ID under an owned restaurant", async () => {
    const response = await request(app)
      .patch(
        `${BASE_URL}/${restaurantId}/menu/${otherItemId}`,
      )
      .set("Cookie", ownerCookie)
      .set("Origin", TEST_ORIGIN)
      .send({ price: 1 });

    expect(response.status).toBe(404);

    const unchanged = await MenuItem.findById(otherItemId);

    expect(unchanged?.price).toBe(249);
  });

  it("should allow deleting an owned menu item", async () => {
    const response = await request(app)
      .delete(`${BASE_URL}/${restaurantId}/menu/${itemId}`)
      .set("Cookie", ownerCookie)
      .set("Origin", TEST_ORIGIN);

    expect(response.status).toBe(200);

    expect(await MenuItem.findById(itemId)).toBeNull();

    expect(
      await MenuItem.findById(otherItemId),
    ).not.toBeNull();
  });

  it("should prevent deleting another owner's menu item", async () => {
    const response = await request(app)
      .delete(
        `${BASE_URL}/${otherRestaurantId}/menu/${otherItemId}`,
      )
      .set("Cookie", ownerCookie)
      .set("Origin", TEST_ORIGIN);

    expect(response.status).toBe(404);

    expect(
      await MenuItem.findById(otherItemId),
    ).not.toBeNull();
  });

  it("should reject deletion using a mismatched restaurant and item ID", async () => {
    const response = await request(app)
      .delete(
        `${BASE_URL}/${restaurantId}/menu/${otherItemId}`,
      )
      .set("Cookie", ownerCookie)
      .set("Origin", TEST_ORIGIN);

    expect(response.status).toBe(404);

    expect(
      await MenuItem.findById(otherItemId),
    ).not.toBeNull();
  });

  it("should prevent changing a menu item's restaurant", async () => {
    const response = await request(app)
      .patch(`${BASE_URL}/${restaurantId}/menu/${itemId}`)
      .set("Cookie", ownerCookie)
      .set("Origin", TEST_ORIGIN)
      .send({
        restaurantId: otherRestaurantId,
      });

    expect(response.status).toBe(400);

    const unchanged = await MenuItem.findById(itemId);

    expect(String(unchanged?.restaurantId))
      .toBe(restaurantId);
  });
});

// ======================================
// ROLE-BASED PROTECTION
// ======================================

describe("Owner API role protection", () => {
  it("should reject unauthenticated owner requests", async () => {
    const response = await request(app)
      .get(BASE_URL);

    expect(response.status).toBe(401);
  });

  it.each([
    "customer",
    "delivery_partner",
    "admin",
  ] as const)(
    "should reject owner API access by %s",
    async (role) => {
      const { cookie } =
        await createAuthenticatedUser(role);

      const response = await request(app)
        .get(BASE_URL)
        .set("Cookie", cookie);

      expect(response.status).toBe(403);
    },
  );

  it("should reject owner mutations without a trusted origin", async () => {
    const response = await request(app)
      .patch(`${BASE_URL}/${restaurantId}`)
      .set("Cookie", ownerCookie)
      .send({
        name: "Unauthorized Update",
      });

    expect(response.status).toBe(403);
  });
});
