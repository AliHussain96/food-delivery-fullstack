import jwt from "jsonwebtoken";

import {
  JWT_ALGORITHM,
  JWT_EXPIRES_IN_SECONDS,
  getJwtSecret,
} from "../config/jwtConfig";

// ======================================
// AUTHENTICATION TOKEN PAYLOAD
// ======================================

export interface AuthTokenPayload {
  userId: string;

  iat: number;

  exp: number;
}

// ======================================
// VALIDATE USER OBJECT ID
// ======================================

function isValidUserId(
  userId: unknown,
): userId is string {
  return (
    typeof userId === "string" &&
    /^[a-fA-F0-9]{24}$/.test(userId)
  );
}

// ======================================
// GENERATE AUTHENTICATION TOKEN
// ======================================

export function generateAuthToken(
  userId: string,
): string {
  if (!isValidUserId(userId)) {
    throw new Error(
      "Cannot generate token for invalid user ID",
    );
  }

  return jwt.sign(
    {
      userId,
    },

    getJwtSecret(),

    {
      algorithm: JWT_ALGORITHM,

      expiresIn: JWT_EXPIRES_IN_SECONDS,
    },
  );
}

// ======================================
// VERIFY AUTHENTICATION TOKEN
// ======================================

export function verifyAuthToken(
  token: string,
): AuthTokenPayload {
  if (
    typeof token !== "string" ||
    !token.trim() ||
    token.length > 4096
  ) {
    throw new jwt.JsonWebTokenError(
      "Invalid authentication token",
    );
  }

  const decoded = jwt.verify(
    token,

    getJwtSecret(),

    {
      algorithms: [JWT_ALGORITHM],

      maxAge: JWT_EXPIRES_IN_SECONDS,
    },
  );

  // JWT must contain an object payload

  if (
    typeof decoded === "string" ||
    decoded === null
  ) {
    throw new jwt.JsonWebTokenError(
      "Invalid token payload",
    );
  }

  // Validate required claims

  if (
    !isValidUserId(decoded.userId) ||
    typeof decoded.iat !== "number" ||
    !Number.isSafeInteger(decoded.iat) ||
    typeof decoded.exp !== "number" ||
    !Number.isSafeInteger(decoded.exp)
  ) {
    throw new jwt.JsonWebTokenError(
      "Invalid token claims",
    );
  }

  const now = Math.floor(
    Date.now() / 1000,
  );

  // Reject invalid token lifetime

  if (
    decoded.iat <= 0 ||
    decoded.iat > now ||
    decoded.exp <= decoded.iat ||
    decoded.exp - decoded.iat >
      JWT_EXPIRES_IN_SECONDS
  ) {
    throw new jwt.JsonWebTokenError(
      "Invalid token lifetime",
    );
  }

  return {
    userId: decoded.userId,

    iat: decoded.iat,

    exp: decoded.exp,
  };
}
