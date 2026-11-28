import {
  describe,
  expect,
  it,
} from "vitest";

import {
  createMenuItemSchema,
  updateMenuItemSchema,
} from "../../src/validators/menuSchemas";

import {
  createMenuPayload,
} from "../setup/menuHelpers";

describe("Menu creation schema", () => {
  it("should accept a valid menu item", () => {
    expect(
      createMenuItemSchema.safeParse(
        createMenuPayload(),
      ).success,
    ).toBe(true);
  });

  it.each([
    0,
    100,
    99.99,
    1000000,
  ])("should accept valid price %s", (price) => {
    expect(
      createMenuItemSchema.safeParse(
        createMenuPayload({ price }),
      ).success,
    ).toBe(true);
  });

  it.each([
    -1,
    "100",
    "",
    null,
    NaN,
    Infinity,
    -Infinity,
  ])("should reject invalid price %s", (price) => {
    expect(
      createMenuItemSchema.safeParse(
        createMenuPayload({ price }),
      ).success,
    ).toBe(false);
  });

  it.each([
    true,
    false,
    undefined,
  ])(
    "should accept valid availability %s",
    (isAvailable) => {
      expect(
        createMenuItemSchema.safeParse(
          createMenuPayload({ isAvailable }),
        ).success,
      ).toBe(true);
    },
  );

  it.each([
    "true",
    "false",
    0,
    1,
    null,
  ])(
    "should reject invalid availability %s",
    (isAvailable) => {
      expect(
        createMenuItemSchema.safeParse(
          createMenuPayload({ isAvailable }),
        ).success,
      ).toBe(false);
    },
  );
});

describe("Menu update schema", () => {
  it("should allow a zero-price update", () => {
    expect(
      updateMenuItemSchema.safeParse({
        price: 0,
      }).success,
    ).toBe(true);
  });

  it("should allow disabling availability", () => {
    expect(
      updateMenuItemSchema.safeParse({
        isAvailable: false,
      }).success,
    ).toBe(true);
  });

  it("should reject an empty update", () => {
    expect(
      updateMenuItemSchema.safeParse({}).success,
    ).toBe(false);
  });

  it("should reject numeric string prices", () => {
    expect(
      updateMenuItemSchema.safeParse({
        price: "200",
      }).success,
    ).toBe(false);
  });

  it("should reject string availability", () => {
    expect(
      updateMenuItemSchema.safeParse({
        isAvailable: "false",
      }).success,
    ).toBe(false);
  });

  it("should reject restaurant association changes", () => {
    expect(
      updateMenuItemSchema.safeParse({
        restaurantId: "507f1f77bcf86cd799439011",
      }).success,
    ).toBe(false);
  });
});
