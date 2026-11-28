import helmet from "helmet";

const isProduction =
  process.env.NODE_ENV === "production";

// ======================================
// HTTP SECURITY HEADERS
// ======================================

export const securityMiddleware = helmet({
  // Prevent MIME-type sniffing
  xContentTypeOptions: true,

  // Prevent clickjacking
  xFrameOptions: {
    action: "deny",
  },

  // Control referrer information
  referrerPolicy: {
    policy: "no-referrer",
  },

  // Allow cross-origin resource loading
  // for the separate Next.js frontend
  crossOriginResourcePolicy: {
    policy: "cross-origin",
  },

  // Avoid unnecessary cross-origin
  // embedding restrictions
  crossOriginEmbedderPolicy: false,

  // Prevent DNS prefetching
  xDnsPrefetchControl: {
    allow: false,
  },

  // Remove Express technology header
  xPoweredBy: true,

  // Enable HTTPS enforcement
  // only in production
  strictTransportSecurity: isProduction
    ? {
        maxAge: 31536000,
        includeSubDomains: true,
        preload: false,
      }
    : false,

  // Restrictive policy for JSON APIs
  contentSecurityPolicy: {
    useDefaults: false,

    directives: {
      defaultSrc: ["'none'"],

      baseUri: ["'none'"],

      frameAncestors: ["'none'"],

      formAction: ["'none'"],
    },
  },
});
