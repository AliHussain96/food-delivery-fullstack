import { Request, Response, NextFunction } from "express";
import jwt, { JwtPayload } from "jsonwebtoken";
import mongoose from "mongoose";

import User, { type UserRole } from "../models/User";

export interface AuthRequest extends Request {
  userId?: string;
  userRole?: UserRole;
}

// Verify authentication
export async function protect(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = req.cookies?.foodnest_token;

    if (!token || typeof token !== "string") {
      res.status(401).json({
        success: false,
        message: "Please login first",
      });
      return;
    }

    const secret = process.env.JWT_SECRET;

    if (!secret) {
      throw new Error("JWT_SECRET is not configured");
    }

    const decoded = jwt.verify(
      token,
      secret
    ) as JwtPayload;

    if (
      typeof decoded.userId !== "string" ||
      !mongoose.isValidObjectId(decoded.userId)
    ) {
      res.status(401).json({
        success: false,
        message: "Invalid authentication token",
      });
      return;
    }

    const user = await User.findById(decoded.userId);

    if (!user) {
      res.status(401).json({
        success: false,
        message: "User no longer exists",
      });
      return;
    }

    req.userId = user.id;
    req.userRole = user.role;

    next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      res.status(401).json({
        success: false,
        message: "Invalid or expired session",
      });
      return;
    }

    console.error("Authentication error:", error);

    res.status(500).json({
      success: false,
      message: "Authentication failed",
    });
  }
}

// Reusable role-based authorization
export function authorizeRoles(
  ...allowedRoles: UserRole[]
) {
  return (
    req: AuthRequest,
    res: Response,
    next: NextFunction
  ): void => {
    if (!req.userId || !req.userRole) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });
      return;
    }

    if (!allowedRoles.includes(req.userRole)) {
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

// Admin authorization
export const adminOnly = authorizeRoles("admin");

// Restaurant owner authorization
export const restaurantOwnerOnly =
  authorizeRoles("restaurant_owner");

// Existing restaurant management access
export const restaurantManagementAccess =
  authorizeRoles("restaurant_owner", "admin");

// Delivery partner authorization
export const deliveryPartnerOnly =
  authorizeRoles("delivery_partner");

// Customer authorization
export const customerOnly =
  authorizeRoles("customer");
