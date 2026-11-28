import {
  describe,
  expect,
  it,
  vi,
} from "vitest";

import type {
  Response,
} from "express";

import type {
  UserRole,
} from "../../src/models/User";

import {
  authorizeRoles,
  adminOnly,
  restaurantOwnerOnly,
  restaurantManagementAccess,
  deliveryPartnerOnly,
  customerOnly,
  type AuthRequest,
} from "../../src/middleware/authMiddleware";

// ======================================
// TEST CONSTANTS
// ======================================

const USER_ID =
  "507f1f77bcf86cd799439011";

const USER_ROLES: UserRole[] = [
  "customer",
  "restaurant_owner",
  "delivery_partner",
  "admin",
];

// ======================================
// MOCK REQUEST AND RESPONSE
// ======================================

function createMocks(
  role?: UserRole,

  authenticated = true,
) {
  const req = {
    userId: authenticated
      ? USER_ID
      : undefined,

    userRole: role,
  } as AuthRequest;

  const res = {
    status: vi.fn().mockReturnThis(),

    json: vi.fn().mockReturnThis(),
  } as unknown as Response;

  const next = vi.fn();

  return {
    req,
    res,
    next,
  };
}

// ======================================
// GENERIC ROLE AUTHORIZATION
// ======================================

describe("Generic role authorization", () => {
  it("should reject unauthenticated requests", () => {
    const { req, res, next } =
      createMocks(undefined, false);

    authorizeRoles("admin")(
      req,
      res,
      next,
    );

    expect(res.status).toHaveBeenCalledWith(
      401,
    );

    expect(res.json).toHaveBeenCalledWith({
      success: false,

      message: "Authentication required",
    });

    expect(next).not.toHaveBeenCalled();
  });

  it("should reject requests without a role", () => {
    const { req, res, next } =
      createMocks();

    authorizeRoles("admin")(
      req,
      res,
      next,
    );

    expect(res.status).toHaveBeenCalledWith(
      401,
    );

    expect(next).not.toHaveBeenCalled();
  });

  it("should reject requests without a user ID", () => {
    const { req, res, next } =
      createMocks("admin", false);

    authorizeRoles("admin")(
      req,
      res,
      next,
    );

    expect(res.status).toHaveBeenCalledWith(
      401,
    );

    expect(next).not.toHaveBeenCalled();
  });

  it("should accept an authorized role", () => {
    const { req, res, next } =
      createMocks("admin");

    authorizeRoles("admin")(
      req,
      res,
      next,
    );

    expect(next).toHaveBeenCalledOnce();

    expect(res.status).not.toHaveBeenCalled();
  });

  it("should reject an unauthorized role", () => {
    const { req, res, next } =
      createMocks("customer");

    authorizeRoles("admin")(
      req,
      res,
      next,
    );

    expect(res.status).toHaveBeenCalledWith(
      403,
    );

    expect(res.json).toHaveBeenCalledWith({
      success: false,

      message:
        "You do not have permission to access this resource",
    });

    expect(next).not.toHaveBeenCalled();
  });

  it.each([
    "admin",
    "restaurant_owner",
  ] as UserRole[])(
    "should support multiple authorized roles: %s",
    (role) => {
      const { req, res, next } =
        createMocks(role);

      authorizeRoles(
        "admin",
        "restaurant_owner",
      )(req, res, next);

      expect(next).toHaveBeenCalledOnce();
    },
  );

  it("should reject access when no roles are allowed", () => {
    const { req, res, next } =
      createMocks("admin");

    authorizeRoles()(req, res, next);

    expect(res.status).toHaveBeenCalledWith(
      403,
    );

    expect(next).not.toHaveBeenCalled();
  });
});

// ======================================
// ADMIN AUTHORIZATION
// ======================================

describe("Admin authorization", () => {
  it.each(USER_ROLES)(
    "should enforce admin permissions for %s",
    (role) => {
      const { req, res, next } =
        createMocks(role);

      adminOnly(req, res, next);

      if (role === "admin") {
        expect(next).toHaveBeenCalledOnce();

        expect(res.status)
          .not.toHaveBeenCalled();
      } else {
        expect(res.status)
          .toHaveBeenCalledWith(403);

        expect(next).not.toHaveBeenCalled();
      }
    },
  );
});

// ======================================
// RESTAURANT OWNER AUTHORIZATION
// ======================================

describe("Restaurant owner authorization", () => {
  it.each(USER_ROLES)(
    "should enforce restaurant owner permissions for %s",
    (role) => {
      const { req, res, next } =
        createMocks(role);

      restaurantOwnerOnly(
        req,
        res,
        next,
      );

      if (role === "restaurant_owner") {
        expect(next).toHaveBeenCalledOnce();

        expect(res.status)
          .not.toHaveBeenCalled();
      } else {
        expect(res.status)
          .toHaveBeenCalledWith(403);

        expect(next).not.toHaveBeenCalled();
      }
    },
  );
});

// ======================================
// RESTAURANT MANAGEMENT AUTHORIZATION
// ======================================

describe("Restaurant management authorization", () => {
  it.each(USER_ROLES)(
    "should enforce restaurant management permissions for %s",
    (role) => {
      const { req, res, next } =
        createMocks(role);

      restaurantManagementAccess(
        req,
        res,
        next,
      );

      if (
        role === "restaurant_owner" ||
        role === "admin"
      ) {
        expect(next).toHaveBeenCalledOnce();

        expect(res.status)
          .not.toHaveBeenCalled();
      } else {
        expect(res.status)
          .toHaveBeenCalledWith(403);

        expect(next).not.toHaveBeenCalled();
      }
    },
  );
});

// ======================================
// DELIVERY PARTNER AUTHORIZATION
// ======================================

describe("Delivery partner authorization", () => {
  it.each(USER_ROLES)(
    "should enforce delivery partner permissions for %s",
    (role) => {
      const { req, res, next } =
        createMocks(role);

      deliveryPartnerOnly(
        req,
        res,
        next,
      );

      if (role === "delivery_partner") {
        expect(next).toHaveBeenCalledOnce();

        expect(res.status)
          .not.toHaveBeenCalled();
      } else {
        expect(res.status)
          .toHaveBeenCalledWith(403);

        expect(next).not.toHaveBeenCalled();
      }
    },
  );
});

// ======================================
// CUSTOMER AUTHORIZATION
// ======================================

describe("Customer authorization", () => {
  it.each(USER_ROLES)(
    "should enforce customer permissions for %s",
    (role) => {
      const { req, res, next } =
        createMocks(role);

      customerOnly(req, res, next);

      if (role === "customer") {
        expect(next).toHaveBeenCalledOnce();

        expect(res.status)
          .not.toHaveBeenCalled();
      } else {
        expect(res.status)
          .toHaveBeenCalledWith(403);

        expect(next).not.toHaveBeenCalled();
      }
    },
  );
});
