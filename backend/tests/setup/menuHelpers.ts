import mongoose from "mongoose";

import MenuItem from "../../src/models/MenuItem";

import type {
  IMenuItem,
} from "../../src/models/MenuItem";

// ======================================
// DEFAULT MENU TEST DATA
// ======================================

export const TEST_MENU_ITEM = {
  name: "Paneer Tikka",

  description: "Fresh grilled paneer with spices",

  price: 249,

  image: "https://example.com/paneer.jpg",

  category: "Starters",

  isAvailable: true,
};

// ======================================
// GENERATE MENU ITEM PAYLOAD
// ======================================

export function createMenuPayload(
  overrides: Record<string, unknown> = {},
) {
  return {
    ...TEST_MENU_ITEM,

    ...overrides,
  };
}

// ======================================
// CREATE MENU ITEM IN TEST DATABASE
// ======================================

export async function createTestMenuItem(
  restaurantId: string | mongoose.Types.ObjectId,

  overrides: Partial<IMenuItem> = {},
) {
  return MenuItem.create({
    ...createMenuPayload(overrides),

    restaurantId,
  });
}
