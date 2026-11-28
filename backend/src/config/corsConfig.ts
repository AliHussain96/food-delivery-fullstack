import type { CorsOptions } from "cors";

// ======================================
// DEFAULT FRONTEND ORIGIN
// ======================================

const DEFAULT_FRONTEND_ORIGIN =
  "http://localhost:3000";

// ======================================
// NORMALIZE CONFIGURED ORIGIN
// ======================================

function normalizeOrigin(
  value: string,
): string {
  const url = new URL(value.trim());

  if (
    url.protocol !== "http:" &&
    url.protocol !== "https:"
  ) {
    throw new Error(
      "Frontend origin must use HTTP or HTTPS",
    );
  }

  if (
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  ) {
    throw new Error(
      "Frontend origin must not contain credentials, paths, query parameters or fragments",
    );
  }

  if (
    process.env.NODE_ENV === "production" &&
    url.protocol !== "https:"
  ) {
    throw new Error(
      "Production frontend origins must use HTTPS",
    );
  }

  return url.origin;
}

// ======================================
// GET TRUSTED FRONTEND ORIGINS
// ======================================

export function getAllowedOrigins(): string[] {
  const configuredOrigins =
    process.env.FRONTEND_URL?.trim();

  if (
    process.env.NODE_ENV === "production" &&
    !configuredOrigins
  ) {
    throw new Error(
      "FRONTEND_URL is required in production",
    );
  }

  const origins = (
    configuredOrigins ||
    DEFAULT_FRONTEND_ORIGIN
  )
    .split(",")
    .map((origin) => origin.trim());

  if (
    origins.length === 0 ||
    origins.some((origin) => !origin)
  ) {
    throw new Error(
      "At least one valid frontend origin is required",
    );
  }

  return [
    ...new Set(
      origins.map(normalizeOrigin),
    ),
  ];
}

// ======================================
// CHECK TRUSTED ORIGIN
// ======================================

export function isTrustedOrigin(
  origin: unknown,
): boolean {
  if (
    typeof origin !== "string" ||
    !origin ||
    origin === "null"
  ) {
    return false;
  }

  return getAllowedOrigins().includes(origin);
}

// ======================================
// EXPRESS CORS CONFIGURATION
// ======================================

export const corsOptions: CorsOptions = {
  origin: (origin, callback) => {
    // Allow requests without an Origin
    // header to proceed without CORS headers.
    //
    // CSRF middleware separately protects
    // state-changing API requests.

    if (!origin) {
      callback(null, false);
      return;
    }

    callback(
      null,
      isTrustedOrigin(origin),
    );
  },

  credentials: true,

  methods: [
    "GET",
    "HEAD",
    "POST",
    "PUT",
    "PATCH",
    "DELETE",
    "OPTIONS",
  ],

  optionsSuccessStatus: 204,

  maxAge: 600,
};

// ======================================
// VALIDATE CORS CONFIGURATION
// ======================================

export function validateCorsConfig(): void {
  getAllowedOrigins();
}