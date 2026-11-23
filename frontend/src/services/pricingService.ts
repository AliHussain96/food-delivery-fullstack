const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000").replace(/\/$/, "");

export interface OrderPricePreview {
  subtotal: number;
  deliveryFee: number;
  taxAmount: number;
  totalAmount: number;
}

export interface PricePreviewPayload {
  items: { menuItemId: string; quantity: number }[];
  addressId?: string;
  city?: string;
  area?: string;
}

export async function getOrderPricePreview(
  payload: PricePreviewPayload,
  signal?: AbortSignal,
): Promise<OrderPricePreview> {
  const response = await fetch(`${API_URL}/api/orders/preview`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  });
  const result: { success?: boolean; message?: string; data?: Partial<OrderPricePreview> } = await response.json();
  if (!response.ok || !result.success || !result.data) {
    throw new Error(result.message || "Unable to calculate order price.");
  }
  const data = result.data;
  if (![data.subtotal, data.deliveryFee, data.taxAmount, data.totalAmount].every(
    (value) => typeof value === "number" && Number.isFinite(value) && value >= 0,
  )) {
    throw new Error("Invalid pricing response from server.");
  }
  return data as OrderPricePreview;
}
