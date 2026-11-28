import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
} from "vitest";

import request from "supertest";

import mongoose from "mongoose";

import app from "../../src/app";

import User from "../../src/models/User";

import Restaurant from "../../src/models/Restaurant";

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
  createRestaurantPayload,
  createTestRestaurant,
  TEST_RESTAURANT,
} from "../setup/restaurantHelpers";

// ======================================
// DATABASE SETUP
// ======================================

beforeAll(async () => {
  await connectTestDB();

  await User.init();

  await Restaurant.init();
});

afterEach(async () => {
  await clearTestDB();
});

afterAll(async () => {
  await disconnectTestDB();
});

// ======================================
// GET ALL RESTAURANTS
// ======================================

describe("GET /api/restaurants", () => {
  it("should return an empty restaurant list", async () => {
    const response = await request(app)
      .get("/api/restaurants");

    expect(response.status).toBe(200);

    expect(response.body.success).toBe(true);

    expect(response.body.count).toBe(0);

    expect(response.body.data).toEqual([]);
  });

  it("should return all restaurants", async () => {
    await createTestRestaurant({
      name: "Restaurant One",
    });

    await createTestRestaurant({
      name: "Restaurant Two",
    });

    const response = await request(app)
      .get("/api/restaurants");

    expect(response.status).toBe(200);

    expect(response.body.count).toBe(2);

    expect(response.body.data).toHaveLength(2);
  });

  it("should allow public access without authentication", async () => {
    await createTestRestaurant();

    const response = await request(app)
      .get("/api/restaurants");

    expect(response.status).toBe(200);

    expect(response.body.data[0].name)
      .toBe(TEST_RESTAURANT.name);
  });

  it("should return restaurants sorted by rating by default", async () => {
    await createTestRestaurant({
      name: "Low Rated Restaurant",
      rating: 3,
    });

    await createTestRestaurant({
      name: "High Rated Restaurant",
      rating: 5,
    });

    const response = await request(app)
      .get("/api/restaurants");

    expect(response.status).toBe(200);

    expect(response.body.data[0].rating).toBe(5);

    expect(response.body.data[1].rating).toBe(3);
  });

  it("should return zero available menu items for a restaurant without menu items", async () => {
    await createTestRestaurant();

    const response = await request(app)
      .get("/api/restaurants");

    expect(response.status).toBe(200);

    expect(response.body.data[0]).toMatchObject({
      startingPrice: null,
      maximumPrice: null,
      availableMenuItems: 0,
    });
  });
});

// ======================================
// GET RESTAURANT BY ID
// ======================================

describe("GET /api/restaurants/:id", () => {
  it("should return a restaurant by ID", async () => {
    const restaurant =
      await createTestRestaurant();

    const response = await request(app)
      .get(
        `/api/restaurants/${restaurant._id}`,
      );

    expect(response.status).toBe(200);

    expect(response.body.success).toBe(true);

    expect(response.body.data).toMatchObject({
      _id: String(restaurant._id),
      name: TEST_RESTAURANT.name,
      cuisine: TEST_RESTAURANT.cuisine,
      rating: TEST_RESTAURANT.rating,
    });
  });

  it("should reject invalid restaurant IDs", async () => {
    const response = await request(app)
      .get("/api/restaurants/invalid-id");

    expect(response.status).toBe(400);

    expect(response.body.success).toBe(false);
  });

  it("should return 404 for a nonexistent restaurant", async () => {
    const id = new mongoose.Types.ObjectId();

    const response = await request(app)
      .get(`/api/restaurants/${id}`);

    expect(response.status).toBe(404);

    expect(response.body.message).toBe(
      "Restaurant not found",
    );
  });
});

// ======================================
// CREATE RESTAURANT
// ======================================

describe("POST /api/restaurants", () => {
  it("should allow an admin to create a restaurant", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const response = await request(app)
      .post("/api/restaurants")
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send(createRestaurantPayload());

    expect(response.status).toBe(201);

    expect(response.body.success).toBe(true);

    expect(response.body.message).toBe(
      "Restaurant created successfully",
    );

    expect(response.body.data).toMatchObject(
      TEST_RESTAURANT,
    );

    const restaurant = await Restaurant.findById(
      response.body.data._id,
    );

    expect(restaurant).not.toBeNull();

    expect(restaurant?.name)
      .toBe(TEST_RESTAURANT.name);
  });

  it("should create a restaurant with default rating and review count", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const payload = createRestaurantPayload({
      rating: undefined,
      totalReviews: undefined,
    });

    const response = await request(app)
      .post("/api/restaurants")
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send(payload);

    expect(response.status).toBe(201);

    expect(response.body.data.rating).toBe(0);

    expect(response.body.data.totalReviews).toBe(0);
  });

  it("should normalize restaurant text fields", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const response = await request(app)
      .post("/api/restaurants")
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send(
        createRestaurantPayload({
          name: "  Test Restaurant  ",
          cuisine: "  Italian  ",
          city: "  Udaipur  ",
        }),
      );

    expect(response.status).toBe(201);

    expect(response.body.data.name)
      .toBe("Test Restaurant");

    expect(response.body.data.cuisine)
      .toBe("Italian");

    expect(response.body.data.city)
      .toBe("Udaipur");
  });

  it("should remove duplicate delivery areas", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const response = await request(app)
      .post("/api/restaurants")
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send(
        createRestaurantPayload({
          deliveryAreas: [
            "Hiran Magri",
            "Surajpole",
            "Hiran Magri",
          ],
        }),
      );

    expect(response.status).toBe(201);

    expect(response.body.data.deliveryAreas)
      .toEqual([
        "Hiran Magri",
        "Surajpole",
      ]);
  });

  it("should allow an admin to assign a restaurant owner", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const { userId: ownerId } =
      await createAuthenticatedUser(
        "restaurant_owner",
      );

    const response = await request(app)
      .post("/api/restaurants")
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send(
        createRestaurantPayload({
          ownerId,
        }),
      );

    expect(response.status).toBe(201);

    expect(response.body.data.ownerId)
      .toBe(ownerId);
  });

  it("should reject unauthenticated creation", async () => {
    const response = await request(app)
      .post("/api/restaurants")
      .set("Origin", TEST_ORIGIN)
      .send(createRestaurantPayload());

    expect(response.status).toBe(401);

    expect(await Restaurant.countDocuments())
      .toBe(0);
  });

  it.each([
    "customer",
    "restaurant_owner",
    "delivery_partner",
  ] as const)(
    "should prevent %s from using admin restaurant creation",
    async (role) => {
      const { cookie } =
        await createAuthenticatedUser(role);

      const response = await request(app)
        .post("/api/restaurants")
        .set("Origin", TEST_ORIGIN)
        .set("Cookie", cookie)
        .send(createRestaurantPayload());

      expect(response.status).toBe(403);

      expect(await Restaurant.countDocuments())
        .toBe(0);
    },
  );
});

// ======================================
// RESTAURANT CREATION VALIDATION
// ======================================

describe("Restaurant creation validation", () => {
  it.each([
    "name",
    "cuisine",
    "description",
    "deliveryTime",
    "image",
  ])(
    "should reject missing required field: %s",
    async (field) => {
      const { cookie } =
        await createAuthenticatedUser("admin");

      const response = await request(app)
        .post("/api/restaurants")
        .set("Origin", TEST_ORIGIN)
        .set("Cookie", cookie)
        .send(
          createRestaurantPayload({
            [field]: undefined,
          }),
        );

      expect(response.status).toBe(400);

      expect(await Restaurant.countDocuments())
        .toBe(0);
    },
  );

  it.each([
    -1,
    5.1,
    "4.5",
    null,
  ])(
    "should reject invalid rating: %s",
    async (rating) => {
      const { cookie } =
        await createAuthenticatedUser("admin");

      const response = await request(app)
        .post("/api/restaurants")
        .set("Origin", TEST_ORIGIN)
        .set("Cookie", cookie)
        .send(
          createRestaurantPayload({
            rating,
          }),
        );

      expect(response.status).toBe(400);

      expect(await Restaurant.countDocuments())
        .toBe(0);
    },
  );

  it.each([
    -1,
    1.5,
    "10",
  ])(
    "should reject invalid review count: %s",
    async (totalReviews) => {
      const { cookie } =
        await createAuthenticatedUser("admin");

      const response = await request(app)
        .post("/api/restaurants")
        .set("Origin", TEST_ORIGIN)
        .set("Cookie", cookie)
        .send(
          createRestaurantPayload({
            totalReviews,
          }),
        );

      expect(response.status).toBe(400);

      expect(await Restaurant.countDocuments())
        .toBe(0);
    },
  );

  it("should reject invalid owner IDs", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const response = await request(app)
      .post("/api/restaurants")
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send(
        createRestaurantPayload({
          ownerId: "invalid-owner-id",
        }),
      );

    expect(response.status).toBe(400);
  });

  it("should reject unexpected request fields", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const response = await request(app)
      .post("/api/restaurants")
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send(
        createRestaurantPayload({
          unauthorizedField: true,
        }),
      );

    expect(response.status).toBe(400);
  });

  it("should reject invalid image URLs", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const response = await request(app)
      .post("/api/restaurants")
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send(
        createRestaurantPayload({
          image: "invalid-image-url",
        }),
      );

    expect(response.status).toBe(400);
  });

  it("should reject invalid delivery area types", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const response = await request(app)
      .post("/api/restaurants")
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send(
        createRestaurantPayload({
          deliveryAreas: "Hiran Magri",
        }),
      );

    expect(response.status).toBe(400);
  });

  it("should reject restaurant creation from an untrusted origin", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const response = await request(app)
      .post("/api/restaurants")
      .set("Cookie", cookie)
      .set("Origin", "https://untrusted.example.com")
      .send(createRestaurantPayload());

    expect(response.status).toBe(403);

    expect(await Restaurant.countDocuments())
      .toBe(0);
  });
});

// ======================================
// UPDATE RESTAURANT
// ======================================

describe("PATCH /api/restaurants/:id", () => {
  it("should allow an admin to update restaurant details", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const restaurant =
      await createTestRestaurant();

    const response = await request(app)
      .patch(`/api/restaurants/${restaurant._id}`)
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send({
        name: "Updated Restaurant",
        cuisine: "Chinese",
      });

    expect(response.status).toBe(200);

    expect(response.body.message).toBe(
      "Restaurant updated successfully",
    );

    expect(response.body.data.name)
      .toBe("Updated Restaurant");

    expect(response.body.data.cuisine)
      .toBe("Chinese");

    const updated = await Restaurant.findById(
      restaurant._id,
    );

    expect(updated?.name)
      .toBe("Updated Restaurant");
  });

  it("should preserve fields that are not updated", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const restaurant =
      await createTestRestaurant();

    const response = await request(app)
      .patch(`/api/restaurants/${restaurant._id}`)
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send({
        name: "Updated Name",
      });

    expect(response.status).toBe(200);

    expect(response.body.data.cuisine)
      .toBe(TEST_RESTAURANT.cuisine);

    expect(response.body.data.image)
      .toBe(TEST_RESTAURANT.image);

    expect(response.body.data.rating)
      .toBe(TEST_RESTAURANT.rating);
  });

  it("should allow delivery area updates", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const restaurant =
      await createTestRestaurant();

    const response = await request(app)
      .patch(`/api/restaurants/${restaurant._id}`)
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send({
        deliveryAreas: [
          "Fatehpura",
          "Sukhadia Circle",
        ],
      });

    expect(response.status).toBe(200);

    expect(response.body.data.deliveryAreas)
      .toEqual([
        "Fatehpura",
        "Sukhadia Circle",
      ]);
  });

  it("should reject empty update requests", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const restaurant =
      await createTestRestaurant();

    const response = await request(app)
      .patch(`/api/restaurants/${restaurant._id}`)
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send({});

    expect(response.status).toBe(400);
  });

  it("should reject rating-only updates", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const restaurant =
      await createTestRestaurant();

    const response = await request(app)
      .patch(`/api/restaurants/${restaurant._id}`)
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send({
        rating: 5,
      });

    expect(response.status).toBe(400);

    const unchanged = await Restaurant.findById(
      restaurant._id,
    );

    expect(unchanged?.rating)
      .toBe(TEST_RESTAURANT.rating);
  });

  it("should ignore rating when another editable field is supplied", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const restaurant =
      await createTestRestaurant();

    const response = await request(app)
      .patch(`/api/restaurants/${restaurant._id}`)
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send({
        name: "Updated Restaurant",
        rating: 5,
      });

    expect(response.status).toBe(200);

    expect(response.body.data.name)
      .toBe("Updated Restaurant");

    expect(response.body.data.rating)
      .toBe(TEST_RESTAURANT.rating);
  });

  it.each([
    "ownerId",
    "totalReviews",
    "imagePublicId",
  ])(
    "should reject updates to protected field: %s",
    async (field) => {
      const { cookie } =
        await createAuthenticatedUser("admin");

      const restaurant =
        await createTestRestaurant();

      const response = await request(app)
        .patch(`/api/restaurants/${restaurant._id}`)
        .set("Origin", TEST_ORIGIN)
        .set("Cookie", cookie)
        .send({
          name: "Updated Restaurant",
          [field]: "unauthorized-value",
        });

      expect(response.status).toBe(400);

      const unchanged = await Restaurant.findById(
        restaurant._id,
      );

      expect(unchanged?.name)
        .toBe(TEST_RESTAURANT.name);
    },
  );

  it("should reject invalid restaurant IDs", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const response = await request(app)
      .patch("/api/restaurants/invalid-id")
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send({
        name: "Updated Name",
      });

    expect(response.status).toBe(400);
  });

  it("should return 404 when updating a nonexistent restaurant", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const id = new mongoose.Types.ObjectId();

    const response = await request(app)
      .patch(`/api/restaurants/${id}`)
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send({
        name: "Updated Name",
      });

    expect(response.status).toBe(404);
  });

  it("should reject unauthenticated updates", async () => {
    const restaurant =
      await createTestRestaurant();

    const response = await request(app)
      .patch(`/api/restaurants/${restaurant._id}`)
      .set("Origin", TEST_ORIGIN)
      .send({
        name: "Unauthorized Update",
      });

    expect(response.status).toBe(401);
  });

  it.each([
    "customer",
    "restaurant_owner",
    "delivery_partner",
  ] as const)(
    "should reject admin restaurant updates from %s",
    async (role) => {
      const { cookie } =
        await createAuthenticatedUser(role);

      const restaurant =
        await createTestRestaurant();

      const response = await request(app)
        .patch(`/api/restaurants/${restaurant._id}`)
        .set("Origin", TEST_ORIGIN)
        .set("Cookie", cookie)
        .send({
          name: "Unauthorized Update",
        });

      expect(response.status).toBe(403);

      const unchanged = await Restaurant.findById(
        restaurant._id,
      );

      expect(unchanged?.name)
        .toBe(TEST_RESTAURANT.name);
    },
  );
});

// ======================================
// DELETE RESTAURANT
// ======================================

describe("DELETE /api/restaurants/:id", () => {
  it("should allow an admin to delete a restaurant", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const restaurant =
      await createTestRestaurant();

    const response = await request(app)
      .delete(`/api/restaurants/${restaurant._id}`)
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie);

    expect(response.status).toBe(200);

    expect(response.body.success).toBe(true);

    expect(response.body.message).toBe(
      "Restaurant deleted successfully",
    );

    const deleted = await Restaurant.findById(
      restaurant._id,
    );

    expect(deleted).toBeNull();
  });

  it("should reject invalid restaurant IDs", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const response = await request(app)
      .delete("/api/restaurants/invalid-id")
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie);

    expect(response.status).toBe(400);
  });

  it("should return 404 when deleting a nonexistent restaurant", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const id = new mongoose.Types.ObjectId();

    const response = await request(app)
      .delete(`/api/restaurants/${id}`)
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie);

    expect(response.status).toBe(404);
  });

  it("should reject unauthenticated deletion", async () => {
    const restaurant =
      await createTestRestaurant();

    const response = await request(app)
      .delete(`/api/restaurants/${restaurant._id}`)
      .set("Origin", TEST_ORIGIN);

    expect(response.status).toBe(401);

    expect(await Restaurant.countDocuments())
      .toBe(1);
  });

  it.each([
    "customer",
    "restaurant_owner",
    "delivery_partner",
  ] as const)(
    "should reject restaurant deletion by %s",
    async (role) => {
      const { cookie } =
        await createAuthenticatedUser(role);

      const restaurant =
        await createTestRestaurant();

      const response = await request(app)
        .delete(`/api/restaurants/${restaurant._id}`)
        .set("Origin", TEST_ORIGIN)
        .set("Cookie", cookie);

      expect(response.status).toBe(403);

      expect(await Restaurant.countDocuments())
        .toBe(1);
    },
  );

  it("should reject deletion without a trusted origin", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const restaurant =
      await createTestRestaurant();

    const response = await request(app)
      .delete(`/api/restaurants/${restaurant._id}`)
      .set("Cookie", cookie);

    expect(response.status).toBe(403);

    expect(await Restaurant.countDocuments())
      .toBe(1);
  });
});
