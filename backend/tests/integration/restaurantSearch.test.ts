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

import app from "../../src/app";

import Restaurant from "../../src/models/Restaurant";
import MenuItem from "../../src/models/MenuItem";

import {
  connectTestDB,
  clearTestDB,
  disconnectTestDB,
} from "../setup/database";

import { createTestRestaurant } from "../setup/restaurantHelpers";

import { createTestMenuItem } from "../setup/menuHelpers";

const BASE_URL = "/api/restaurants";

// ======================================
// DATABASE SETUP
// ======================================

beforeAll(async () => {
  await connectTestDB();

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
// SEARCH TEST DATA
// ======================================

beforeEach(async () => {
  const indian = await createTestRestaurant({
    name: "Royal Indian Kitchen",
    cuisine: "Indian",
    rating: 4.8,
    city: "Udaipur",
    area: "Hiran Magri",
    deliveryAreas: ["Hiran Magri", "Surajpole"],
    deliveryTime: "20-30 mins",
    description: "Traditional Indian food",
  });

  const italian = await createTestRestaurant({
    name: "Italian Pizza House",
    cuisine: "Italian",
    rating: 4.2,
    city: "Udaipur",
    area: "Fatehpura",
    deliveryAreas: ["Fatehpura"],
    deliveryTime: "30-40 mins",
    description: "Authentic Italian cuisine",
  });

  const chinese = await createTestRestaurant({
    name: "Chinese Express",
    cuisine: "Chinese",
    rating: 3.5,
    city: "Jaipur",
    area: "Malviya Nagar",
    deliveryAreas: ["Malviya Nagar"],
    deliveryTime: "15-25 mins",
    description: "Asian street food",
  });

  await createTestMenuItem(String(indian._id), {
    name: "Paneer Tikka",
    description: "Grilled cottage cheese with spices",
    price: 200,
    category: "Starters",
    isAvailable: true,
  });

  await createTestMenuItem(String(indian._id), {
    name: "Dal Makhani",
    description: "Creamy black lentils",
    price: 300,
    category: "Main Course",
    isAvailable: true,
  });

  await createTestMenuItem(String(italian._id), {
    name: "Margherita Pizza",
    description: "Pizza with tomato and mozzarella",
    price: 450,
    category: "Pizza",
    isAvailable: true,
  });

  await createTestMenuItem(String(chinese._id), {
    name: "Veg Noodles",
    description: "Stir-fried vegetable noodles",
    price: 100,
    category: "Noodles",
    isAvailable: true,
  });

  await createTestMenuItem(String(chinese._id), {
    name: "Special Unavailable Burger",
    description: "Vegetable burger",
    price: 50,
    category: "Burger",
    isAvailable: false,
  });
});

// ======================================
// RESPONSE HELPER
// ======================================

function getNames(data: Array<{ name: string }>): string[] {
  return data.map((item) => item.name);
}

// ======================================
// SEARCH TESTING
// ======================================

describe("Restaurant search", () => {
  it.each([
    ["Royal", "Royal Indian Kitchen"],
    ["royal", "Royal Indian Kitchen"],
    ["  Royal  ", "Royal Indian Kitchen"],
    ["Italian", "Italian Pizza House"],
    ["Asian street food", "Chinese Express"],
    ["Paneer Tikka", "Royal Indian Kitchen"],
    ["Margherita", "Italian Pizza House"],
    ["Noodles", "Chinese Express"],
  ])("should search for %s", async (search, expectedName) => {
    const response = await request(app).get(BASE_URL).query({ search });

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(1);

    expect(response.body.data[0].name).toBe(expectedName);
  });

  it("should exclude unavailable menu items from search", async () => {
    const response = await request(app).get(BASE_URL).query({
      search: "Special Unavailable Burger",
    });

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(0);
    expect(response.body.data).toEqual([]);
  });

  it("should return empty results for unknown search terms", async () => {
    const response = await request(app).get(BASE_URL).query({
      search: "Nonexistent Restaurant",
    });

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([]);
  });

  it("should treat regex characters as literal text", async () => {
    const response = await request(app).get(BASE_URL).query({
      search: ".*",
    });

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(0);
  });
});

// ======================================
// RESTAURANT FILTERS
// ======================================

describe("Restaurant filters", () => {
  it.each([
    ["Indian", "Royal Indian Kitchen"],
    ["italian", "Italian Pizza House"],
    ["Chinese", "Chinese Express"],
  ])("should filter by cuisine: %s", async (cuisine, expectedName) => {
    const response = await request(app).get(BASE_URL).query({ cuisine });

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(1);

    expect(response.body.data[0].name).toBe(expectedName);
  });

  it("should support the all-cuisines option", async () => {
    const response = await request(app).get(BASE_URL).query({ cuisine: "all" });

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(3);
  });

  it("should filter restaurants by city", async () => {
    const response = await request(app)
      .get(BASE_URL)
      .query({ city: "udaipur" });

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(2);

    expect(getNames(response.body.data)).toEqual([
      "Royal Indian Kitchen",
      "Italian Pizza House",
    ]);
  });

  it("should filter restaurants by delivery area", async () => {
    const response = await request(app).get(BASE_URL).query({
      city: "Udaipur",
      area: "Surajpole",
    });

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(1);

    expect(response.body.data[0].name).toBe("Royal Indian Kitchen");
  });

  it("should filter restaurants by minimum rating", async () => {
    const response = await request(app).get(BASE_URL).query({
      minRating: 4,
    });

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(2);
  });

  it("should support combined restaurant filters", async () => {
    const response = await request(app).get(BASE_URL).query({
      city: "Udaipur",
      cuisine: "Indian",
      minRating: 4.5,
    });

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(1);

    expect(response.body.data[0].name).toBe("Royal Indian Kitchen");
  });
});

// ======================================
// PRICE FILTERS
// ======================================

describe("Restaurant price filters", () => {
  it("should filter by minimum price", async () => {
    const response = await request(app).get(BASE_URL).query({ minPrice: 400 });

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(1);

    expect(response.body.data[0].name).toBe("Italian Pizza House");
  });

  it("should filter by maximum price", async () => {
    const response = await request(app).get(BASE_URL).query({ maxPrice: 150 });

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(1);

    expect(response.body.data[0].name).toBe("Chinese Express");
  });

  it("should support a price range", async () => {
    const response = await request(app).get(BASE_URL).query({
      minPrice: 150,
      maxPrice: 350,
    });

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(1);

    expect(response.body.data[0].name).toBe("Royal Indian Kitchen");
  });

  it("should include exact price boundaries", async () => {
    const response = await request(app).get(BASE_URL).query({
      minPrice: 200,
      maxPrice: 200,
    });

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(1);
  });

  it("should exclude unavailable items from price filtering", async () => {
    const response = await request(app).get(BASE_URL).query({ maxPrice: 60 });

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(0);
  });

  it("should combine menu search with price filtering", async () => {
    const response = await request(app).get(BASE_URL).query({
      search: "Paneer",
      maxPrice: 250,
    });

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(1);

    expect(response.body.data[0].name).toBe("Royal Indian Kitchen");
  });

  it("should require the matching food item to satisfy the price filter", async () => {
    const response = await request(app).get(BASE_URL).query({
      search: "Paneer",
      minPrice: 250,
    });

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(0);
  });

  it("should combine restaurant name search with available item prices", async () => {
    const response = await request(app).get(BASE_URL).query({
      search: "Royal",
      minPrice: 250,
    });

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(1);
  });

  it("should calculate available menu price statistics", async () => {
    const response = await request(app).get(BASE_URL).query({
      cuisine: "Chinese",
    });

    expect(response.status).toBe(200);

    expect(response.body.data[0]).toMatchObject({
      startingPrice: 100,
      maximumPrice: 100,
      availableMenuItems: 1,
    });
  });
});

// ======================================
// SORTING
// ======================================

describe("Restaurant sorting", () => {
  it.each([
    {
      sort: "rating_desc",
      expected: [
        "Royal Indian Kitchen",
        "Italian Pizza House",
        "Chinese Express",
      ],
    },
    {
      sort: "rating_asc",
      expected: [
        "Chinese Express",
        "Italian Pizza House",
        "Royal Indian Kitchen",
      ],
    },
    {
      sort: "name_asc",
      expected: [
        "Chinese Express",
        "Italian Pizza House",
        "Royal Indian Kitchen",
      ],
    },
    {
      sort: "name_desc",
      expected: [
        "Royal Indian Kitchen",
        "Italian Pizza House",
        "Chinese Express",
      ],
    },
    {
      sort: "price_asc",
      expected: [
        "Chinese Express",
        "Royal Indian Kitchen",
        "Italian Pizza House",
      ],
    },
    {
      sort: "price_desc",
      expected: [
        "Italian Pizza House",
        "Royal Indian Kitchen",
        "Chinese Express",
      ],
    },
    {
      sort: "delivery_asc",
      expected: [
        "Chinese Express",
        "Royal Indian Kitchen",
        "Italian Pizza House",
      ],
    },
  ])("should support $sort sorting", async ({ sort, expected }) => {
    const response = await request(app).get(BASE_URL).query({ sort });

    expect(response.status).toBe(200);

    expect(getNames(response.body.data)).toEqual(expected);
  });

  it("should support newest-first sorting", async () => {
    const newest = await createTestRestaurant({
      name: "Newest Restaurant",
    });

    await Restaurant.updateOne(
      { _id: newest._id },
      {
        $set: {
          createdAt: new Date("2099-01-01"),
        },
      },
      {
        timestamps: false,
      },
    );

    const response = await request(app).get(BASE_URL).query({ sort: "newest" });

    expect(response.status).toBe(200);

    expect(response.body.data[0].name).toBe("Newest Restaurant");
  });

  it("should place restaurants without available menu items last when sorting by price", async () => {
    await createTestRestaurant({
      name: "Empty Menu Restaurant",
    });

    const response = await request(app)
      .get(BASE_URL)
      .query({ sort: "price_asc" });

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(4);

    expect(response.body.data[3].name).toBe("Empty Menu Restaurant");
  });
});

// ======================================
// PAGINATION
// ======================================

describe("Restaurant pagination", () => {
  it("should preserve unpaginated responses", async () => {
    const response = await request(app).get(BASE_URL);

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(3);
    expect(response.body.pagination).toBeUndefined();
  });

  it("should return the first page", async () => {
    const response = await request(app).get(BASE_URL).query({
      page: 1,
      limit: 2,
    });

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(2);

    expect(response.body.pagination).toMatchObject({
      total: 3,
      page: 1,
      limit: 2,
      totalPages: 2,
      hasNextPage: true,
      hasPreviousPage: false,
    });
  });

  it("should return the second page", async () => {
    const response = await request(app).get(BASE_URL).query({
      page: 2,
      limit: 2,
    });

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(1);

    expect(response.body.data[0].name).toBe("Chinese Express");

    expect(response.body.pagination).toMatchObject({
      total: 3,
      page: 2,
      limit: 2,
      totalPages: 2,
      hasNextPage: false,
      hasPreviousPage: true,
    });
  });

  it("should return empty results beyond the last page", async () => {
    const response = await request(app).get(BASE_URL).query({
      page: 10,
      limit: 2,
    });

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([]);
    expect(response.body.pagination.total).toBe(3);
  });

  it("should paginate filtered results", async () => {
    const response = await request(app).get(BASE_URL).query({
      city: "Udaipur",
      page: 1,
      limit: 1,
    });

    expect(response.status).toBe(200);
    expect(response.body.count).toBe(1);
    expect(response.body.pagination.total).toBe(2);
    expect(response.body.pagination.totalPages).toBe(2);
  });

  it("should use the default pagination limit", async () => {
    const response = await request(app).get(BASE_URL).query({ page: 1 });

    expect(response.status).toBe(200);
    expect(response.body.pagination.limit).toBe(12);
  });

  it("should return pagination metadata for empty results", async () => {
    const response = await request(app).get(BASE_URL).query({
      search: "Nonexistent",
      page: 1,
      limit: 10,
    });

    expect(response.status).toBe(200);

    expect(response.body.pagination).toMatchObject({
      total: 0,
      totalPages: 0,
      hasNextPage: false,
      hasPreviousPage: false,
    });
  });
});

// ======================================
// QUERY VALIDATION
// ======================================

describe("Restaurant query validation", () => {
  it.each([
    { minRating: -1 },
    { minRating: 6 },
    { minRating: "invalid" },
    { minPrice: -100 },
    { maxPrice: -100 },
    { minPrice: "invalid" },
    { maxPrice: "invalid" },
    { minPrice: 500, maxPrice: 100 },
    { page: 0 },
    { page: -1 },
    { page: 1.5 },
    { page: 10001 },
    { page: "invalid" },
    { limit: 0 },
    { limit: 101 },
    { limit: 1.5 },
    { limit: "invalid" },
    { sort: "invalid-sort" },
    { sort: "toString" },
    { search: "a".repeat(101) },
    { cuisine: "a".repeat(101) },
    { city: "a".repeat(101) },
    { area: "Surajpole" },
    { city: "Udaipur", area: "a".repeat(101) },
  ])("should reject invalid query: %j", async (query) => {
    const response = await request(app).get(BASE_URL).query(query);

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
  });
});
