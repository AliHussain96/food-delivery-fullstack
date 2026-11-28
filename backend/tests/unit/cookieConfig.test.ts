import {
  afterEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  AUTH_COOKIE_NAME,
  getAuthCookieOptions,
  getClearAuthCookieOptions,
  validateCookieConfig,
} from "../../src/config/cookieConfig";

import {
  JWT_EXPIRES_IN_MS,
} from "../../src/config/jwtConfig";

// ======================================
// RESTORE ENVIRONMENT VARIABLES
// ======================================

afterEach(() => {
  vi.unstubAllEnvs();
});

// ======================================
// COOKIE CONFIGURATION TESTS
// ======================================

describe("Authentication cookie configuration", () => {
  it("should use the correct cookie name", () => {
    expect(AUTH_COOKIE_NAME).toBe(
      "foodnest_token",
    );
  });

  it("should configure HttpOnly cookies", () => {
    expect(
      getAuthCookieOptions().httpOnly,
    ).toBe(true);
  });

  it("should disable Secure cookies in development", () => {
    vi.stubEnv("NODE_ENV", "development");

    vi.stubEnv("COOKIE_SAME_SITE", "lax");

    expect(
      getAuthCookieOptions().secure,
    ).toBe(false);
  });

  it("should enable Secure cookies in production", () => {
    vi.stubEnv("NODE_ENV", "production");

    vi.stubEnv("COOKIE_SAME_SITE", "lax");

    expect(
      getAuthCookieOptions().secure,
    ).toBe(true);
  });

  it("should use lax as the default SameSite policy", () => {
    vi.stubEnv(
      "COOKIE_SAME_SITE",
      undefined,
    );

    expect(
      getAuthCookieOptions().sameSite,
    ).toBe("lax");
  });

  it("should support the strict SameSite policy", () => {
    vi.stubEnv(
      "COOKIE_SAME_SITE",
      "strict",
    );

    expect(
      getAuthCookieOptions().sameSite,
    ).toBe("strict");
  });

  it("should normalize SameSite configuration", () => {
    vi.stubEnv(
      "COOKIE_SAME_SITE",
      "  STRICT  ",
    );

    expect(
      getAuthCookieOptions().sameSite,
    ).toBe("strict");
  });

  it("should support SameSite=None in production", () => {
    vi.stubEnv("NODE_ENV", "production");

    vi.stubEnv("COOKIE_SAME_SITE", "none");

    const options = getAuthCookieOptions();

    expect(options.sameSite).toBe("none");

    expect(options.secure).toBe(true);
  });

  it("should reject SameSite=None in development", () => {
    vi.stubEnv("NODE_ENV", "development");

    vi.stubEnv("COOKIE_SAME_SITE", "none");

    expect(() => {
      getAuthCookieOptions();
    }).toThrow(
      "SameSite=None requires Secure cookies and HTTPS",
    );
  });

  it("should reject an invalid SameSite policy", () => {
    vi.stubEnv(
      "COOKIE_SAME_SITE",
      "invalid",
    );

    expect(() => {
      getAuthCookieOptions();
    }).toThrow(
      "COOKIE_SAME_SITE must be lax, strict or none",
    );
  });

  it("should configure the correct cookie path", () => {
    expect(
      getAuthCookieOptions().path,
    ).toBe("/");
  });

  it("should match cookie expiration with JWT expiration", () => {
    expect(
      getAuthCookieOptions().maxAge,
    ).toBe(JWT_EXPIRES_IN_MS);
  });

  it("should configure matching cookie clearing options", () => {
    vi.stubEnv("NODE_ENV", "production");

    vi.stubEnv(
      "COOKIE_SAME_SITE",
      "strict",
    );

    const authOptions =
      getAuthCookieOptions();

    const clearOptions =
      getClearAuthCookieOptions();

    expect(clearOptions.httpOnly).toBe(
      authOptions.httpOnly,
    );

    expect(clearOptions.secure).toBe(
      authOptions.secure,
    );

    expect(clearOptions.sameSite).toBe(
      authOptions.sameSite,
    );

    expect(clearOptions.path).toBe(
      authOptions.path,
    );
  });

  it("should not include maxAge when clearing cookies", () => {
    expect(
      getClearAuthCookieOptions().maxAge,
    ).toBeUndefined();
  });

  it("should validate a valid cookie configuration", () => {
    vi.stubEnv("COOKIE_SAME_SITE", "lax");

    expect(() => {
      validateCookieConfig();
    }).not.toThrow();
  });

  it("should reject an invalid cookie configuration", () => {
    vi.stubEnv(
      "COOKIE_SAME_SITE",
      "invalid",
    );

    expect(() => {
      validateCookieConfig();
    }).toThrow();
  });
});
