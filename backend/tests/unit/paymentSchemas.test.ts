import {
  describe,
  expect,
  it,
} from "vitest";

import {
  createPaymentOrderSchema,
  verifyPaymentSchema,
  razorpayOrderIdSchema,
  razorpayPaymentIdSchema,
  razorpaySignatureSchema,
} from "../../src/validators/paymentSchemas";

const ORDER_ID = "507f1f77bcf86cd799439011";

const validPayment = {
  orderId: ORDER_ID,
  razorpay_order_id: "order_Test123",
  razorpay_payment_id: "pay_Test123",
  razorpay_signature: "a".repeat(64),
};

describe("Create payment order schema", () => {
  it("should accept a valid order ID", () => {
    expect(
      createPaymentOrderSchema.safeParse({
        orderId: ORDER_ID,
      }).success,
    ).toBe(true);
  });

  it("should reject an invalid order ID", () => {
    expect(
      createPaymentOrderSchema.safeParse({
        orderId: "invalid",
      }).success,
    ).toBe(false);
  });

  it("should reject a missing order ID", () => {
    expect(
      createPaymentOrderSchema.safeParse({}).success,
    ).toBe(false);
  });

  it("should reject client-provided payment amounts", () => {
    expect(
      createPaymentOrderSchema.safeParse({
        orderId: ORDER_ID,
        amount: 1,
      }).success,
    ).toBe(false);
  });
});

describe("Razorpay field schemas", () => {
  it("should accept a valid Razorpay order ID", () => {
    expect(
      razorpayOrderIdSchema.safeParse("order_ABC123").success,
    ).toBe(true);
  });

  it("should reject an invalid Razorpay order ID", () => {
    expect(
      razorpayOrderIdSchema.safeParse("invalid_ABC123").success,
    ).toBe(false);
  });

  it("should reject an oversized Razorpay order ID", () => {
    expect(
      razorpayOrderIdSchema.safeParse(
        "order_" + "a".repeat(100),
      ).success,
    ).toBe(false);
  });

  it("should accept a valid Razorpay payment ID", () => {
    expect(
      razorpayPaymentIdSchema.safeParse("pay_ABC123").success,
    ).toBe(true);
  });

  it("should reject an invalid Razorpay payment ID", () => {
    expect(
      razorpayPaymentIdSchema.safeParse("order_ABC123").success,
    ).toBe(false);
  });

  it("should accept a valid hexadecimal signature", () => {
    expect(
      razorpaySignatureSchema.safeParse(
        "a".repeat(64),
      ).success,
    ).toBe(true);
  });

  it("should reject a short signature", () => {
    expect(
      razorpaySignatureSchema.safeParse(
        "a".repeat(63),
      ).success,
    ).toBe(false);
  });

  it("should reject non-hexadecimal signatures", () => {
    expect(
      razorpaySignatureSchema.safeParse(
        "z".repeat(64),
      ).success,
    ).toBe(false);
  });
});

describe("Payment verification schema", () => {
  it("should accept valid verification data", () => {
    expect(
      verifyPaymentSchema.safeParse(validPayment).success,
    ).toBe(true);
  });

  it("should reject a missing payment ID", () => {
    expect(
      verifyPaymentSchema.safeParse({
        ...validPayment,
        razorpay_payment_id: undefined,
      }).success,
    ).toBe(false);
  });

  it("should reject an invalid signature", () => {
    expect(
      verifyPaymentSchema.safeParse({
        ...validPayment,
        razorpay_signature: "invalid",
      }).success,
    ).toBe(false);
  });

  it("should reject unexpected payment fields", () => {
    expect(
      verifyPaymentSchema.safeParse({
        ...validPayment,
        paymentStatus: "paid",
      }).success,
    ).toBe(false);
  });
});
