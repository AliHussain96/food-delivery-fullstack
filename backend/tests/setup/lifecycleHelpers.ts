import mongoose from "mongoose";

import Restaurant from "../../src/models/Restaurant";
import MenuItem from "../../src/models/MenuItem";
import Order, { type IOrder } from "../../src/models/Orders";

import {
  createAuthenticatedUser,
} from "./authHelpers";

export async function createLifecycleFixture() {
  if (
    process.env.NODE_ENV !== "test" ||
    mongoose.connection.name !== "foodnest_test"
  ) {
    throw new Error("Lifecycle fixtures require the test database");
  }

  const customer =
    await createAuthenticatedUser("customer");

  const owner =
    await createAuthenticatedUser("restaurant_owner");

  const otherOwner =
    await createAuthenticatedUser("restaurant_owner");

  const admin =
    await createAuthenticatedUser("admin");

  const partner =
    await createAuthenticatedUser("delivery_partner");

  const otherPartner =
    await createAuthenticatedUser("delivery_partner");

  const restaurant = await Restaurant.create({
    name: "FoodNest Lifecycle Restaurant",
    cuisine: "Indian",
    description: "Test restaurant",
    deliveryTime: "25-35 mins",
    image: "https://example.com/restaurant.jpg",
    rating: 4.5,
    totalReviews: 10,
    ownerId: owner.userId,
    city: "Udaipur",
    area: "Hiran Magri",
    deliveryAreas: ["Hiran Magri"],
  });

  const otherRestaurant = await Restaurant.create({
    name: "Other Restaurant",
    cuisine: "Indian",
    description: "Another test restaurant",
    deliveryTime: "30-40 mins",
    image: "https://example.com/other.jpg",
    ownerId: otherOwner.userId,
    city: "Udaipur",
    area: "Hiran Magri",
    deliveryAreas: ["Hiran Magri"],
  });

  const menuItem = await MenuItem.create({
    restaurantId: restaurant._id,
    name: "Paneer Tikka",
    description: "Fresh paneer tikka",
    price: 200,
    image: "https://example.com/paneer.jpg",
    category: "Starter",
    isAvailable: true,
  });

  const otherMenuItem = await MenuItem.create({
    restaurantId: otherRestaurant._id,
    name: "Veg Burger",
    description: "Fresh vegetable burger",
    price: 200,
    image: "https://example.com/burger.jpg",
    category: "Fast Food",
    isAvailable: true,
  });

  return {
    customer,
    owner,
    otherOwner,
    admin,
    partner,
    otherPartner,
    restaurant,
    otherRestaurant,
    menuItem,
    otherMenuItem,
  };
}

export type LifecycleFixture = Awaited<
  ReturnType<typeof createLifecycleFixture>
>;

export async function createLifecycleOrder(
  fixture: LifecycleFixture,
  overrides: Partial<IOrder> = {},
) {
  return Order.create({
    userId: fixture.customer.userId,

    customerName: "Test Customer",
    phone: "9876543210",
    address: "Hiran Magri, Udaipur",

    restaurantId: fixture.restaurant._id,

    items: [
      {
        menuItemId: fixture.menuItem._id,
        name: "Paneer Tikka",
        price: 200,
        quantity: 1,
      },
    ],

    subtotal: 200,
    deliveryFee: 25,
    taxAmount: 0,
    totalAmount: 225,

    paymentMethod: "COD",
    paymentStatus: "pending",

    status: "pending",

    ...overrides,
  });
}

export async function createOtherRestaurantOrder(
  fixture: LifecycleFixture,
  overrides: Partial<IOrder> = {},
) {
  return createLifecycleOrder(fixture, {
    restaurantId: fixture.otherRestaurant._id,

    items: [
      {
        menuItemId: fixture.otherMenuItem._id,
        name: "Veg Burger",
        price: 200,
        quantity: 1,
      },
    ],

    ...overrides,
  });
}
