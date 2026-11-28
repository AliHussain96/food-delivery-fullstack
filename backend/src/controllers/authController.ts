import type {
  Request,
  Response,
} from "express";

import User from "../models/User";

// ======================================
// JWT UTILITIES
// ======================================

import {
  generateAuthToken,
} from "../utils/jwtUtils";

// ======================================
// COOKIE CONFIGURATION
// ======================================

import {
  AUTH_COOKIE_NAME,
  getAuthCookieOptions,
  getClearAuthCookieOptions,
} from "../config/cookieConfig";

// ======================================
// SOCKET.IO
// ======================================

import {
  disconnectUser,
} from "../socket/socketServer";

// ======================================
// AUTHENTICATION REQUEST
// ======================================

import type {
  AuthRequest,
} from "../middleware/authMiddleware";

// ======================================
// SET AUTHENTICATION COOKIE
// ======================================

function setAuthCookie(
  res: Response,
  userId: string,
): void {
  const token = generateAuthToken(userId);

  res.cookie(
    AUTH_COOKIE_NAME,
    token,
    getAuthCookieOptions(),
  );
}

// ======================================
// DUPLICATE KEY ERROR CHECK
// ======================================

function isDuplicateKeyError(
  error: unknown,
): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
}

// ======================================
// REGISTER USER
// POST /api/auth/register
// ======================================

export async function register(
  req: Request,
  res: Response,
): Promise<void> {
  try {
    const {
      name,
      email,
      password,
    } = req.body ?? {};

    // Validate registration input

    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof email !== "string" ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      typeof password !== "string" ||
      password.length < 8 ||
      Buffer.byteLength(password, "utf8") > 72
    ) {
      res.status(400).json({
        success: false,

        message:
          "Enter a valid name, email and password",
      });

      return;
    }

    // Normalize email

    const normalizedEmail =
      email.trim().toLowerCase();

    // Check existing user

    const existingUser = await User.findOne({
      email: normalizedEmail,
    }).select("_id");

    if (existingUser) {
      res.status(409).json({
        success: false,

        message: "Email already registered",
      });

      return;
    }

    // Create customer account

    const user = await User.create({
      name: name.trim(),

      email: normalizedEmail,

      password,

      role: "customer",
    });

    // Generate JWT and authentication cookie

    setAuthCookie(
      res,
      String(user._id),
    );

    // Return safe user information

    res.status(201).json({
      success: true,

      message: "Registration successful",

      data: {
        _id: String(user._id),

        name: user.name,

        email: user.email,

        role: user.role,
      },
    });
  } catch (error) {
    // Handle concurrent duplicate registrations

    if (isDuplicateKeyError(error)) {
      res.status(409).json({
        success: false,

        message: "Email already registered",
      });

      return;
    }

    console.error(
      "Register error:",
      error,
    );

    res.status(500).json({
      success: false,

      message: "Registration failed",
    });
  }
}

// ======================================
// LOGIN USER
// POST /api/auth/login
// ======================================

export async function login(
  req: Request,
  res: Response,
): Promise<void> {
  try {
    const {
      email,
      password,
    } = req.body ?? {};

    // Validate login input

    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      !email.trim() ||
      !password
    ) {
      res.status(400).json({
        success: false,

        message:
          "Email and password are required",
      });

      return;
    }

    // Normalize email

    const normalizedEmail =
      email.trim().toLowerCase();

    // Retrieve user with password hash

    const user = await User.findOne({
      email: normalizedEmail,
    }).select("+password");

    // Verify user credentials

    if (
      !user ||
      !(await user.comparePassword(password))
    ) {
      res.status(401).json({
        success: false,

        message:
          "Invalid email or password",
      });

      return;
    }

    // Generate secure JWT cookie

    setAuthCookie(
      res,
      String(user._id),
    );

    // Return safe user information

    res.status(200).json({
      success: true,

      message: "Login successful",

      data: {
        _id: String(user._id),

        name: user.name,

        email: user.email,

        role: user.role,
      },
    });
  } catch (error) {
    console.error(
      "Login error:",
      error,
    );

    res.status(500).json({
      success: false,

      message: "Login failed",
    });
  }
}

// ======================================
// LOGOUT USER
// POST /api/auth/logout
// ======================================

export async function logout(
  req: AuthRequest,
  res: Response,
): Promise<void> {
  // Always clear the authentication cookie

  res.clearCookie(
    AUTH_COOKIE_NAME,
    getClearAuthCookieOptions(),
  );

  // Disconnect authenticated socket connections

  if (req.userId) {
    try {
      disconnectUser(req.userId);
    } catch (error) {
      console.error(
        "Socket logout error:",
        error,
      );
    }
  }

  res.status(200).json({
    success: true,

    message: "Logged out successfully",
  });
}
