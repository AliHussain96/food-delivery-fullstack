import {
  describe,
  expect,
  it,
} from "vitest";

import {
  registerSchema,
  loginSchema,
} from "../../src/validators/authSchemas";

const validRegistration = {
  name: "FoodNest Customer",
  email: "customer@example.com",
  password: "Password123",
};

describe("Registration schema", () => {
  it("should accept valid registration data", () => {
    expect(
      registerSchema.safeParse(validRegistration).success,
    ).toBe(true);
  });

  it("should reject an invalid email", () => {
    expect(
      registerSchema.safeParse({
        ...validRegistration,
        email: "invalid-email",
      }).success,
    ).toBe(false);
  });

  it("should reject an empty name", () => {
    expect(
      registerSchema.safeParse({
        ...validRegistration,
        name: "",
      }).success,
    ).toBe(false);
  });

  it("should reject names exceeding 100 characters", () => {
    expect(
      registerSchema.safeParse({
        ...validRegistration,
        name: "a".repeat(101),
      }).success,
    ).toBe(false);
  });

  it("should reject passwords shorter than eight characters", () => {
    expect(
      registerSchema.safeParse({
        ...validRegistration,
        password: "1234567",
      }).success,
    ).toBe(false);
  });

  it("should accept passwords containing eight characters", () => {
    expect(
      registerSchema.safeParse({
        ...validRegistration,
        password: "12345678",
      }).success,
    ).toBe(true);
  });

  it("should accept passwords containing 72 bytes", () => {
    expect(
      registerSchema.safeParse({
        ...validRegistration,
        password: "a".repeat(72),
      }).success,
    ).toBe(true);
  });

  it("should reject passwords exceeding 72 bytes", () => {
    expect(
      registerSchema.safeParse({
        ...validRegistration,
        password: "a".repeat(73),
      }).success,
    ).toBe(false);
  });

  it("should enforce the UTF-8 password byte limit", () => {
    expect(
      registerSchema.safeParse({
        ...validRegistration,
        password: "😀".repeat(19),
      }).success,
    ).toBe(false);
  });

  it("should reject unexpected role fields", () => {
    expect(
      registerSchema.safeParse({
        ...validRegistration,
        role: "admin",
      }).success,
    ).toBe(false);
  });
});

describe("Login schema", () => {
  const validLogin = {
    email: "customer@example.com",
    password: "Password123",
  };

  it("should accept valid login credentials", () => {
    expect(
      loginSchema.safeParse(validLogin).success,
    ).toBe(true);
  });

  it("should reject an invalid email", () => {
    expect(
      loginSchema.safeParse({
        ...validLogin,
        email: "invalid",
      }).success,
    ).toBe(false);
  });

  it("should reject an empty password", () => {
    expect(
      loginSchema.safeParse({
        ...validLogin,
        password: "",
      }).success,
    ).toBe(false);
  });

  it("should reject an excessively long password", () => {
    expect(
      loginSchema.safeParse({
        ...validLogin,
        password: "a".repeat(1025),
      }).success,
    ).toBe(false);
  });

  it("should reject missing credentials", () => {
    expect(
      loginSchema.safeParse({}).success,
    ).toBe(false);
  });

  it("should reject unexpected login fields", () => {
    expect(
      loginSchema.safeParse({
        ...validLogin,
        role: "admin",
      }).success,
    ).toBe(false);
  });
});
