import {
  afterEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  JWT_ALGORITHM,
  JWT_EXPIRES_IN_SECONDS,
  JWT_EXPIRES_IN_MS,
  getJwtSecret,
  validateJwtConfig,
} from "../../src/config/jwtConfig";

// ======================================
// RESTORE ENVIRONMENT VARIABLES
// ======================================

afterEach(() => {
  vi.unstubAllEnvs();
});

// ======================================
// JWT CONFIGURATION TESTS
// ======================================

describe("JWT configuration", () => {
  it("should use the HS256 algorithm", () => {
    expect(JWT_ALGORITHM).toBe("HS256");
  });

  it("should configure a seven-day token lifetime", () => {
    expect(JWT_EXPIRES_IN_SECONDS).toBe(
      604800,
    );
  });

  it("should configure the correct lifetime in milliseconds", () => {
    expect(JWT_EXPIRES_IN_MS).toBe(
      604800000,
    );
  });

  it("should accept a valid 64-character hexadecimal secret", () => {
    const secret = "a".repeat(64);

    vi.stubEnv("JWT_SECRET", secret);

    expect(getJwtSecret()).toBe(secret);
  });

  it("should accept a longer hexadecimal secret", () => {
    const secret = "ab".repeat(64);

    vi.stubEnv("JWT_SECRET", secret);

    expect(getJwtSecret()).toBe(secret);
  });

  it("should accept uppercase hexadecimal characters", () => {
    const secret = "ABCDEF12".repeat(8);

    vi.stubEnv("JWT_SECRET", secret);

    expect(getJwtSecret()).toBe(secret);
  });

  it("should reject a missing JWT secret", () => {
    vi.stubEnv("JWT_SECRET", undefined);

    expect(() => getJwtSecret()).toThrow(
      "JWT_SECRET is not configured",
    );
  });

  it("should reject an empty JWT secret", () => {
    vi.stubEnv("JWT_SECRET", "");

    expect(() => getJwtSecret()).toThrow(
      "JWT_SECRET is not configured",
    );
  });

  it("should reject a short JWT secret", () => {
    vi.stubEnv(
      "JWT_SECRET",
      "a".repeat(62),
    );

    expect(() => getJwtSecret()).toThrow(
      "JWT_SECRET must contain at least 64 hexadecimal characters",
    );
  });

  it("should reject non-hexadecimal characters", () => {
    vi.stubEnv(
      "JWT_SECRET",
      "z".repeat(64),
    );

    expect(() => getJwtSecret()).toThrow();
  });

  it("should reject an odd-length hexadecimal secret", () => {
    vi.stubEnv(
      "JWT_SECRET",
      "a".repeat(65),
    );

    expect(() => getJwtSecret()).toThrow();
  });

  it("should reject a secret containing whitespace", () => {
    vi.stubEnv(
      "JWT_SECRET",
      "a".repeat(64) + " ",
    );

    expect(() => getJwtSecret()).toThrow();
  });

  it("should successfully validate a valid configuration", () => {
    vi.stubEnv(
      "JWT_SECRET",
      "a".repeat(64),
    );

    expect(() => {
      validateJwtConfig();
    }).not.toThrow();
  });

  it("should reject an invalid configuration", () => {
    vi.stubEnv(
      "JWT_SECRET",
      "invalid-secret",
    );

    expect(() => {
      validateJwtConfig();
    }).toThrow();
  });
});
