import type { Algorithm } from "jsonwebtoken";

// ======================================
// JWT CONFIGURATION
// ======================================

export const JWT_ALGORITHM: Algorithm =
  "HS256";

// Seven days in seconds
export const JWT_EXPIRES_IN_SECONDS =
  7 * 24 * 60 * 60;

// Seven days in milliseconds
export const JWT_EXPIRES_IN_MS =
  JWT_EXPIRES_IN_SECONDS * 1000;

// ======================================
// GET JWT SECRET
// ======================================

export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;

  if (!secret) {
    throw new Error(
      "JWT_SECRET is not configured",
    );
  }

  // Require at least 32 randomly generated
  // bytes represented as hexadecimal.

  if (
    !/^[a-fA-F0-9]{64,}$/.test(secret) ||
    secret.length % 2 !== 0
  ) {
    throw new Error(
      "JWT_SECRET must contain at least 64 hexadecimal characters",
    );
  }

  return secret;
}

// ======================================
// VALIDATE JWT CONFIGURATION
// ======================================

export function validateJwtConfig(): void {
  getJwtSecret();
}
