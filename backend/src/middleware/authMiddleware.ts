import type {
  Request,
  Response,
  NextFunction,
} from "express";

import jwt from "jsonwebtoken";

import User, {
  type UserRole,
} from "../models/User";

// ======================================
// JWT VERIFICATION
// ======================================

import {
  verifyAuthToken,
} from "../utils/jwtUtils";

// ======================================
// COOKIE CONFIGURATION
// ======================================

import {
  AUTH_COOKIE_NAME,
} from "../config/cookieConfig";

// ======================================
// AUTHENTICATED REQUEST INTERFACE
// ======================================

export interface AuthRequest
  extends Request {
  userId?: string;

  userRole?: UserRole;
}

// ======================================
// AUTHENTICATED USER INTERFACE
// ======================================

interface AuthenticatedUser {
  userId: string;

  userRole: UserRole;
}

// ======================================
// RESOLVE AUTHENTICATED USER
// ======================================

async function resolveAuthenticatedUser(
  token: string,
): Promise<AuthenticatedUser | null> {
  // Verify JWT signature, algorithm,
  // expiration and required claims.

  const decoded = verifyAuthToken(token);

  // Retrieve current user and role.

  const user = await User.findById(
    decoded.userId,
  ).select("_id role");

  if (!user) {
    return null;
  }

  return {
    userId: String(user._id),

    userRole: user.role,
  };
}

// ======================================
// MANDATORY AUTHENTICATION
// ======================================

export async function protect(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const token =
      req.cookies?.[AUTH_COOKIE_NAME];

    // Reject missing authentication cookie

    if (
      !token ||
      typeof token !== "string"
    ) {
      res.status(401).json({
        success: false,

        message: "Please login first",
      });

      return;
    }

    // Verify token and retrieve user

    const user =
      await resolveAuthenticatedUser(token);

    if (!user) {
      res.status(401).json({
        success: false,

        message: "User no longer exists",
      });

      return;
    }

    // Attach verified identity to request

    req.userId = user.userId;

    req.userRole = user.userRole;

    next();
  } catch (error) {
    // Handle invalid or expired JWT

    if (
      error instanceof jwt.JsonWebTokenError
    ) {
      res.status(401).json({
        success: false,

        message:
          "Invalid or expired session",
      });

      return;
    }

    console.error(
      "Authentication error:",
      error,
    );

    res.status(500).json({
      success: false,

      message: "Authentication failed",
    });
  }
}

// ======================================
// OPTIONAL AUTHENTICATION
// ======================================

export async function optionalAuth(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  // Do not retain an unverified identity.

  delete req.userId;

  delete req.userRole;

  try {
    const token =
      req.cookies?.[AUTH_COOKIE_NAME];

    // Continue without authentication
    // when no cookie is available.

    if (
      !token ||
      typeof token !== "string"
    ) {
      next();

      return;
    }

    // Attempt to authenticate the user.

    const user =
      await resolveAuthenticatedUser(token);

    if (user) {
      req.userId = user.userId;

      req.userRole = user.userRole;
    }

    next();
  } catch (error) {
    // Continue anonymously for invalid
    // or expired authentication tokens.

    if (
      error instanceof jwt.JsonWebTokenError
    ) {
      next();

      return;
    }

    // Do not silently ignore database
    // or server configuration failures.

    console.error(
      "Optional authentication error:",
      error,
    );

    res.status(500).json({
      success: false,

      message: "Authentication failed",
    });
  }
}

// ======================================
// ROLE-BASED AUTHORIZATION
// ======================================

export function authorizeRoles(
  ...allowedRoles: UserRole[]
) {
  return (
    req: AuthRequest,
    res: Response,
    next: NextFunction,
  ): void => {
    // Authentication must be completed
    // before role authorization.

    if (
      !req.userId ||
      !req.userRole
    ) {
      res.status(401).json({
        success: false,

        message:
          "Authentication required",
      });

      return;
    }

    // Verify permitted role.

    if (
      !allowedRoles.includes(req.userRole)
    ) {
      res.status(403).json({
        success: false,

        message:
          "You do not have permission to access this resource",
      });

      return;
    }

    next();
  };
}

// ======================================
// ADMIN AUTHORIZATION
// ======================================

export const adminOnly =
  authorizeRoles("admin");

// ======================================
// RESTAURANT OWNER AUTHORIZATION
// ======================================

export const restaurantOwnerOnly =
  authorizeRoles("restaurant_owner");

// ======================================
// RESTAURANT MANAGEMENT AUTHORIZATION
// ======================================

export const restaurantManagementAccess =
  authorizeRoles(
    "restaurant_owner",
    "admin",
  );

// ======================================
// DELIVERY PARTNER AUTHORIZATION
// ======================================

export const deliveryPartnerOnly =
  authorizeRoles("delivery_partner");

// ======================================
// CUSTOMER AUTHORIZATION
// ======================================

export const customerOnly =
  authorizeRoles("customer");
  