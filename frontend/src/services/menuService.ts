import type { MenuItem } from "@/types/menu";

interface MenuResponse {
  success: boolean;
  count?: number;
  data: MenuItem[];
}

const API_URL = (
  process.env.API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:5000"
).replace(/\/+$/, "");

// Shared menu API request
async function fetchMenu(
  path: string,
  signal?: AbortSignal,
): Promise<MenuItem[]> {
  const response = await fetch(
    `${API_URL}${path}`,
    {
      cache: "no-store",
      signal,
    },
  );

  if (!response.ok) {
    throw new Error(
      `Failed to fetch menu (${response.status})`,
    );
  }

  const result: MenuResponse =
    await response.json();

  if (
    !result?.success ||
    !Array.isArray(result.data)
  ) {
    throw new Error(
      "Invalid menu API response",
    );
  }

  return result.data;
}

// Get all menu items for homepage
export async function getAllMenuItems(
  signal?: AbortSignal,
): Promise<MenuItem[]> {
  return fetchMenu(
    "/api/menu",
    signal,
  );
}

// Get menu items for a restaurant
export async function getRestaurantMenu(
  restaurantId: string,
  signal?: AbortSignal,
): Promise<MenuItem[]> {
  return fetchMenu(
    `/api/restaurants/${encodeURIComponent(restaurantId)}/menu`,
    signal,
  );
}
