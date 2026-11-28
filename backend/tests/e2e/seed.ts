
import mongoose from "mongoose";

import User from "../../src/models/User";

import type {
  UserRole,
} from "../../src/models/User";

const TEST_PASSWORD = "FoodNest@E2E123";

interface TestAccount {
  name: string;
  email: string;
  role: UserRole;
}

const TEST_ACCOUNTS: TestAccount[] = [
  {
    name: "E2E Customer",
    email: "customer@foodnest.example",
    role: "customer",
  },
  {
    name: "E2E Admin",
    email: "admin@foodnest.example",
    role: "admin",
  },
  {
    name: "E2E Restaurant Owner",
    email: "owner@foodnest.example",
    role: "restaurant_owner",
  },
  {
    name: "E2E Delivery Partner",
    email: "delivery@foodnest.example",
    role: "delivery_partner",
  },
];

// ======================================
// DATABASE SAFETY
// ======================================

function validateTestDatabase(): void {
  if (
    process.env.NODE_ENV !== "test" ||
    mongoose.connection.name !==
      "foodnest_test" ||
    mongoose.connection.readyState !== 1
  ) {
    throw new Error(
      "Refusing to seed a non-test database",
    );
  }
}

// ======================================
// SEED E2E USERS
// ======================================

export async function seedE2EUsers():
  Promise<void> {
  validateTestDatabase();

  for (const account of TEST_ACCOUNTS) {
    const existingUser =
      await User.findOne({
        email: account.email,
      });

    if (existingUser) {
      if (existingUser.role !== account.role) {
        throw new Error(
          `Unexpected role for ${account.email}`,
        );
      }

      continue;
    }

    await User.create({
      name: account.name,

      email: account.email,

      password: TEST_PASSWORD,

      role: account.role,
    });

    console.log(
      `Created E2E user: ${account.role}`,
    );
  }

  console.log(
    "E2E authentication seed completed",
  );
}
