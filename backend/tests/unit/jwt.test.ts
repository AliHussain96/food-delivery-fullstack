import {
  describe,
  expect,
  it,
} from "vitest";

import jwt from "jsonwebtoken";

import {
  generateAuthToken,
  verifyAuthToken,
} from "../../src/utils/jwtUtils";

const USER_ID = "507f1f77bcf86cd799439011";

const SECRET = process.env.JWT_SECRET!;

const SEVEN_DAYS = 7 * 24 * 60 * 60;

describe("JWT authentication utilities", () => {
  it("should generate a valid authentication token", () => {
    const token = generateAuthToken(USER_ID);

    expect(typeof token).toBe("string");

    expect(token.split(".")).toHaveLength(3);
  });

  it("should verify a valid authentication token", () => {
    const token = generateAuthToken(USER_ID);

    const payload = verifyAuthToken(token);

    expect(payload.userId).toBe(USER_ID);

    expect(payload.iat).toBeGreaterThan(0);

    expect(payload.exp).toBeGreaterThan(payload.iat);
  });

  it("should generate a token with a seven-day lifetime", () => {
    const token = generateAuthToken(USER_ID);

    const payload = verifyAuthToken(token);

    expect(payload.exp - payload.iat).toBe(SEVEN_DAYS);
  });

  it("should reject an invalid user ID", () => {
    expect(() => {
      generateAuthToken("invalid-id");
    }).toThrow("Cannot generate token for invalid user ID");
  });

  it("should reject an empty user ID", () => {
    expect(() => {
      generateAuthToken("");
    }).toThrow();
  });

  it("should reject an empty token", () => {
    expect(() => {
      verifyAuthToken("");
    }).toThrow();
  });

  it("should reject a malformed token", () => {
    expect(() => {
      verifyAuthToken("invalid.jwt.token");
    }).toThrow();
  });

  it("should reject an oversized token", () => {
    expect(() => {
      verifyAuthToken("a".repeat(4097));
    }).toThrow();
  });

  it("should reject a token signed with another secret", () => {
    const token = jwt.sign(
      { userId: USER_ID },
      "different-secret",
      {
        algorithm: "HS256",
        expiresIn: 3600,
      },
    );

    expect(() => {
      verifyAuthToken(token);
    }).toThrow();
  });

  it("should reject an expired token", () => {
    const token = jwt.sign(
      { userId: USER_ID },
      SECRET,
      {
        algorithm: "HS256",
        expiresIn: -1,
      },
    );

    expect(() => {
      verifyAuthToken(token);
    }).toThrow(jwt.TokenExpiredError);
  });

  it("should reject an unsupported JWT algorithm", () => {
    const token = jwt.sign(
      { userId: USER_ID },
      SECRET,
      {
        algorithm: "HS384",
        expiresIn: 3600,
      },
    );

    expect(() => {
      verifyAuthToken(token);
    }).toThrow();
  });

  it("should reject a token containing an invalid user ID", () => {
    const token = jwt.sign(
      { userId: "invalid-user" },
      SECRET,
      {
        algorithm: "HS256",
        expiresIn: 3600,
      },
    );

    expect(() => {
      verifyAuthToken(token);
    }).toThrow();
  });

  it("should reject a token without an expiration claim", () => {
    const token = jwt.sign(
      { userId: USER_ID },
      SECRET,
      {
        algorithm: "HS256",
      },
    );

    expect(() => {
      verifyAuthToken(token);
    }).toThrow();
  });

  it("should reject a token exceeding the allowed lifetime", () => {
    const token = jwt.sign(
      { userId: USER_ID },
      SECRET,
      {
        algorithm: "HS256",
        expiresIn: SEVEN_DAYS + 1,
      },
    );

    expect(() => {
      verifyAuthToken(token);
    }).toThrow();
  });

  it("should reject a token issued in the future", () => {
    const futureTime =
      Math.floor(Date.now() / 1000) + 3600;

    const token = jwt.sign(
      {
        userId: USER_ID,
        iat: futureTime,
      },
      SECRET,
      {
        algorithm: "HS256",
        expiresIn: 3600,
      },
    );

    expect(() => {
      verifyAuthToken(token);
    }).toThrow();
  });
});
