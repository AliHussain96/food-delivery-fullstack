import Restaurant from "../../src/models/Restaurant";

import type {
  IRestaurant,
} from "../../src/models/Restaurant";

// ======================================
// DEFAULT RESTAURANT TEST DATA
// ======================================

export const TEST_RESTAURANT = {
  name: "FoodNest Restaurant",

  cuisine: "Indian",

  description: "Fresh and delicious Indian food",

  deliveryTime: "25-35 mins",

  image: "https://example.com/restaurant.jpg",

  rating: 4.5,

  totalReviews: 10,

  city: "Udaipur",

  area: "Hiran Magri",

  deliveryAreas: [
    "Hiran Magri",
    "Surajpole",
  ],
};

// ======================================
// GENERATE RESTAURANT PAYLOAD
// ======================================

export function createRestaurantPayload(
  overrides: Record<string, unknown> = {},
) {
  return {
    ...TEST_RESTAURANT,

    deliveryAreas: [
      ...TEST_RESTAURANT.deliveryAreas,
    ],

    ...overrides,
  };
}

// ======================================
// CREATE RESTAURANT IN TEST DATABASE
// ======================================

export async function createTestRestaurant(
  overrides: Partial<IRestaurant> = {},
) {
  return Restaurant.create(
    createRestaurantPayload(overrides),
  );
}
