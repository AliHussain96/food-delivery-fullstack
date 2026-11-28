import { createHmac } from "node:crypto";

import {
  createCheckoutFixture,
  createTestOrder,
} from "./orderHelpers";

import { createAuthenticatedUser } from "./authHelpers";

import type { IOrder } from "../../src/models/Orders";

export const TEST_GATEWAY_ORDER_ID = "order_Test123";
export const TEST_GATEWAY_PAYMENT_ID = "pay_Test123";

export async function createPaymentFixture() {
  const customer = await createAuthenticatedUser("customer");

  const checkout = await createCheckoutFixture();

  return {
    customer,
    ...checkout,
  };
}

export type PaymentFixture = Awaited<
  ReturnType<typeof createPaymentFixture>
>;

export async function createOnlineOrder(
  fixture: PaymentFixture,
  overrides: Partial<IOrder> = {},
) {
  return createTestOrder(
    fixture.customer.userId,
    fixture.restaurantId,
    fixture.firstItemId,
    {
      paymentMethod: "RAZORPAY",
      paymentStatus: "pending",
      status: "pending",
      ...overrides,
    },
  );
}

export function createPaymentSignature(
  gatewayOrderId = TEST_GATEWAY_ORDER_ID,
  paymentId = TEST_GATEWAY_PAYMENT_ID,
) {
  const secret = process.env.RAZORPAY_KEY_SECRET;

  if (process.env.NODE_ENV !== "test" || !secret) {
    throw new Error("Test payment secret is required");
  }

  return createHmac("sha256", secret)
    .update(`${gatewayOrderId}|${paymentId}`)
    .digest("hex");
}

export function createVerificationPayload(
  orderId: string,
  gatewayOrderId = TEST_GATEWAY_ORDER_ID,
  paymentId = TEST_GATEWAY_PAYMENT_ID,
) {
  return {
    orderId,

    razorpay_order_id: gatewayOrderId,

    razorpay_payment_id: paymentId,

    razorpay_signature: createPaymentSignature(
      gatewayOrderId,
      paymentId,
    ),
  };
}

export function createGatewayOrder(
  overrides: Record<string, unknown> = {},
) {
  return {
    id: TEST_GATEWAY_ORDER_ID,
    amount: 22500,
    currency: "INR",
    ...overrides,
  };
}

export function createCapturedPayment(
  overrides: Record<string, unknown> = {},
) {
  return {
    id: TEST_GATEWAY_PAYMENT_ID,
    order_id: TEST_GATEWAY_ORDER_ID,
    amount: 22500,
    currency: "INR",
    status: "captured",
    ...overrides,
  };
}
