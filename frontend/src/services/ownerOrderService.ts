
const API_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"
).replace(/\/$/, "");

export type OwnerOrderStatus =
  | "pending"
  | "confirmed"
  | "preparing"
  | "ready_for_pickup"
  | "out_for_delivery"
  | "delivered"
  | "cancelled";

export type OwnerPaymentMethod = "COD" | "RAZORPAY";

export type OwnerPaymentStatus =
  | "pending"
  | "paid"
  | "failed"
  | "refunded";

export interface OwnerOrderItem {
  menuItemId: string;
  name: string;
  price: number;
  quantity: number;
}

export interface OrderStatusHistory {
  status: OwnerOrderStatus;
  updatedAt: string;
  updatedBy?: string;
}

export interface OwnerOrder {
  _id: string;
  restaurantId: string;
  userId: string;

  customerName: string;
  phone: string;
  address: string;

  items: OwnerOrderItem[];

  subtotal: number;
  deliveryFee: number;
  taxAmount: number;
  totalAmount: number;

  paymentMethod: OwnerPaymentMethod;
  paymentStatus: OwnerPaymentStatus;

  status: OwnerOrderStatus;

  deliveryPartnerId?: string;
  assignedAt?: string;
  pickedUpAt?: string;
  deliveredAt?: string;

  statusHistory?: OrderStatusHistory[];

  createdAt: string;
  updatedAt: string;
}

export interface OwnerOrderStats {
  totalOrders: number;
  pendingOrders: number;
  confirmedOrders: number;
  preparingOrders: number;
  readyForPickupOrders: number;
  outForDeliveryOrders: number;
  deliveredOrders: number;
  cancelledOrders: number;
  revenue: number;
}

interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data?: T;
}

async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    credentials: "include",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  const result: ApiResponse<T> = await response.json();

  if (!response.ok || !result.success) {
    throw new Error(result.message || "Request failed");
  }

  if (result.data === undefined) {
    throw new Error("Invalid server response");
  }

  return result.data;
}

export function getOwnerOrders(
  signal?: AbortSignal
): Promise<OwnerOrder[]> {
  return apiRequest<OwnerOrder[]>("/api/owner/orders", {
    signal,
  });
}

export function getOwnerOrderStats(
  signal?: AbortSignal
): Promise<OwnerOrderStats> {
  return apiRequest<OwnerOrderStats>(
    "/api/owner/orders/stats",
    { signal }
  );
}

export function getOwnerOrderById(
  orderId: string
): Promise<OwnerOrder> {
  return apiRequest<OwnerOrder>(
    `/api/owner/orders/${encodeURIComponent(orderId)}`
  );
}

export function updateOwnerOrderStatus(
  orderId: string,
  status: OwnerOrderStatus
): Promise<OwnerOrder> {
  return apiRequest<OwnerOrder>(
    `/api/owner/orders/${encodeURIComponent(orderId)}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }
  );
}
