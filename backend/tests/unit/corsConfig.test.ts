import {
  afterEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  getAllowedOrigins,
  isTrustedOrigin,
  corsOptions,
  validateCorsConfig,
} from "../../src/config/corsConfig";

// ======================================
// RESTORE ENVIRONMENT VARIABLES
// ======================================

afterEach(() => {
  vi.unstubAllEnvs();
});

// ======================================
// ALLOWED ORIGINS TESTS
// ======================================

describe("CORS allowed origins", () => {
  it("should use localhost as the default development origin", () => {
    vi.stubEnv("NODE_ENV", "development");

    vi.stubEnv("FRONTEND_URL", undefined);

    expect(getAllowedOrigins()).toEqual([
      "http://localhost:3000",
    ]);
  });

  it("should accept a configured frontend origin", () => {
    vi.stubEnv(
      "FRONTEND_URL",
      "https://foodnest.example.com",
    );

    expect(getAllowedOrigins()).toEqual([
      "https://foodnest.example.com",
    ]);
  });

  it("should support multiple frontend origins", () => {
    vi.stubEnv(
      "FRONTEND_URL",
      "https://foodnest.example.com,https://admin.example.com",
    );

    expect(getAllowedOrigins()).toEqual([
      "https://foodnest.example.com",
      "https://admin.example.com",
    ]);
  });

  it("should remove duplicate origins", () => {
    vi.stubEnv(
      "FRONTEND_URL",
      "https://foodnest.example.com,https://foodnest.example.com",
    );

    expect(getAllowedOrigins()).toEqual([
      "https://foodnest.example.com",
    ]);
  });

  it("should normalize whitespace and trailing slashes", () => {
    vi.stubEnv(
      "FRONTEND_URL",
      "  https://foodnest.example.com/  ",
    );

    expect(getAllowedOrigins()).toEqual([
      "https://foodnest.example.com",
    ]);
  });

  it("should reject malformed frontend URLs", () => {
    vi.stubEnv(
      "FRONTEND_URL",
      "invalid-url",
    );

    expect(() => {
      getAllowedOrigins();
    }).toThrow();
  });

  it("should reject unsupported URL protocols", () => {
    vi.stubEnv(
      "FRONTEND_URL",
      "ftp://foodnest.example.com",
    );

    expect(() => {
      getAllowedOrigins();
    }).toThrow(
      "Frontend origin must use HTTP or HTTPS",
    );
  });

  it.each([
    "https://foodnest.example.com/dashboard",
    "https://foodnest.example.com?admin=true",
    "https://foodnest.example.com#section",
    "https://user:password@foodnest.example.com",
  ])("should reject invalid origin %s", (origin) => {
    vi.stubEnv("FRONTEND_URL", origin);

    expect(() => {
      getAllowedOrigins();
    }).toThrow(
      "Frontend origin must not contain credentials, paths, query parameters or fragments",
    );
  });

  it("should reject an empty origin in the configured list", () => {
    vi.stubEnv(
      "FRONTEND_URL",
      "https://foodnest.example.com,",
    );

    expect(() => {
      getAllowedOrigins();
    }).toThrow(
      "At least one valid frontend origin is required",
    );
  });

  it("should require FRONTEND_URL in production", () => {
    vi.stubEnv("NODE_ENV", "production");

    vi.stubEnv("FRONTEND_URL", undefined);

    expect(() => {
      getAllowedOrigins();
    }).toThrow(
      "FRONTEND_URL is required in production",
    );
  });

  it("should reject HTTP origins in production", () => {
    vi.stubEnv("NODE_ENV", "production");

    vi.stubEnv(
      "FRONTEND_URL",
      "http://foodnest.example.com",
    );

    expect(() => {
      getAllowedOrigins();
    }).toThrow(
      "Production frontend origins must use HTTPS",
    );
  });

  it("should accept HTTPS origins in production", () => {
    vi.stubEnv("NODE_ENV", "production");

    vi.stubEnv(
      "FRONTEND_URL",
      "https://foodnest.example.com",
    );

    expect(getAllowedOrigins()).toEqual([
      "https://foodnest.example.com",
    ]);
  });
});

// ======================================
// TRUSTED ORIGIN TESTS
// ======================================

describe("Trusted origin validation", () => {
  it("should accept a trusted origin", () => {
    vi.stubEnv(
      "FRONTEND_URL",
      "https://foodnest.example.com",
    );

    expect(
      isTrustedOrigin(
        "https://foodnest.example.com",
      ),
    ).toBe(true);
  });

  it("should reject an untrusted origin", () => {
    vi.stubEnv(
      "FRONTEND_URL",
      "https://foodnest.example.com",
    );

    expect(
      isTrustedOrigin(
        "https://untrusted.example.com",
      ),
    ).toBe(false);
  });

  it("should reject deceptive subdomains", () => {
    vi.stubEnv(
      "FRONTEND_URL",
      "https://foodnest.example.com",
    );

    expect(
      isTrustedOrigin(
        "https://foodnest.example.com.evil.example",
      ),
    ).toBe(false);
  });

  it("should reject origins with different ports", () => {
    vi.stubEnv(
      "FRONTEND_URL",
      "http://localhost:3000",
    );

    expect(
      isTrustedOrigin(
        "http://localhost:4000",
      ),
    ).toBe(false);
  });

  it.each([
    undefined,
    null,
    "",
    "null",
    123,
    {},
  ])("should reject invalid origin value %s", (origin) => {
    expect(
      isTrustedOrigin(origin),
    ).toBe(false);
  });
});

// ======================================
// EXPRESS CORS OPTIONS TESTS
// ======================================

describe("Express CORS configuration", () => {
  it("should enable credentials", () => {
    expect(corsOptions.credentials).toBe(
      true,
    );
  });

  it("should configure supported HTTP methods", () => {
    expect(corsOptions.methods).toEqual([
      "GET",
      "HEAD",
      "POST",
      "PUT",
      "PATCH",
      "DELETE",
      "OPTIONS",
    ]);
  });

  it("should configure the preflight response status", () => {
    expect(
      corsOptions.optionsSuccessStatus,
    ).toBe(204);
  });

  it("should configure the preflight cache duration", () => {
    expect(corsOptions.maxAge).toBe(600);
  });

  it("should allow a trusted origin through the CORS callback", () => {
    vi.stubEnv(
      "FRONTEND_URL",
      "https://foodnest.example.com",
    );

    const callback = vi.fn();

    const originHandler = corsOptions.origin;

    if (typeof originHandler !== "function") {
      throw new Error(
        "CORS origin handler is not configured",
      );
    }

    originHandler(
      "https://foodnest.example.com",
      callback,
    );

    expect(callback).toHaveBeenCalledWith(
      null,
      true,
    );
  });

  it("should reject an untrusted origin through the CORS callback", () => {
    vi.stubEnv(
      "FRONTEND_URL",
      "https://foodnest.example.com",
    );

    const callback = vi.fn();

    const originHandler = corsOptions.origin;

    if (typeof originHandler !== "function") {
      throw new Error(
        "CORS origin handler is not configured",
      );
    }

    originHandler(
      "https://untrusted.example.com",
      callback,
    );

    expect(callback).toHaveBeenCalledWith(
      null,
      false,
    );
  });

  it("should disable CORS headers when the origin is missing", () => {
    const callback = vi.fn();

    const originHandler = corsOptions.origin;

    if (typeof originHandler !== "function") {
      throw new Error(
        "CORS origin handler is not configured",
      );
    }

    originHandler(undefined, callback);

    expect(callback).toHaveBeenCalledWith(
      null,
      false,
    );
  });

  it("should validate a valid CORS configuration", () => {
    vi.stubEnv(
      "FRONTEND_URL",
      "https://foodnest.example.com",
    );

    expect(() => {
      validateCorsConfig();
    }).not.toThrow();
  });

  it("should reject an invalid CORS configuration", () => {
    vi.stubEnv(
      "FRONTEND_URL",
      "invalid-url",
    );

    expect(() => {
      validateCorsConfig();
    }).toThrow();
  });
});
