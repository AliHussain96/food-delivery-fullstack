
const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:5000"
).replace(/\/$/, "");

export interface DailySale {
  date: string;
  revenue: number;
  orders: number;
}

export interface RestaurantPerformance {
  restaurantId: string;
  restaurantName: string;
  deliveredOrders: number;
  completedOrderValue: number;
}

export interface OwnerAnalytics {
  totalRestaurants: number;
  totalOrders: number;

  statuses: {
    pending: number;
    confirmed: number;
    preparing: number;
    ready_for_pickup: number;
    out_for_delivery: number;
    delivered: number;
    cancelled: number;
  };

  completedOrderValue: number;
  dailySales: DailySale[];
  restaurantPerformance: RestaurantPerformance[];
}

export async function getOwnerAnalytics(
  signal?: AbortSignal
): Promise<OwnerAnalytics> {
  const response = await fetch(
    `${API_URL}/api/owner/analytics`,
    {
      credentials: "include",
      cache: "no-store",
      signal,
    }
  );

  const result = await response.json();

  if (!response.ok || !result.success) {
    throw new Error(
      result.message || "Unable to fetch analytics"
    );
  }

  return result.data as OwnerAnalytics;
}
