import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
} from "vitest";

import request from "supertest";

import app from "../../src/app";

import User, {
  type UserRole,
} from "../../src/models/User";

import {
  connectTestDB,
  clearTestDB,
  disconnectTestDB,
} from "../setup/database";

import {
  createAuthenticatedUser,
  TEST_ORIGIN,
} from "../setup/authHelpers";

// ======================================
// TEST CONSTANTS
// ======================================

const USER_ROLES: UserRole[] = [
  "customer",
  "restaurant_owner",
  "delivery_partner",
  "admin",
];

const RESOURCE_ID =
  "507f1f77bcf86cd799439011";

// ======================================
// DATABASE SETUP
// ======================================

beforeAll(async () => {
  await connectTestDB();

  await User.init();
});

afterEach(async () => {
  await clearTestDB();
});

afterAll(async () => {
  await disconnectTestDB();
});

// ======================================
// ADMIN API AUTHORIZATION
// ======================================

describe("Admin API authorization", () => {
  it("should reject unauthenticated admin requests", async () => {
    const response = await request(app)
      .get("/api/admin/orders");

    expect(response.status).toBe(401);
  });

  it.each(USER_ROLES)(
    "should enforce admin order permissions for %s",
    async (role) => {
      const { cookie } =
        await createAuthenticatedUser(role);

      const response = await request(app)
        .get("/api/admin/orders")
        .set("Cookie", cookie);

      expect(response.status).toBe(
        role === "admin" ? 200 : 403,
      );
    },
  );

  it.each([
    "customer",
    "restaurant_owner",
    "delivery_partner",
  ] as const)(
    "should prevent %s from updating admin order status",
    async (role) => {
      const { cookie } =
        await createAuthenticatedUser(role);

      const response = await request(app)
        .patch(
          `/api/admin/orders/${RESOURCE_ID}/status`,
        )
        .set("Origin", TEST_ORIGIN)
        .set("Cookie", cookie)
        .send({
          status: "confirmed",
        });

      expect(response.status).toBe(403);
    },
  );
});

// ======================================
// RESTAURANT OWNER API AUTHORIZATION
// ======================================

describe("Restaurant owner API authorization", () => {
  it("should reject unauthenticated owner requests", async () => {
    const response = await request(app)
      .get("/api/owner/restaurants");

    expect(response.status).toBe(401);
  });

  it.each(USER_ROLES)(
    "should enforce restaurant owner permissions for %s",
    async (role) => {
      const { cookie } =
        await createAuthenticatedUser(role);

      const response = await request(app)
        .get("/api/owner/restaurants")
        .set("Cookie", cookie);

      expect(response.status).toBe(
        role === "restaurant_owner"
          ? 200
          : 403,
      );
    },
  );

  it.each([
    "customer",
    "delivery_partner",
    "admin",
  ] as const)(
    "should prevent %s from creating owner restaurants",
    async (role) => {
      const { cookie } =
        await createAuthenticatedUser(role);

      const response = await request(app)
        .post("/api/owner/restaurants")
        .set("Origin", TEST_ORIGIN)
        .set("Cookie", cookie)
        .send({});

      expect(response.status).toBe(403);
    },
  );

  it("should prevent customers from accessing owner orders", async () => {
    const { cookie } =
      await createAuthenticatedUser(
        "customer",
      );

    const response = await request(app)
      .get("/api/owner/orders")
      .set("Cookie", cookie);

    expect(response.status).toBe(403);
  });

  it("should prevent customers from accessing owner analytics", async () => {
    const { cookie } =
      await createAuthenticatedUser(
        "customer",
      );

    const response = await request(app)
      .get("/api/owner/analytics")
      .set("Cookie", cookie);

    expect(response.status).toBe(403);
  });

  it("should prevent customers from assigning delivery partners", async () => {
    const { cookie } =
      await createAuthenticatedUser(
        "customer",
      );

    const response = await request(app)
      .patch(
        `/api/owner/orders/${RESOURCE_ID}/assign`,
      )
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", cookie)
      .send({});

    expect(response.status).toBe(403);
  });
});

// ======================================
// DELIVERY PARTNER API AUTHORIZATION
// ======================================

describe("Delivery partner API authorization", () => {
  it("should reject unauthenticated delivery requests", async () => {
    const response = await request(app)
      .get("/api/delivery/orders");

    expect(response.status).toBe(401);
  });

  it.each(USER_ROLES)(
    "should enforce delivery partner permissions for %s",
    async (role) => {
      const { cookie } =
        await createAuthenticatedUser(role);

      const response = await request(app)
        .get("/api/delivery/orders")
        .set("Cookie", cookie);

      expect(response.status).toBe(
        role === "delivery_partner"
          ? 200
          : 403,
      );
    },
  );

  it.each([
    "customer",
    "restaurant_owner",
    "admin",
  ] as const)(
    "should prevent %s from updating delivery status",
    async (role) => {
      const { cookie } =
        await createAuthenticatedUser(role);

      const response = await request(app)
        .patch(
          `/api/delivery/orders/${RESOURCE_ID}/status`,
        )
        .set("Origin", TEST_ORIGIN)
        .set("Cookie", cookie)
        .send({
          status: "delivered",
        });

      expect(response.status).toBe(403);
    },
  );
});

// ======================================
// CUSTOMER API AUTHORIZATION
// ======================================

describe("Customer API authorization", () => {
  it("should reject unauthenticated delivery availability requests", async () => {
    const response = await request(app)
      .post("/api/delivery/check")
      .set("Origin", TEST_ORIGIN)
      .send({});

    expect(response.status).toBe(401);
  });

  it.each([
    "restaurant_owner",
    "delivery_partner",
    "admin",
  ] as const)(
    "should reject customer-only requests from %s",
    async (role) => {
      const { cookie } =
        await createAuthenticatedUser(role);

      const response = await request(app)
        .post("/api/delivery/check")
        .set("Origin", TEST_ORIGIN)
        .set("Cookie", cookie)
        .send({});

      expect(response.status).toBe(403);
    },
  );
});

// ======================================
// ROLE CHANGE SECURITY
// ======================================

describe("Role change security", () => {
  it("should revoke admin access after a role downgrade", async () => {
    const { userId, cookie } =
      await createAuthenticatedUser(
        "admin",
      );

    const initialResponse =
      await request(app)
        .get("/api/admin/orders")
        .set("Cookie", cookie);

    expect(initialResponse.status).toBe(200);

    await User.findByIdAndUpdate(
      userId,
      {
        $set: {
          role: "customer",
        },
      },
      {
        runValidators: true,
      },
    );

    const response = await request(app)
      .get("/api/admin/orders")
      .set("Cookie", cookie);

    expect(response.status).toBe(403);
  });

  it("should recognize an updated role without issuing another token", async () => {
    const { userId, cookie } =
      await createAuthenticatedUser(
        "customer",
      );

    const initialResponse =
      await request(app)
        .get("/api/admin/orders")
        .set("Cookie", cookie);

    expect(initialResponse.status).toBe(403);

    await User.findByIdAndUpdate(
      userId,
      {
        $set: {
          role: "admin",
        },
      },
      {
        runValidators: true,
      },
    );

    const response = await request(app)
      .get("/api/admin/orders")
      .set("Cookie", cookie);

    expect(response.status).toBe(200);
  });

  it("should reject privileged requests after account deletion", async () => {
    const { userId, cookie } =
      await createAuthenticatedUser(
        "admin",
      );

    await User.findByIdAndDelete(userId);

    const response = await request(app)
      .get("/api/admin/orders")
      .set("Cookie", cookie);

    expect(response.status).toBe(401);
  });
});
