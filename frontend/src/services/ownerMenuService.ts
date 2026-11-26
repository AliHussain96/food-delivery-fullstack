import type {
  ManagedImageFields,
  CreateImagePayload,
  UpdateImagePayload,
} from "@/types/imagePayload";

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:5000"
).replace(/\/$/, "");

// Menu item response type
export interface OwnerMenuItem
  extends ManagedImageFields {
  _id: string;
  restaurantId: string;
  name: string;
  description: string;
  price: number;
  category: string;
  isAvailable: boolean;
}

// Common menu item fields
interface MenuItemFormFields {
  name: string;
  description: string;
  price: number;
  category: string;
  isAvailable: boolean;
}

// Create menu item payload
export type CreateMenuItemPayload =
  MenuItemFormFields &
  CreateImagePayload;

// Update menu item payload
export type UpdateMenuItemPayload =
  Partial<MenuItemFormFields> &
  UpdateImagePayload;

// Preserve existing type for current forms
export interface MenuItemPayload
  extends MenuItemFormFields {
  image: string;
}

interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data?: T;
}

// Shared API request
async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(
    `${API_URL}${path}`,
    {
      ...options,
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...options.headers,
      },
    },
  );

  const result: ApiResponse<T> =
    await response.json();

  if (!response.ok || !result.success) {
    throw new Error(
      result.message || "Request failed",
    );
  }

  if (result.data === undefined) {
    throw new Error(
      "Missing response data",
    );
  }

  return result.data;
}

// Get restaurant menu
export function getOwnerMenu(
  restaurantId: string,
) {
  return request<OwnerMenuItem[]>(
    `/api/owner/restaurants/${encodeURIComponent(
      restaurantId,
    )}/menu`,
  );
}

// Create menu item
export function createOwnerMenuItem(
  restaurantId: string,
  payload: CreateMenuItemPayload,
) {
  return request<OwnerMenuItem>(
    `/api/owner/restaurants/${encodeURIComponent(
      restaurantId,
    )}/menu`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
}

// Update menu item
export function updateOwnerMenuItem(
  restaurantId: string,
  itemId: string,
  payload: UpdateMenuItemPayload,
) {
  return request<OwnerMenuItem>(
    `/api/owner/restaurants/${encodeURIComponent(
      restaurantId,
    )}/menu/${encodeURIComponent(itemId)}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
}

// Delete menu item
export async function deleteOwnerMenuItem(
  restaurantId: string,
  itemId: string,
): Promise<void> {
  const response = await fetch(
    `${API_URL}/api/owner/restaurants/${encodeURIComponent(
      restaurantId,
    )}/menu/${encodeURIComponent(itemId)}`,
    {
      method: "DELETE",
      credentials: "include",
    },
  );

  const result: {
    success: boolean;
    message?: string;
  } = await response.json();

  if (!response.ok || !result.success) {
    throw new Error(
      result.message ||
        "Unable to delete menu item",
    );
  }
}
