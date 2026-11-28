
export const FRONTEND_URL =
  "http://localhost:3100";

export const BACKEND_URL =
  "http://localhost:5100";

export const AUTH_COOKIE_NAME =
  "foodnest_token";

export const TEST_PASSWORD =
  "FoodNest@E2E123";

export type TestUserRole =
  | "customer"
  | "admin"
  | "restaurant_owner"
  | "delivery_partner";

export interface TestUser {
  name: string;
  email: string;
  password: string;
  role: TestUserRole;
}

// ======================================
// SEEDED TEST ACCOUNTS
// ======================================

export const TEST_USERS = {
  customer: {
    name: "E2E Customer",

    email: "customer@foodnest.example",

    password: TEST_PASSWORD,

    role: "customer",
  },

  admin: {
    name: "E2E Admin",

    email: "admin@foodnest.example",

    password: TEST_PASSWORD,

    role: "admin",
  },

  owner: {
    name: "E2E Restaurant Owner",

    email: "owner@foodnest.example",

    password: TEST_PASSWORD,

    role: "restaurant_owner",
  },

  delivery: {
    name: "E2E Delivery Partner",

    email: "delivery@foodnest.example",

    password: TEST_PASSWORD,

    role: "delivery_partner",
  },
} satisfies Record<string, TestUser>;
