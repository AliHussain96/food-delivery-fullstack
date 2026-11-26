import type {
  ManagedImageFields,
  CreateImagePayload,
  UpdateImagePayload,
} from "@/types/imagePayload";

// ======================================
// RESTAURANT RESPONSE TYPE
// ======================================

export interface Restaurant
  extends ManagedImageFields {
  _id: string;
  name: string;
  cuisine: string;
  rating: number;
  deliveryTime: string;
  description: string;

  totalReviews?: number;
  city?: string;
  area?: string;
  deliveryAreas?: string[];
  ownerId?: string;
}

// Common restaurant form fields
export interface RestaurantFormFields {
  name: string;
  cuisine: string;
  rating: number;
  deliveryTime: string;
  description: string;
}

// Preserve existing input type
export interface RestaurantInput
  extends RestaurantFormFields {
  image: string;
}

// Create restaurant payload
export type CreateRestaurantInput =
  RestaurantFormFields &
  CreateImagePayload;

// Update restaurant payload
export type UpdateRestaurantInput =
  Partial<RestaurantFormFields> &
  UpdateImagePayload;

// ======================================
// MENU ITEM RESPONSE TYPE
// ======================================

export interface MenuItem
  extends ManagedImageFields {
  _id: string;
  restaurantId: string;
  name: string;
  description: string;
  price: number;
  category: string;
  isAvailable: boolean;
}

// Common menu item form fields
export interface MenuItemFormFields {
  name: string;
  description: string;
  price: number;
  category: string;
  isAvailable: boolean;
}

// Preserve existing menu input type
export interface MenuItemInput
  extends MenuItemFormFields {
  image: string;
}

// Create menu item payload
export type CreateMenuItemInput =
  MenuItemFormFields &
  CreateImagePayload;

// Update menu item payload
export type UpdateMenuItemInput =
  Partial<MenuItemFormFields> &
  UpdateImagePayload;
  