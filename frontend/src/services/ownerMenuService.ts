
const API_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"
).replace(/\/$/, "");

export interface OwnerMenuItem {
  _id: string;
  restaurantId: string;
  name: string;
  description: string;
  price: number;
  image: string;
  category: string;
  isAvailable: boolean;
}

export interface MenuItemPayload {
  name: string;
  description: string;
  price: number;
  image: string;
  category: string;
  isAvailable: boolean;
}

interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data?: T;
}

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    credentials: "include",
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
    throw new Error("Missing response data");
  }

  return result.data;
}

export function getOwnerMenu(restaurantId: string) {
  return request<OwnerMenuItem[]>(
    `/api/owner/restaurants/${restaurantId}/menu`
  );
}

export function createOwnerMenuItem(
  restaurantId: string,
  payload: MenuItemPayload
) {
  return request<OwnerMenuItem>(
    `/api/owner/restaurants/${restaurantId}/menu`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

export function updateOwnerMenuItem(
  restaurantId: string,
  itemId: string,
  payload: Partial<MenuItemPayload>
) {
  return request<OwnerMenuItem>(
    `/api/owner/restaurants/${restaurantId}/menu/${itemId}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    }
  );
}

export async function deleteOwnerMenuItem(
  restaurantId: string,
  itemId: string
): Promise<void> {
  const response = await fetch(
    `${API_URL}/api/owner/restaurants/${restaurantId}/menu/${itemId}`,
    {
      method: "DELETE",
      credentials: "include",
    }
  );

  const result: { success: boolean; message?: string } =
    await response.json();

  if (!response.ok || !result.success) {
    throw new Error(result.message || "Unable to delete menu item");
  }
}
