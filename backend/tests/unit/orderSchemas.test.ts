import { describe, expect, it } from "vitest";

import {
  createOrderSchema,
  previewOrderPriceSchema,
  orderItemsSchema,
  updateOwnerOrderStatusSchema,
  updateAdminOrderStatusSchema,
} from "../../src/validators/orderSchemas";

const MENU_ID = "507f1f77bcf86cd799439011";
const ADDRESS_ID = "507f1f77bcf86cd799439012";

const validOrder = {
  customerName: "Test Customer",
  phone: "9876543210",
  address: "123 Test Street",
  city: "Udaipur",
  area: "Hiran Magri",
  paymentMethod: "COD",
  items: [
    {
      menuItemId: MENU_ID,
      quantity: 2,
    },
  ],
};

describe("Order creation schema", () => {
  it("should accept a valid manual address order", () => {
    expect(
      createOrderSchema.safeParse(validOrder).success,
    ).toBe(true);
  });

  it("should default payment method to COD", () => {
    const result = createOrderSchema.parse({
      ...validOrder,
      paymentMethod: undefined,
    });

    expect(result.paymentMethod).toBe("COD");
  });

  it("should accept Razorpay payment", () => {
    expect(
      createOrderSchema.safeParse({
        ...validOrder,
        paymentMethod: "RAZORPAY",
      }).success,
    ).toBe(true);
  });

  it("should accept an order using a saved address", () => {
    expect(
      createOrderSchema.safeParse({
        items: validOrder.items,
        addressId: ADDRESS_ID,
      }).success,
    ).toBe(true);
  });

  it("should accept a null address ID with manual details", () => {
    expect(
      createOrderSchema.safeParse({
        ...validOrder,
        addressId: null,
      }).success,
    ).toBe(true);
  });

  it("should reject an invalid saved address ID", () => {
    expect(
      createOrderSchema.safeParse({
        ...validOrder,
        addressId: "invalid-id",
      }).success,
    ).toBe(false);
  });

  it.each([
    "UPI",
    "CARD",
    "PAYPAL",
    "cod",
    null,
  ])("should reject payment method %s", (paymentMethod) => {
    expect(
      createOrderSchema.safeParse({
        ...validOrder,
        paymentMethod,
      }).success,
    ).toBe(false);
  });

  it.each([
    "customerName",
    "phone",
    "address",
    "city",
    "area",
  ])("should reject missing manual field %s", (field) => {
    expect(
      createOrderSchema.safeParse({
        ...validOrder,
        [field]: undefined,
      }).success,
    ).toBe(false);
  });

  it.each([
    "",
    "123456789",
    "12345678901",
    "abcdefghij",
    "+919876543210",
  ])("should reject invalid phone %s", (phone) => {
    expect(
      createOrderSchema.safeParse({
        ...validOrder,
        phone,
      }).success,
    ).toBe(false);
  });

  it.each([
    { customerName: "a".repeat(101) },
    { address: "a".repeat(501) },
    { city: "a".repeat(101) },
    { area: "a".repeat(101) },
    { customerName: "   " },
  ])("should reject invalid delivery details %j", (fields) => {
    expect(
      createOrderSchema.safeParse({
        ...validOrder,
        ...fields,
      }).success,
    ).toBe(false);
  });

  it("should remove client-controlled pricing fields", () => {
    const result = createOrderSchema.parse({
      ...validOrder,
      subtotal: 1,
      deliveryFee: 0,
      taxAmount: 0,
      totalAmount: 1,
      paymentStatus: "paid",
      status: "delivered",
      userId: ADDRESS_ID,
      items: [
        {
          menuItemId: MENU_ID,
          quantity: 2,
          price: 1,
          name: "Fake Name",
        },
      ],
    });

    expect(result).not.toHaveProperty("subtotal");
    expect(result).not.toHaveProperty("deliveryFee");
    expect(result).not.toHaveProperty("taxAmount");
    expect(result).not.toHaveProperty("totalAmount");
    expect(result).not.toHaveProperty("paymentStatus");
    expect(result).not.toHaveProperty("status");
    expect(result).not.toHaveProperty("userId");

    expect(result.items[0]).toEqual({
      menuItemId: MENU_ID,
      quantity: 2,
    });
  });
});

describe("Order item validation", () => {
  it("should reject an empty cart", () => {
    expect(
      orderItemsSchema.safeParse([]).success,
    ).toBe(false);
  });

  it("should reject invalid menu item IDs", () => {
    expect(
      orderItemsSchema.safeParse([
        {
          menuItemId: "invalid",
          quantity: 1,
        },
      ]).success,
    ).toBe(false);
  });

  it.each([
    0,
    -1,
    101,
    1.5,
    "2",
    null,
    NaN,
    Infinity,
  ])("should reject invalid quantity %s", (quantity) => {
    expect(
      orderItemsSchema.safeParse([
        {
          menuItemId: MENU_ID,
          quantity,
        },
      ]).success,
    ).toBe(false);
  });

  it.each([1, 50, 100])(
    "should accept valid quantity %s",
    (quantity) => {
      expect(
        orderItemsSchema.safeParse([
          {
            menuItemId: MENU_ID,
            quantity,
          },
        ]).success,
      ).toBe(true);
    },
  );

  it("should accept 100 cart entries", () => {
    const items = Array.from(
      { length: 100 },
      (_, index) => ({
        menuItemId: index
          .toString(16)
          .padStart(24, "0"),
        quantity: 1,
      }),
    );

    expect(
      orderItemsSchema.safeParse(items).success,
    ).toBe(true);
  });

  it("should reject more than 100 cart entries", () => {
    const items = Array.from(
      { length: 101 },
      (_, index) => ({
        menuItemId: index
          .toString(16)
          .padStart(24, "0"),
        quantity: 1,
      }),
    );

    expect(
      orderItemsSchema.safeParse(items).success,
    ).toBe(false);
  });

  it("should accept duplicate items within quantity limit", () => {
    expect(
      orderItemsSchema.safeParse([
        { menuItemId: MENU_ID, quantity: 40 },
        { menuItemId: MENU_ID, quantity: 60 },
      ]).success,
    ).toBe(true);
  });

  it("should reject duplicate quantities above 100", () => {
    expect(
      orderItemsSchema.safeParse([
        { menuItemId: MENU_ID, quantity: 60 },
        { menuItemId: MENU_ID, quantity: 41 },
      ]).success,
    ).toBe(false);
  });

  it("should detect duplicates with different ID casing", () => {
    expect(
      orderItemsSchema.safeParse([
        {
          menuItemId: MENU_ID,
          quantity: 60,
        },
        {
          menuItemId: MENU_ID.toUpperCase(),
          quantity: 50,
        },
      ]).success,
    ).toBe(false);
  });
});

describe("Price preview schema", () => {
  const validPreview = {
    items: validOrder.items,
    city: "Udaipur",
    area: "Hiran Magri",
  };

  it("should accept a valid preview", () => {
    expect(
      previewOrderPriceSchema.safeParse(validPreview)
        .success,
    ).toBe(true);
  });

  it("should accept a saved address", () => {
    expect(
      previewOrderPriceSchema.safeParse({
        items: validOrder.items,
        addressId: ADDRESS_ID,
      }).success,
    ).toBe(true);
  });

  it.each([
    { city: undefined },
    { area: undefined },
    { city: " " },
    { area: " " },
    { items: [] },
    { addressId: "invalid" },
  ])("should reject invalid preview %j", (fields) => {
    expect(
      previewOrderPriceSchema.safeParse({
        ...validPreview,
        ...fields,
      }).success,
    ).toBe(false);
  });
});

describe("Owner order status schema", () => {
  it.each([
    "confirmed",
    "preparing",
    "ready_for_pickup",
  ])("should accept owner status %s", (status) => {
    expect(
      updateOwnerOrderStatusSchema.safeParse({
        status,
      }).success,
    ).toBe(true);
  });

  it.each([
    "pending",
    "out_for_delivery",
    "delivered",
    "cancelled",
    "invalid",
  ])("should reject owner status %s", (status) => {
    expect(
      updateOwnerOrderStatusSchema.safeParse({
        status,
      }).success,
    ).toBe(false);
  });
});

describe("Admin order status schema", () => {
  it.each([
    "confirmed",
    "preparing",
    "ready_for_pickup",
    "cancelled",
  ])("should accept admin status %s", (status) => {
    expect(
      updateAdminOrderStatusSchema.safeParse({
        status,
      }).success,
    ).toBe(true);
  });

  it.each([
    "pending",
    "out_for_delivery",
    "delivered",
    "invalid",
  ])("should reject admin status %s", (status) => {
    expect(
      updateAdminOrderStatusSchema.safeParse({
        status,
      }).success,
    ).toBe(false);
  });
});
