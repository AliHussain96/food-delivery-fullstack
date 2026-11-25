// Supported restaurant sorting options
export type RestaurantSort =
  | "rating_desc"
  | "rating_asc"
  | "name_asc"
  | "name_desc"
  | "price_asc"
  | "price_desc"
  | "delivery_asc"
  | "newest";

// Search and filter parameters
export interface RestaurantSearchParams {
  search?: string;
  cuisine?: string;
  minRating?: number;
  minPrice?: number;
  maxPrice?: number;

  // Existing location filters
  city?: string;
  area?: string;

  // Sorting
  sort?: RestaurantSort;

  // Pagination
  page?: number;
  limit?: number;
}

// Additional calculated restaurant fields
export interface RestaurantMenuStats {
  startingPrice: number | null;
  maximumPrice: number | null;
  availableMenuItems: number;
}

// Pagination information
export interface RestaurantPagination {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

// Generic restaurant search response
export interface RestaurantSearchResponse<T> {
  success: boolean;
  count: number;
  data: T[];
  pagination?: RestaurantPagination;
  message?: string;
}

// Default filter values
export const DEFAULT_RESTAURANT_FILTERS = {
  search: "",
  cuisine: "",
  minRating: 0,
  sort: "rating_desc",
  page: 1,
  limit: 12,
} satisfies RestaurantSearchParams;
