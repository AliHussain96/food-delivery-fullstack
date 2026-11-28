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
  createMenuPayload,
  createTestMenuItem,
  TEST_MENU_ITEM,
} from "../setup/menuHelpers";

// ======================================
// DATABASE SETUP
// ======================================

beforeAll(async () => {
  await connectTestDB();

  await User.init();

  await Restaurant.init();

  await MenuItem.init();
});

afterEach(async () => {
  await clearTestDB();
});

afterAll(async () => {
  await disconnectTestDB();
});

// ======================================
// GET ALL MENU ITEMS
// ======================================

describe("GET /api/menu", () => {
  it("should return an empty menu list", async () => {
    const response = await request(app)
      .get("/api/menu");

    expect(response.status).toBe(200);

    expect(response.body.success).toBe(true);

    expect(response.body.count).toBe(0);

    expect(response.body.data).toEqual([]);
  });

  it("should return all menu items", async () => {
    const restaurant =
      await createTestRestaurant();

    await createTestMenuItem(
      String(restaurant._id),
    );

    await createTestMenuItem(
      String(restaurant._id),
      {
        name: "Veg Pizza",
      },
    );

    const response = await request(app)
      .get("/api/menu");

    expect(response.status).toBe(200);

    expect(response.body.count).toBe(2);

    expect(response.body.data).toHaveLength(2);
  });

  it("should allow public access without authentication", async () => {
    const restaurant =
      await createTestRestaurant();

    await createTestMenuItem(
      String(restaurant._id),
    );

    const response = await request(app)
      .get("/api/menu");

    expect(response.status).toBe(200);

    expect(response.body.data[0].name)
      .toBe(TEST_MENU_ITEM.name);
  });

  it("should return menu items from multiple restaurants", async () => {
    const firstRestaurant =
      await createTestRestaurant({
        name: "Restaurant One",
      });

    const secondRestaurant =
      await createTestRestaurant({
        name: "Restaurant Two",
      });

    await createTestMenuItem(
      String(firstRestaurant._id),
    );

    await createTestMenuItem(
      String(secondRestaurant._id),
    );

    const response = await request(app)
      .get("/api/menu");

    expect(response.status).toBe(200);

    expect(response.body.count).toBe(2);

    const restaurantIds = response.body.data.map(
      (item: { restaurantId: string }) =>
        item.restaurantId,
    );

    expect(restaurantIds).toEqual(
      expect.arrayContaining([
        String(firstRestaurant._id),
        String(secondRestaurant._id),
      ]),
    );
  });

  it("should include unavailable menu items", async () => {
    const restaurant =
      await createTestRestaurant();

    await createTestMenuItem(
      String(restaurant._id),
      {
        isAvailable: false,
      },
    );

    const response = await request(app)
      .get("/api/menu");

    expect(response.status).toBe(200);

    expect(response.body.count).toBe(1);

    expect(response.body.data[0].isAvailable)
      .toBe(false);
  });
});

// ======================================
// GET RESTAURANT-SPECIFIC MENU
// ======================================

describe("GET /api/restaurants/:restaurantId/menu", () => {
  it("should return menu items for the requested restaurant", async () => {
    const restaurant =
      await createTestRestaurant();

    const item = await createTestMenuItem(
      String(restaurant._id),
    );

    const response = await request(app)
      .get(
        `/api/restaurants/${restaurant._id}/menu`,
      );

    expect(response.status).toBe(200);

    expect(response.body.success).toBe(true);

    expect(response.body.count).toBe(1);

    expect(response.body.data[0]).toMatchObject({
      _id: String(item._id),

      restaurantId: String(restaurant._id),

      ...TEST_MENU_ITEM,
    });
  });

  it("should not return menu items from another restaurant", async () => {
    const firstRestaurant =
      await createTestRestaurant();

    const secondRestaurant =
      await createTestRestaurant();

    await createTestMenuItem(
      String(firstRestaurant._id),
      {
        name: "Paneer Tikka",
      },
    );

    await createTestMenuItem(
      String(secondRestaurant._id),
      {
        name: "Veg Burger",
      },
    );

    const response = await request(app)
      .get(
        `/api/restaurants/${firstRestaurant._id}/menu`,
      );

    expect(response.status).toBe(200);

    expect(response.body.count).toBe(1);

    expect(response.body.data[0].name)
      .toBe("Paneer Tikka");
  });

  it("should return an empty menu for an existing restaurant", async () => {
    const restaurant =
      await createTestRestaurant();

    const response = await request(app)
      .get(
        `/api/restaurants/${restaurant._id}/menu`,
      );

    expect(response.status).toBe(200);

    expect(response.body.count).toBe(0);

    expect(response.body.data).toEqual([]);
  });

  it("should sort menu items by category and name", async () => {
    const restaurant =
      await createTestRestaurant();

    const restaurantId =
      String(restaurant._id);

    await createTestMenuItem(
      restaurantId,
      {
        name: "Pizza",
        category: "Main Course",
      },
    );

    await createTestMenuItem(
      restaurantId,
      {
        name: "Paneer Tikka",
        category: "Starters",
      },
    );

    await createTestMenuItem(
      restaurantId,
      {
        name: "Burger",
        category: "Main Course",
      },
    );

    const response = await request(app)
      .get(
        `/api/restaurants/${restaurantId}/menu`,
      );

    expect(response.status).toBe(200);

    expect(
      response.body.data.map(
        (item: { name: string }) => item.name,
      ),
    ).toEqual([
      "Burger",
      "Pizza",
      "Paneer Tikka",
    ]);
  });

  it("should include unavailable restaurant menu items", async () => {
    const restaurant =
      await createTestRestaurant();

    await createTestMenuItem(
      String(restaurant._id),
      {
        isAvailable: false,
      },
    );

    const response = await request(app)
      .get(
        `/api/restaurants/${restaurant._id}/menu`,
      );

    expect(response.status).toBe(200);

    expect(response.body.count).toBe(1);

    expect(response.body.data[0].isAvailable)
      .toBe(false);
  });

  it("should reject an invalid restaurant ID", async () => {
    const response = await request(app)
      .get("/api/restaurants/invalid-id/menu");

    expect(response.status).toBe(400);

    expect(response.body.success).toBe(false);
  });

  it("should return 404 for a nonexistent restaurant", async () => {
    const id = new mongoose.Types.ObjectId();

    const response = await request(app)
      .get(`/api/restaurants/${id}/menu`);

    expect(response.status).toBe(404);

    expect(response.body.message)
      .toBe("Restaurant not found");
  });
});

// ======================================
// CREATE MENU ITEM
// ======================================

describe("POST /api/restaurants/:restaurantId/menu", () => {
  it("should allow an admin to create a menu item", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const restaurant =
      await createTestRestaurant();

    const response = await request(app)
      .post(
        `/api/restaurants/${restaurant._id}/menu`,
      )
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send(createMenuPayload());

    expect(response.status).toBe(201);

    expect(response.body.success).toBe(true);

    expect(response.body.message).toBe(
      "Menu item created successfully",
    );

    expect(response.body.data).toMatchObject({
      ...TEST_MENU_ITEM,

      restaurantId: String(restaurant._id),
    });

    const item = await MenuItem.findById(
      response.body.data._id,
    );

    expect(item).not.toBeNull();

    expect(item?.price).toBe(TEST_MENU_ITEM.price);
  });

  it("should default isAvailable to true", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const restaurant =
      await createTestRestaurant();

    const response = await request(app)
      .post(
        `/api/restaurants/${restaurant._id}/menu`,
      )
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send(
        createMenuPayload({
          isAvailable: undefined,
        }),
      );

    expect(response.status).toBe(201);

    expect(response.body.data.isAvailable)
      .toBe(true);
  });

  it("should allow creating an unavailable menu item", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const restaurant =
      await createTestRestaurant();

    const response = await request(app)
      .post(
        `/api/restaurants/${restaurant._id}/menu`,
      )
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send(
        createMenuPayload({
          isAvailable: false,
        }),
      );

    expect(response.status).toBe(201);

    expect(response.body.data.isAvailable)
      .toBe(false);
  });

  it("should normalize menu item names", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const restaurant =
      await createTestRestaurant();

    const response = await request(app)
      .post(
        `/api/restaurants/${restaurant._id}/menu`,
      )
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send(
        createMenuPayload({
          name: "  Veg Pizza  ",
        }),
      );

    expect(response.status).toBe(201);

    expect(response.body.data.name)
      .toBe("Veg Pizza");
  });

  it("should reject an invalid restaurant ID", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const response = await request(app)
      .post("/api/restaurants/invalid-id/menu")
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send(createMenuPayload());

    expect(response.status).toBe(400);

    expect(await MenuItem.countDocuments())
      .toBe(0);
  });

  it("should reject creation for a nonexistent restaurant", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const id = new mongoose.Types.ObjectId();

    const response = await request(app)
      .post(`/api/restaurants/${id}/menu`)
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send(createMenuPayload());

    expect(response.status).toBe(404);

    expect(response.body.message)
      .toBe("Restaurant not found");

    expect(await MenuItem.countDocuments())
      .toBe(0);
  });

  it("should reject unauthenticated creation", async () => {
    const restaurant =
      await createTestRestaurant();

    const response = await request(app)
      .post(
        `/api/restaurants/${restaurant._id}/menu`,
      )
      .set("Origin", TEST_ORIGIN)
      .send(createMenuPayload());

    expect(response.status).toBe(401);

    expect(await MenuItem.countDocuments())
      .toBe(0);
  });

  it.each([
    "customer",
    "restaurant_owner",
    "delivery_partner",
  ] as const)(
    "should reject admin menu creation by %s",
    async (role) => {
      const { cookie } =
        await createAuthenticatedUser(role);

      const restaurant =
        await createTestRestaurant();

      const response = await request(app)
        .post(
          `/api/restaurants/${restaurant._id}/menu`,
        )
        .set("Origin", TEST_ORIGIN)
        .set("Cookie", cookie)
        .send(createMenuPayload());

      expect(response.status).toBe(403);

      expect(await MenuItem.countDocuments())
        .toBe(0);
    },
  );
});

// ======================================
// MENU CREATION VALIDATION
// ======================================

describe("Menu creation validation", () => {
  it.each([
    "name",
    "description",
    "price",
    "category",
    "image",
  ])(
    "should reject missing required field: %s",
    async (field) => {
      const { cookie } =
        await createAuthenticatedUser("admin");

      const restaurant =
        await createTestRestaurant();

      const response = await request(app)
        .post(
          `/api/restaurants/${restaurant._id}/menu`,
        )
        .set("Origin", TEST_ORIGIN)
        .set("Cookie", cookie)
        .send(
          createMenuPayload({
            [field]: undefined,
          }),
        );

      expect(response.status).toBe(400);

      expect(await MenuItem.countDocuments())
        .toBe(0);
    },
  );

  it.each([
    -1,
    -100,
    "invalid-price",
    {},
    [],
  ])(
    "should reject invalid price: %s",
    async (price) => {
      const { cookie } =
        await createAuthenticatedUser("admin");

      const restaurant =
        await createTestRestaurant();

      const response = await request(app)
        .post(
          `/api/restaurants/${restaurant._id}/menu`,
        )
        .set("Origin", TEST_ORIGIN)
        .set("Cookie", cookie)
        .send(
          createMenuPayload({ price }),
        );

      expect(response.status).toBe(400);

      expect(await MenuItem.countDocuments())
        .toBe(0);
    },
  );

  it.each([
    "invalid-boolean",
    {},
    [],
  ])(
    "should reject invalid availability: %s",
    async (isAvailable) => {
      const { cookie } =
        await createAuthenticatedUser("admin");

      const restaurant =
        await createTestRestaurant();

      const response = await request(app)
        .post(
          `/api/restaurants/${restaurant._id}/menu`,
        )
        .set("Origin", TEST_ORIGIN)
        .set("Cookie", cookie)
        .send(
          createMenuPayload({
            isAvailable,
          }),
        );

      expect(response.status).toBe(400);

      expect(await MenuItem.countDocuments())
        .toBe(0);
    },
  );

  it.each([
    "",
    "   ",
    "a".repeat(151),
  ])(
    "should reject invalid menu item names",
    async (name) => {
      const { cookie } =
        await createAuthenticatedUser("admin");

      const restaurant =
        await createTestRestaurant();

      const response = await request(app)
        .post(
          `/api/restaurants/${restaurant._id}/menu`,
        )
        .set("Origin", TEST_ORIGIN)
        .set("Cookie", cookie)
        .send(
          createMenuPayload({ name }),
        );

      expect(response.status).toBe(400);
    },
  );

  it("should reject invalid image URLs", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const restaurant =
      await createTestRestaurant();

    const response = await request(app)
      .post(
        `/api/restaurants/${restaurant._id}/menu`,
      )
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send(
        createMenuPayload({
          image: "invalid-image-url",
        }),
      );

    expect(response.status).toBe(400);
  });

  it("should reject unexpected request fields", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const restaurant =
      await createTestRestaurant();

    const response = await request(app)
      .post(
        `/api/restaurants/${restaurant._id}/menu`,
      )
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send(
        createMenuPayload({
          unauthorizedField: true,
        }),
      );

    expect(response.status).toBe(400);
  });

  it("should reject restaurantId supplied in the request body", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const restaurant =
      await createTestRestaurant();

    const response = await request(app)
      .post(
        `/api/restaurants/${restaurant._id}/menu`,
      )
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send(
        createMenuPayload({
          restaurantId:
            new mongoose.Types.ObjectId().toString(),
        }),
      );

    expect(response.status).toBe(400);

    expect(await MenuItem.countDocuments())
      .toBe(0);
  });

  it("should reject NoSQL injection", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const restaurant =
      await createTestRestaurant();

    const response = await request(app)
      .post(
        `/api/restaurants/${restaurant._id}/menu`,
      )
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send(
        createMenuPayload({
          price: {
            $gt: 0,
          },
        }),
      );

    expect(response.status).toBe(400);

    expect(response.body.message).toBe(
      "Request contains invalid or unsafe input",
    );
  });

  it("should reject creation from an untrusted origin", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const restaurant =
      await createTestRestaurant();

    const response = await request(app)
      .post(
        `/api/restaurants/${restaurant._id}/menu`,
      )
      .set("Cookie", cookie)
      .set("Origin", "https://untrusted.example.com")
      .send(createMenuPayload());

    expect(response.status).toBe(403);

    expect(await MenuItem.countDocuments())
      .toBe(0);
  });
});

// ======================================
// UPDATE MENU ITEM
// ======================================

describe("PATCH /api/menu/:id", () => {
  it("should allow an admin to update menu item details", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const restaurant =
      await createTestRestaurant();

    const item = await createTestMenuItem(
      String(restaurant._id),
    );

    const response = await request(app)
      .patch(`/api/menu/${item._id}`)
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send({
        name: "Updated Paneer Tikka",
        price: 299,
        category: "Main Course",
      });

    expect(response.status).toBe(200);

    expect(response.body.success).toBe(true);

    expect(response.body.message).toBe(
      "Menu item updated successfully",
    );

    expect(response.body.data).toMatchObject({
      name: "Updated Paneer Tikka",
      price: 299,
      category: "Main Course",
    });

    const updated = await MenuItem.findById(
      item._id,
    );

    expect(updated?.price).toBe(299);
  });

  it("should allow updating menu item availability", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const restaurant =
      await createTestRestaurant();

    const item = await createTestMenuItem(
      String(restaurant._id),
    );

    const response = await request(app)
      .patch(`/api/menu/${item._id}`)
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send({
        isAvailable: false,
      });

    expect(response.status).toBe(200);

    expect(response.body.data.isAvailable)
      .toBe(false);

    const updated = await MenuItem.findById(
      item._id,
    );

    expect(updated?.isAvailable).toBe(false);
  });

  it("should allow making an unavailable item available", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const restaurant =
      await createTestRestaurant();

    const item = await createTestMenuItem(
      String(restaurant._id),
      {
        isAvailable: false,
      },
    );

    const response = await request(app)
      .patch(`/api/menu/${item._id}`)
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send({
        isAvailable: true,
      });

    expect(response.status).toBe(200);

    expect(response.body.data.isAvailable)
      .toBe(true);
  });

  it("should preserve unchanged menu item fields", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const restaurant =
      await createTestRestaurant();

    const item = await createTestMenuItem(
      String(restaurant._id),
    );

    const response = await request(app)
      .patch(`/api/menu/${item._id}`)
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send({
        price: 350,
      });

    expect(response.status).toBe(200);

    expect(response.body.data).toMatchObject({
      name: TEST_MENU_ITEM.name,

      description: TEST_MENU_ITEM.description,

      image: TEST_MENU_ITEM.image,

      category: TEST_MENU_ITEM.category,

      restaurantId: String(restaurant._id),

      price: 350,
    });
  });

  it("should reject empty update requests", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const restaurant =
      await createTestRestaurant();

    const item = await createTestMenuItem(
      String(restaurant._id),
    );

    const response = await request(app)
      .patch(`/api/menu/${item._id}`)
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send({});

    expect(response.status).toBe(400);
  });

  it("should reject negative price updates", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const restaurant =
      await createTestRestaurant();

    const item = await createTestMenuItem(
      String(restaurant._id),
    );

    const response = await request(app)
      .patch(`/api/menu/${item._id}`)
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send({
        price: -100,
      });

    expect(response.status).toBe(400);

    const unchanged = await MenuItem.findById(
      item._id,
    );

    expect(unchanged?.price)
      .toBe(TEST_MENU_ITEM.price);
  });

  it("should prevent changing the restaurant association", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const firstRestaurant =
      await createTestRestaurant();

    const secondRestaurant =
      await createTestRestaurant();

    const item = await createTestMenuItem(
      String(firstRestaurant._id),
    );

    const response = await request(app)
      .patch(`/api/menu/${item._id}`)
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send({
        restaurantId:
          String(secondRestaurant._id),
      });

    expect(response.status).toBe(400);

    const unchanged = await MenuItem.findById(
      item._id,
    );

    expect(String(unchanged?.restaurantId))
      .toBe(String(firstRestaurant._id));
  });

  it("should reject direct imagePublicId updates", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const restaurant =
      await createTestRestaurant();

    const item = await createTestMenuItem(
      String(restaurant._id),
    );

    const response = await request(app)
      .patch(`/api/menu/${item._id}`)
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send({
        imagePublicId: "unauthorized-image",
      });

    expect(response.status).toBe(400);
  });

  it("should reject invalid menu item IDs", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const response = await request(app)
      .patch("/api/menu/invalid-id")
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send({
        price: 299,
      });

    expect(response.status).toBe(400);
  });

  it("should return 404 for a nonexistent menu item", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const id = new mongoose.Types.ObjectId();

    const response = await request(app)
      .patch(`/api/menu/${id}`)
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send({
        price: 299,
      });

    expect(response.status).toBe(404);

    expect(response.body.message)
      .toBe("Menu item not found");
  });

  it("should reject unauthenticated updates", async () => {
    const restaurant =
      await createTestRestaurant();

    const item = await createTestMenuItem(
      String(restaurant._id),
    );

    const response = await request(app)
      .patch(`/api/menu/${item._id}`)
      .set("Origin", TEST_ORIGIN)
      .send({
        price: 1,
      });

    expect(response.status).toBe(401);
  });

  it.each([
    "customer",
    "restaurant_owner",
    "delivery_partner",
  ] as const)(
    "should reject admin menu updates by %s",
    async (role) => {
      const { cookie } =
        await createAuthenticatedUser(role);

      const restaurant =
        await createTestRestaurant();

      const item = await createTestMenuItem(
        String(restaurant._id),
      );

      const response = await request(app)
        .patch(`/api/menu/${item._id}`)
        .set("Origin", TEST_ORIGIN)
        .set("Cookie", cookie)
        .send({
          price: 1,
        });

      expect(response.status).toBe(403);

      const unchanged = await MenuItem.findById(
        item._id,
      );

      expect(unchanged?.price)
        .toBe(TEST_MENU_ITEM.price);
    },
  );

  it("should reject updates without a trusted origin", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const restaurant =
      await createTestRestaurant();

    const item = await createTestMenuItem(
      String(restaurant._id),
    );

    const response = await request(app)
      .patch(`/api/menu/${item._id}`)
      .set("Cookie", cookie)
      .send({
        price: 299,
      });

    expect(response.status).toBe(403);
  });
});

// ======================================
// DELETE MENU ITEM
// ======================================

describe("DELETE /api/menu/:id", () => {
  it("should allow an admin to delete a menu item", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const restaurant =
      await createTestRestaurant();

    const item = await createTestMenuItem(
      String(restaurant._id),
    );

    const response = await request(app)
      .delete(`/api/menu/${item._id}`)
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie);

    expect(response.status).toBe(200);

    expect(response.body.success).toBe(true);

    expect(response.body.message).toBe(
      "Menu item deleted successfully",
    );

    const deleted = await MenuItem.findById(
      item._id,
    );

    expect(deleted).toBeNull();
  });

  it("should preserve other menu items after deletion", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const restaurant =
      await createTestRestaurant();

    const firstItem = await createTestMenuItem(
      String(restaurant._id),
    );

    const secondItem = await createTestMenuItem(
      String(restaurant._id),
      {
        name: "Veg Pizza",
      },
    );

    const response = await request(app)
      .delete(`/api/menu/${firstItem._id}`)
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie);

    expect(response.status).toBe(200);

    expect(
      await MenuItem.findById(firstItem._id),
    ).toBeNull();

    expect(
      await MenuItem.findById(secondItem._id),
    ).not.toBeNull();

    expect(
      await Restaurant.findById(restaurant._id),
    ).not.toBeNull();
  });

  it("should reject invalid menu item IDs", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const response = await request(app)
      .delete("/api/menu/invalid-id")
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie);

    expect(response.status).toBe(400);
  });

  it("should return 404 for a nonexistent menu item", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const id = new mongoose.Types.ObjectId();

    const response = await request(app)
      .delete(`/api/menu/${id}`)
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie);

    expect(response.status).toBe(404);

    expect(response.body.message)
      .toBe("Menu item not found");
  });

  it("should reject unauthenticated deletion", async () => {
    const restaurant =
      await createTestRestaurant();

    const item = await createTestMenuItem(
      String(restaurant._id),
    );

    const response = await request(app)
      .delete(`/api/menu/${item._id}`)
      .set("Origin", TEST_ORIGIN);

    expect(response.status).toBe(401);

    expect(await MenuItem.countDocuments())
      .toBe(1);
  });

  it.each([
    "customer",
    "restaurant_owner",
    "delivery_partner",
  ] as const)(
    "should reject admin menu deletion by %s",
    async (role) => {
      const { cookie } =
        await createAuthenticatedUser(role);

      const restaurant =
        await createTestRestaurant();

      const item = await createTestMenuItem(
        String(restaurant._id),
      );

      const response = await request(app)
        .delete(`/api/menu/${item._id}`)
        .set("Origin", TEST_ORIGIN)
        .set("Cookie", cookie);

      expect(response.status).toBe(403);

      expect(await MenuItem.countDocuments())
        .toBe(1);
    },
  );

  it("should reject deletion without a trusted origin", async () => {
    const { cookie } =
      await createAuthenticatedUser("admin");

    const restaurant =
      await createTestRestaurant();

    const item = await createTestMenuItem(
      String(restaurant._id),
    );

    const response = await request(app)
      .delete(`/api/menu/${item._id}`)
      .set("Cookie", cookie);

    expect(response.status).toBe(403);

    expect(await MenuItem.countDocuments())
      .toBe(1);
  });
});
