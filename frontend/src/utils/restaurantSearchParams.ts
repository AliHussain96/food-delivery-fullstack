import type {
  RestaurantSearchParams,
} from "@/types/restaurantSearch";

export function buildRestaurantSearchParams(
  filters: RestaurantSearchParams,
): string {
  const params = new URLSearchParams();

  if (filters.search?.trim()) {
    params.set(
      "search",
      filters.search.trim(),
    );
  }

  if (
    filters.cuisine?.trim() &&
    filters.cuisine !== "all"
  ) {
    params.set(
      "cuisine",
      filters.cuisine.trim(),
    );
  }

  if (filters.minRating !== undefined) {
    params.set(
      "minRating",
      String(filters.minRating),
    );
  }

  if (filters.minPrice !== undefined) {
    params.set(
      "minPrice",
      String(filters.minPrice),
    );
  }

  if (filters.maxPrice !== undefined) {
    params.set(
      "maxPrice",
      String(filters.maxPrice),
    );
  }

  if (filters.city?.trim()) {
    params.set(
      "city",
      filters.city.trim(),
    );

    if (filters.area?.trim()) {
      params.set(
        "area",
        filters.area.trim(),
      );
    }
  }

  if (filters.sort) {
    params.set("sort", filters.sort);
  }

  if (filters.page !== undefined) {
    params.set(
      "page",
      String(filters.page),
    );
  }

  if (filters.limit !== undefined) {
    params.set(
      "limit",
      String(filters.limit),
    );
  }

  return params.toString();
}