import {
  describe,
  expect,
  it,
} from "vitest";

describe("Backend testing environment", () => {
  it("should execute tests successfully", () => {
    expect(2 + 2).toBe(4);
  });

  it("should use the test environment", () => {
    expect(process.env.NODE_ENV).toBe("test");
  });

  it("should have a test JWT secret", () => {
    expect(process.env.JWT_SECRET).toBeDefined();

    expect(
      process.env.JWT_SECRET?.length,
    ).toBeGreaterThanOrEqual(64);
  });

  it("should disable image cleanup", () => {
    expect(
      process.env.IMAGE_CLEANUP_ENABLED,
    ).toBe("false");
  });
});
