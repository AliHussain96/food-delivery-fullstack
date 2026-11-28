import { describe, expect, it } from "vitest";

import {
  calculateOrderTotal,
} from "../../src/utils/calculateOrderTotal";

describe("Order pricing", () => {
  it("should calculate pricing below 200", () => {
    expect(calculateOrderTotal(100)).toEqual({
      subtotal: 100,
      deliveryFee: 40,
      taxAmount: 0,
      totalAmount: 140,
    });
  });

  it("should calculate pricing between 200 and 500", () => {
    expect(calculateOrderTotal(300)).toEqual({
      subtotal: 300,
      deliveryFee: 25,
      taxAmount: 0,
      totalAmount: 325,
    });
  });

  it("should provide free delivery above 500", () => {
    expect(calculateOrderTotal(600)).toEqual({
      subtotal: 600,
      deliveryFee: 0,
      taxAmount: 0,
      totalAmount: 600,
    });
  });

  it.each([
    [0, 40],
    [199.99, 40],
    [200, 25],
    [200.01, 25],
    [499.99, 25],
    [500, 0],
    [500.01, 0],
    [1000, 0],
  ])(
    "should apply correct delivery fee for subtotal %s",
    (subtotal, expectedFee) => {
      expect(
        calculateOrderTotal(subtotal).deliveryFee,
      ).toBe(expectedFee);
    },
  );

  it("should calculate five percent tax", () => {
    expect(calculateOrderTotal(300, 0.05)).toEqual({
      subtotal: 300,
      deliveryFee: 25,
      taxAmount: 15,
      totalAmount: 340,
    });
  });

  it("should calculate eighteen percent tax", () => {
    expect(calculateOrderTotal(500, 0.18)).toEqual({
      subtotal: 500,
      deliveryFee: 0,
      taxAmount: 90,
      totalAmount: 590,
    });
  });

  it("should not calculate tax on delivery charges", () => {
    expect(calculateOrderTotal(100, 0.05)).toEqual({
      subtotal: 100,
      deliveryFee: 40,
      taxAmount: 5,
      totalAmount: 145,
    });
  });

  it("should disable tax by default", () => {
    expect(
      calculateOrderTotal(350).taxAmount,
    ).toBe(0);
  });

  it("should accept an explicit zero tax rate", () => {
    expect(
      calculateOrderTotal(350, 0).taxAmount,
    ).toBe(0);
  });

  it("should accept the maximum tax rate", () => {
    expect(calculateOrderTotal(200, 1)).toEqual({
      subtotal: 200,
      deliveryFee: 25,
      taxAmount: 200,
      totalAmount: 425,
    });
  });

  it("should round subtotal to two decimal places", () => {
    expect(
      calculateOrderTotal(123.456).subtotal,
    ).toBe(123.46);
  });

  it("should round tax to two decimal places", () => {
    expect(
      calculateOrderTotal(333.33, 0.05).taxAmount,
    ).toBe(16.67);
  });

  it("should handle floating-point addition", () => {
    expect(
      calculateOrderTotal(0.1 + 0.2).subtotal,
    ).toBe(0.3);
  });

  it("should apply delivery threshold after rounding", () => {
    expect(
      calculateOrderTotal(199.999).deliveryFee,
    ).toBe(25);
  });

  it("should apply free delivery after rounding", () => {
    expect(
      calculateOrderTotal(499.999).deliveryFee,
    ).toBe(0);
  });

  it.each([
    -1,
    -100,
    NaN,
    Infinity,
    -Infinity,
  ])("should reject invalid subtotal %s", (subtotal) => {
    expect(() =>
      calculateOrderTotal(subtotal),
    ).toThrow("Invalid order pricing inputs");
  });

  it.each([
    -0.01,
    1.01,
    NaN,
    Infinity,
    -Infinity,
  ])("should reject invalid tax rate %s", (taxRate) => {
    expect(() =>
      calculateOrderTotal(300, taxRate),
    ).toThrow("Invalid order pricing inputs");
  });
});
