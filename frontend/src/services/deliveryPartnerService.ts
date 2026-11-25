const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:5000"
).replace(/\/$/, "");

export type DeliveryOrderStatus =
  | "pending"
  | "confirmed"
  | "preparing"
  | "ready_for_pickup"
  | "out_for_delivery"
  | "delivered"
  | "cancelled";

export type DeliveryPaymentMethod =
  | "COD"
  | "RAZORPAY";

export type DeliveryPaymentStatus =
  | "pending"
  | "paid"
  | "failed"
  | "refunded";

export interface DeliveryPartner {
  _id: string;
  name: string;
}

export interface DeliveryOrderItem {
  menuItemId: string;
  name: string;
  price: number;
  quantity: number;
}

export interface OrderStatusHistory {
  status: DeliveryOrderStatus;
  updatedAt: string;
  updatedBy?: string;
}

export interface DeliveryOrder {
  _id: string;
  userId: string;
  restaurantId?: string;

  customerName: string;
  phone: string;
  address: string;

  items: DeliveryOrderItem[];

  subtotal: number;
  deliveryFee: number;
  taxAmount: number;
  totalAmount: number;

  paymentMethod: DeliveryPaymentMethod;
  paymentStatus: DeliveryPaymentStatus;

  status: DeliveryOrderStatus;

  deliveryPartnerId?: string;
  assignedAt?: string;
  pickedUpAt?: string;
  deliveredAt?: string;

  statusHistory: OrderStatusHistory[];

  createdAt: string;
  updatedAt: string;
}

interface ApiResponse<T> {
  success: boolean;
  message?: string;
  count?: number;
  data?: T;
}

async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);

  if (options.body) {
    headers.set(
      "Content-Type",
      "application/json",
    );
  }

  const response = await fetch(
    `${API_URL}${path}`,
    {
      ...options,
      credentials: "include",
      cache: "no-store",
      headers,
    },
  );

  const result: ApiResponse<T> =
    await response.json();

  if (!response.ok || !result.success) {
    throw new Error(
      result.message ||
        "Unable to complete request",
    );
  }

  if (result.data === undefined) {
    throw new Error("Invalid server response");
  }

  return result.data;
}

// Get all delivery partners (restaurant owner)
export function getDeliveryPartners(
  signal?: AbortSignal,
): Promise<DeliveryPartner[]> {
  return apiRequest<DeliveryPartner[]>(
    "/api/owner/delivery-partners",
    { signal },
  );
}

// Assign delivery partner (restaurant owner)
export function assignDeliveryPartner(
  orderId: string,
  deliveryPartnerId: string,
): Promise<DeliveryOrder> {
  return apiRequest<DeliveryOrder>(
    `/api/owner/orders/${encodeURIComponent(orderId)}/assign`,
    {
      method: "PATCH",
      body: JSON.stringify({
        deliveryPartnerId,
      }),
    },
  );
}

// Get assigned orders (delivery partner)
export function getDeliveryOrders(
  signal?: AbortSignal,
): Promise<DeliveryOrder[]> {
  return apiRequest<DeliveryOrder[]>(
    "/api/delivery/orders",
    { signal },
  );
}

// Get individual assigned order
export function getDeliveryOrderById(
  orderId: string,
  signal?: AbortSignal,
): Promise<DeliveryOrder> {
  return apiRequest<DeliveryOrder>(
    `/api/delivery/orders/${encodeURIComponent(orderId)}`,
    { signal },
  );
}

// Update delivery order status
export async function updateDeliveryOrderStatus(
  orderId: string,
  status: "out_for_delivery" | "delivered",
  paymentCollected: boolean = false
): Promise<DeliveryOrder> {
  return apiRequest<DeliveryOrder>(
    `/api/delivery/orders/${encodeURIComponent(orderId)}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({
        status,
        paymentCollected,
      }),
    }
  );
}
