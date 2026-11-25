import type { Restaurant } from "@/types/restaurant";

import type {
  RestaurantSearchParams,
  RestaurantSearchResponse,
  RestaurantPagination,
} from "@/types/restaurantSearch";

import {
  buildRestaurantSearchParams,
} from "@/utils/restaurantSearchParams";

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ||
  process.env.API_URL ||
  "http://localhost:5000"
).replace(/\/+$/, "");

// Existing restaurant list response
interface RestaurantListResponse {
  success: boolean;
  count: number;
  data: Restaurant[];
  message?: string;
}

// Existing restaurant details response
interface RestaurantDetailsResponse {
  success: boolean;
  data: Restaurant;
  message?: string;
}

// Existing location filter
export interface RestaurantLocationFilter {
  city?: string;
  area?: string;
}

// Advanced restaurant search result
export interface RestaurantSearchResult {
  restaurants: Restaurant[];
  count: number;
  pagination: RestaurantPagination;
}

// Shared API response parser
async function parseResponse<T>(
  response: Response,
): Promise<T> {
  let result: T & {
    success?: boolean;
    message?: string;
  };

  try {
    result = await response.json();
  } catch (error) {
    if (
      error instanceof Error &&
      error.name === "AbortError"
    ) {
      throw error;
    }

    throw new Error(
      "Invalid restaurant API response",
    );
  }

  if (!response.ok || !result?.success) {
    throw new Error(
      result?.message ||
        "Restaurant API request failed",
    );
  }

  return result;
}

// Fetch restaurants with optional location filtering.
// Preserved for existing components.
export async function getRestaurants(
  filters: RestaurantLocationFilter = {},
  signal?: AbortSignal,
): Promise<Restaurant[]> {
  const params = new URLSearchParams();

  if (filters.city?.trim()) {
    params.set(
      "city",
      filters.city.trim(),
    );
  }

  if (filters.area?.trim()) {
    params.set(
      "area",
      filters.area.trim(),
    );
  }

  const query = params.toString();

  const url = `${API_URL}/api/restaurants${
    query ? `?${query}` : ""
  }`;

  const response = await fetch(url, {
    cache: "no-store",
    signal,
  });

  const result =
    await parseResponse<RestaurantListResponse>(
      response,
    );

  if (!Array.isArray(result.data)) {
    throw new Error(
      "Invalid restaurant list response",
    );
  }

  return result.data;
}

// Fetch restaurants using advanced search and filters.
export async function searchRestaurants(
  filters: RestaurantSearchParams = {},
  signal?: AbortSignal,
): Promise<RestaurantSearchResult> {
  // Default pagination and sorting
  const searchFilters: RestaurantSearchParams = {
    ...filters,

    page: filters.page ?? 1,
    limit: filters.limit ?? 12,
    sort: filters.sort ?? "rating_desc",
  };

  // Generate query parameters
  const query =
    buildRestaurantSearchParams(
      searchFilters,
    );

  const url = `${API_URL}/api/restaurants${
    query ? `?${query}` : ""
  }`;

  // Send API request
  const response = await fetch(url, {
    method: "GET",
    cache: "no-store",
    signal,
  });

  const result = await parseResponse<
    RestaurantSearchResponse<Restaurant>
  >(response);

  // Validate restaurant data
  if (!Array.isArray(result.data)) {
    throw new Error(
      "Invalid restaurant search response",
    );
  }

  // Pagination is required for advanced search
  if (!result.pagination) {
    throw new Error(
      "Restaurant pagination information is missing",
    );
  }

  return {
    restaurants: result.data,
    count: result.count,
    pagination: result.pagination,
  };
}

// Fetch a restaurant by MongoDB ID.
export async function getRestaurantById(
  id: string,
  signal?: AbortSignal,
): Promise<Restaurant | null> {
  const response = await fetch(
    `${API_URL}/api/restaurants/${encodeURIComponent(id)}`,
    {
      cache: "no-store",
      signal,
    },
  );

  if (
    response.status === 404 ||
    response.status === 400
  ) {
    return null;
  }

  const result =
    await parseResponse<RestaurantDetailsResponse>(
      response,
    );

  if (!result.data) {
    throw new Error(
      "Invalid restaurant API response",
    );
  }

  return result.data;
}
