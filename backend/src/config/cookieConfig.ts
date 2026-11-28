import type {
  CookieOptions,
} from "express";

import {
  JWT_EXPIRES_IN_MS,
} from "./jwtConfig";

// ======================================
// AUTHENTICATION COOKIE NAME
// ======================================

export const AUTH_COOKIE_NAME =
  "foodnest_token";

// ======================================
// COOKIE SAME-SITE TYPE
// ======================================

type CookieSameSite =
  | "lax"
  | "strict"
  | "none";

// ======================================
// GET COOKIE SAME-SITE CONFIGURATION
// ======================================

function getCookieSameSite(): CookieSameSite {
  const value = (
    process.env.COOKIE_SAME_SITE || "lax"
  )
    .trim()
    .toLowerCase();

  if (
    value !== "lax" &&
    value !== "strict" &&
    value !== "none"
  ) {
    throw new Error(
      "COOKIE_SAME_SITE must be lax, strict or none",
    );
  }

  return value;
}

// ======================================
// COMMON COOKIE CONFIGURATION
// ======================================

function getBaseCookieOptions(): CookieOptions {
  const isProduction =
    process.env.NODE_ENV === "production";

  const sameSite = getCookieSameSite();

  if (
    sameSite === "none" &&
    !isProduction
  ) {
    throw new Error(
      "SameSite=None requires Secure cookies and HTTPS",
    );
  }

  return {
    httpOnly: true,

    secure: isProduction,

    sameSite,

    path: "/",
  };
}

// ======================================
// AUTHENTICATION COOKIE OPTIONS
// ======================================

export function getAuthCookieOptions():
  CookieOptions {
  return {
    ...getBaseCookieOptions(),

    maxAge: JWT_EXPIRES_IN_MS,
  };
}

// ======================================
// CLEAR AUTHENTICATION COOKIE OPTIONS
// ======================================

export function getClearAuthCookieOptions():
  CookieOptions {
  return {
    ...getBaseCookieOptions(),
  };
}

// ======================================
// VALIDATE COOKIE CONFIGURATION
// ======================================

export function validateCookieConfig(): void {
  getBaseCookieOptions();
}