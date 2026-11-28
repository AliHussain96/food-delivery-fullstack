import mongoose from "mongoose";

import Restaurant from "../../src/models/Restaurant";
import MenuItem from "../../src/models/MenuItem";
import Address from "../../src/models/Address";
import Order from "../../src/models/Orders";

import type {
  IOrder,
} from "../../src/models/Orders";

import {
  calculateOrderTotal,
} from "../../src/utils/calculateOrderTotal";

// ======================================
// DATABASE SAFETY
// ======================================

function ensureTestDatabase(): void {
  if (
    process.env.NODE_ENV !== "test" ||
    mongoose.connection.name !== "foodnest_test" ||
    mongoose.connection.readyState !== 1
  ) {
    throw new Error(
      "Order helpers require the test database",
    );
  }
}

// ======================================
// CHECKOUT FIXTURE
// ======================================

export async function createCheckoutFixture() {
  ensureTestDatabase();

  const restaurant = await Restaurant.create({
    name: "Checkout Restaurant",
    cuisine: "Indian",
    description: "Fresh Indian food",
    deliveryTime: "25-35 mins",
    image: "https://example.com/restaurant.jpg",
    city: "Udaipur",
    area: "Hiran Magri",
    deliveryAreas: [
      "Hiran Magri",
      "Surajpole",
    ],
  });

  const firstItem = await MenuItem.create({
    restaurantId: restaurant._id,
    name: "Paneer Tikka",
    description: "Grilled cottage cheese",
    price: 200,
    image: "https://example.com/paneer.jpg",
    category: "Starters",
    isAvailable: true,
  });

  const secondItem = await MenuItem.create({
    restaurantId: restaurant._id,
    name: "Dal Makhani",
    description: "Creamy black lentils",
    price: 150,
    image: "https://example.com/dal.jpg",
    category: "Main Course",
    isAvailable: true,
  });

  return {
    restaurant,
    firstItem,
    secondItem,
    restaurantId: String(restaurant._id),
    firstItemId: String(firstItem._id),
    secondItemId: String(secondItem._id),
  };
}

// ======================================
// ORDER REQUEST PAYLOAD
// ======================================

export function createOrderPayload(
  menuItemId: string,
  overrides: Record<string, unknown> = {},
) {
  return {
    customerName: "Test Customer",
    phone: "9876543210",
    address: "123 Test Street",
    city: "Udaipur",
    area: "Hiran Magri",
    paymentMethod: "COD",
    items: [
      {
        menuItemId,
        quantity: 1,
      },
    ],
    ...overrides,
  };
}

// ======================================
// SAVED ADDRESS
// ======================================

export async function createTestAddress(
  userId: string,
  overrides: Record<string, unknown> = {},
) {
  ensureTestDatabase();

  return Address.create({
    userId,
    label: "Home",
    fullName: "Saved Address Customer",
    phone: "9876543210",
    addressLine: "456 Test Street",
    area: "Hiran Magri",
    city: "Udaipur",
    state: "Rajasthan",
    pincode: "313001",
    isDefault: false,
    ...overrides,
  });
}

// ======================================
// DATABASE ORDER FIXTURE
// ======================================

export async function createTestOrder(
  userId: string,
  restaurantId: string,
  menuItemId: string,
  overrides: Partial<IOrder> = {},
) {
  ensureTestDatabase();

  const pricing = calculateOrderTotal(200, 0);

  return Order.create({
    userId,
    restaurantId,
    customerName: "Test Customer",
    phone: "9876543210",
    address: "123 Test Street",
    items: [
      {
        menuItemId,
        name: "Paneer Tikka",
        price: 200,
        quantity: 1,
      },
    ],
    ...pricing,
    paymentMethod: "COD",
    paymentStatus: "pending",
    status: "pending",
    ...overrides,
  });
}
