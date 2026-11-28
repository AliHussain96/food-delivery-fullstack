import { randomUUID } from "node:crypto";

import User, {
  type UserRole,
} from "../../src/models/User";

import {
  generateAuthToken,
} from "../../src/utils/jwtUtils";

import {
  AUTH_COOKIE_NAME,
} from "../../src/config/cookieConfig";

// ======================================
// TEST USER CONFIGURATION
// ======================================

export const TEST_PASSWORD =
  "FoodNest@Test123";

export const TEST_ORIGIN =
  "http://localhost:3000";

// ======================================
// CREATE TEST USER
// ======================================

export async function createTestUser(
  role: UserRole = "customer",
) {
  if (process.env.NODE_ENV !== "test") {
    throw new Error(
      "Test users can only be created in the test environment",
    );
  }

  if (User.db.name !== "foodnest_test") {
    throw new Error(
      "Refusing to create a user outside the test database",
    );
  }

  const user = await User.create({
    name: `Test ${role}`,

    email: `${role}-${randomUUID()}@example.com`,

    password: TEST_PASSWORD,

    role,
  });

  return user;
}

// ======================================
// CREATE AUTHENTICATION TOKEN
// ======================================

export function createTestToken(
  userId: string,
): string {
  return generateAuthToken(userId);
}

// ======================================
// CREATE AUTHENTICATION COOKIE
// ======================================

export function createAuthCookie(
  userId: string,
): string {
  const token = createTestToken(userId);

  return `${AUTH_COOKIE_NAME}=${token}`;
}

// ======================================
// CREATE AUTHENTICATED TEST USER
// ======================================

export async function createAuthenticatedUser(
  role: UserRole = "customer",
) {
  const user = await createTestUser(role);

  const userId = String(user._id);

  const token = createTestToken(userId);

  const cookie =
    `${AUTH_COOKIE_NAME}=${token}`;

  return {
    user,
    userId,
    token,
    cookie,
    password: TEST_PASSWORD,
  };
}
