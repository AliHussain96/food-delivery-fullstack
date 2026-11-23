import type { RazorpayPaymentResponse } from "@/types/razorpay";

const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000").replace(/\/$/, "");

export interface PaymentOrder {
  orderId: string;
  razorpayOrderId: string;
  amount: number; // paise, returned by backend
  currency: string;
  keyId: string;
}

let scriptPromise: Promise<void> | null = null;

function loadRazorpay(): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Razorpay Checkout requires a browser."));
  }
  if (window.Razorpay) return Promise.resolve();
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => {
      if (window.Razorpay) resolve();
      else reject(new Error("Razorpay Checkout script did not initialize."));
    };
    script.onerror = () => reject(new Error("Unable to load Razorpay Checkout."));
    document.body.appendChild(script);
  }).catch((error: unknown) => {
    scriptPromise = null;
    throw error;
  });
  return scriptPromise;
}

async function postJson(path: string, body: unknown): Promise<unknown> {
  const response = await fetch(`${API_URL}${path}`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const result: unknown = await response.json();
  if (!result || typeof result !== "object") {
    throw new Error("Unexpected response from payment server.");
  }
  const json = result as { success?: boolean; message?: string; data?: unknown };
  if (!response.ok || !json.success) {
    throw new Error(json.message || "Payment request failed.");
  }
  return json.data;
}

export async function startRazorpayPayment(orderId: string): Promise<PaymentOrder> {
  const data = (await postJson("/api/payments/create-order", { orderId })) as Partial<PaymentOrder> | null;
  if (
    !data || typeof data.orderId !== "string" ||
    typeof data.razorpayOrderId !== "string" ||
    typeof data.keyId !== "string" ||
    typeof data.currency !== "string" ||
    typeof data.amount !== "number" ||
    !Number.isSafeInteger(data.amount) || data.amount <= 0
  ) {
    throw new Error("Invalid payment order response from server.");
  }
  return data as PaymentOrder;
}

export async function verifyRazorpayPayment(
  orderId: string,
  response: RazorpayPaymentResponse
): Promise<void> {
  await postJson("/api/payments/verify", { orderId, ...response });
}

export async function openRazorpayCheckout(
  payment: PaymentOrder,
  prefill: { name?: string; contact?: string },
  onVerified: (orderId: string) => void | Promise<void>,
  onIssue: (message: string, paymentMayHaveSucceeded: boolean) => void
): Promise<void> {
  await loadRazorpay();
  const Razorpay = window.Razorpay;
  if (!Razorpay) throw new Error("Razorpay Checkout is unavailable.");

  const checkout = new Razorpay({
    key: payment.keyId,
    amount: payment.amount,
    currency: payment.currency,
    name: "FoodNest",
    description: "Food order payment",
    order_id: payment.razorpayOrderId,
    prefill,
    handler: (response) => {
      void (async () => {
        try {
          await verifyRazorpayPayment(payment.orderId, response);
          await onVerified(payment.orderId);
        } catch (error) {
          onIssue(
            `${error instanceof Error ? error.message : "Payment verification failed."} Payment may have succeeded; check the order status before retrying.`,
            true
          );
        }
      })();
    },
    modal: {
  ondismiss: () => {
    console.log("Razorpay payment window closed");
  },
},
  });
  checkout.on("payment.failed", (data) => {
    onIssue(data.error?.description || "Payment failed. You can retry the same order.", false);
  });
  checkout.open();
}
