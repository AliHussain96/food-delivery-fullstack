"use client";

import {
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  RefreshCw,
  AlertCircle,
  SearchX,
  MapPin,
} from "lucide-react";

import RestaurantCard from "@/components/RestaurantCard";

import RestaurantLocationFilter from "@/components/RestaurantLocationFilter";

import AdvancedRestaurantFilters, {
  INITIAL_RESTAURANT_FILTERS,
  type RestaurantFilterValues,
} from "@/components/restaurants/AdvancedRestaurantFilters";

import RestaurantPagination from "@/components/restaurants/RestaurantPagination";

import { useLocation } from "@/context/LocationContext";

import { useDebounce } from "@/hooks/useDebounce";

import {
  searchRestaurants,
} from "@/services/restaurantService";

import type {
  Restaurant,
} from "@/types/restaurant";

import type {
  RestaurantPagination as Pagination,
} from "@/types/restaurantSearch";

interface Props {
  restaurants: Restaurant[];
}

const PAGE_SIZE = 12;

// Generate unique, case-insensitive options
function getUniqueValues(
  values: string[],
): string[] {
  const uniqueValues = new Map<string, string>();

  for (const value of values) {
    const normalized = value.trim();

    if (normalized) {
      const key = normalized.toLowerCase();

      if (!uniqueValues.has(key)) {
        uniqueValues.set(key, normalized);
      }
    }
  }

  return Array.from(
    uniqueValues.values(),
  ).sort((a, b) => a.localeCompare(b));
}

// Validate optional price inputs
function isValidPrice(value: string): boolean {
  if (value === "") {
    return true;
  }

  const number = Number(value);

  return (
    Number.isFinite(number) &&
    number >= 0
  );
}

export default function LocationAwareRestaurants({
  restaurants,
}: Props) {
  // Existing location context
  const {
    location,
    setLocation,
    clearLocation,
    locationLoaded,
  } = useLocation();

  const city = location?.city ?? "";
  const area = location?.area ?? "";

  // Search and filter state
  const [filters, setFilters] =
    useState<RestaurantFilterValues>({
      ...INITIAL_RESTAURANT_FILTERS,
    });

  // API results
  const [results, setResults] =
    useState<Restaurant[]>([]);

  const [pagination, setPagination] =
    useState<Pagination | null>(null);

  // Pagination state
  const [pageSelection, setPageSelection] =
    useState({
      key: "",
      page: 1,
    });

  // Loading and error states
  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState("");

  const [retryCount, setRetryCount] =
    useState(0);

  const [completedRequestKey, setCompletedRequestKey] =
    useState("");

  // Debounce search and price inputs
  const debouncedSearch = useDebounce(
    filters.search.trim(),
    400,
  );

  const debouncedMinPrice = useDebounce(
    filters.minPrice,
    400,
  );

  const debouncedMaxPrice = useDebounce(
    filters.maxPrice,
    400,
  );

  // Detect pending debounce
  const isDebouncing =
    filters.search.trim() !== debouncedSearch ||
    filters.minPrice !== debouncedMinPrice ||
    filters.maxPrice !== debouncedMaxPrice;

  // Validate price range
  const invalidPrice =
    !isValidPrice(filters.minPrice) ||
    !isValidPrice(filters.maxPrice) ||
    (
      filters.minPrice !== "" &&
      filters.maxPrice !== "" &&
      Number(filters.minPrice) >
        Number(filters.maxPrice)
    );

  // Preserve location-based restaurant discovery.
  // Use original restaurant data for filter options,
  // not the current paginated API results.
  const locationRestaurants = useMemo(() => {
    if (!city) {
      return restaurants;
    }

    return restaurants.filter((restaurant) => {
      const matchesCity =
        restaurant.city?.trim().toLowerCase() ===
        city.trim().toLowerCase();

      const matchesArea =
        !area ||
        restaurant.deliveryAreas?.some(
          (deliveryArea) =>
            deliveryArea.trim().toLowerCase() ===
            area.trim().toLowerCase(),
        );

      return matchesCity && matchesArea;
    });
  }, [restaurants, city, area]);

  // Dynamic cuisine options
  const cuisines = useMemo(() => {
    const values = locationRestaurants
      .map((restaurant) =>
        restaurant.cuisine?.trim(),
      )
      .filter(
        (value): value is string =>
          Boolean(value),
      );

    // Preserve a selected cuisine when location changes
    if (filters.cuisine) {
      const alreadyExists = values.some(
        (value) =>
          value.toLowerCase() ===
          filters.cuisine.toLowerCase(),
      );

      if (!alreadyExists) {
        values.push(filters.cuisine);
      }
    }

    const unique = getUniqueValues(values);

    // Preserve exact selected value for the select input
    return unique.map((value) =>
      value.toLowerCase() ===
      filters.cuisine.toLowerCase()
        ? filters.cuisine
        : value,
    );
  }, [
    locationRestaurants,
    filters.cuisine,
  ]);

  // Identify the current filter combination.
  // Changing any filter automatically resets pagination.
  const filterKey = JSON.stringify({
    search: filters.search.trim(),
    cuisine: filters.cuisine,
    minRating: filters.minRating,
    minPrice: filters.minPrice,
    maxPrice: filters.maxPrice,
    sort: filters.sort,
    city,
    area,
  });

  const page =
    pageSelection.key === filterKey
      ? pageSelection.page
      : 1;

  // Identify each API request
  const requestKey = JSON.stringify({
    filterKey,
    page,
    retryCount,
  });

  // Fetch matching restaurants from the backend
  useEffect(() => {
    // Wait until saved location is restored
    if (!locationLoaded) {
      return;
    }

    // Do not send invalid or outdated filter values
    if (invalidPrice || isDebouncing) {
      return;
    }

    const controller = new AbortController();

    let active = true;

    async function loadRestaurants() {
      try {
        setLoading(true);
        setError("");

        const result = await searchRestaurants(
          {
            search:
              debouncedSearch || undefined,

            cuisine:
              filters.cuisine || undefined,

            minRating:
              filters.minRating > 0
                ? filters.minRating
                : undefined,

            minPrice:
              debouncedMinPrice !== ""
                ? Number(debouncedMinPrice)
                : undefined,

            maxPrice:
              debouncedMaxPrice !== ""
                ? Number(debouncedMaxPrice)
                : undefined,

            city: city || undefined,

            area: area || undefined,

            sort: filters.sort,

            page,

            limit: PAGE_SIZE,
          },
          controller.signal,
        );

        // Ignore outdated or cancelled responses
        if (
          !active ||
          controller.signal.aborted
        ) {
          return;
        }

        // Handle a page that no longer exists
        const lastAvailablePage = Math.max(
          1,
          result.pagination.totalPages,
        );

        if (page > lastAvailablePage) {
          setPageSelection({
            key: filterKey,
            page: lastAvailablePage,
          });

          return;
        }

        setResults(result.restaurants);

        setPagination(result.pagination);

        setCompletedRequestKey(requestKey);
      } catch (err) {
        // Ignore intentional request cancellation
        if (
          !active ||
          controller.signal.aborted
        ) {
          return;
        }

        if (
          err instanceof Error &&
          err.name === "AbortError"
        ) {
          return;
        }

        setError(
          err instanceof Error
            ? err.message
            : "Failed to fetch restaurants",
        );

        setCompletedRequestKey(requestKey);
      } finally {
        if (
          active &&
          !controller.signal.aborted
        ) {
          setLoading(false);
        }
      }
    }

    void loadRestaurants();

    return () => {
      active = false;

      controller.abort();
    };
  }, [
    locationLoaded,
    invalidPrice,
    isDebouncing,
    debouncedSearch,
    debouncedMinPrice,
    debouncedMaxPrice,
    filters.cuisine,
    filters.minRating,
    filters.sort,
    city,
    area,
    page,
    filterKey,
    requestKey,
  ]);

  // Handle search and filter changes
  function handleFilterChange(
    newFilters: RestaurantFilterValues,
  ) {
    setFilters(newFilters);

    setPageSelection({
      key: "",
      page: 1,
    });

    setError("");
  }

  // Reset filters without clearing delivery location
  function resetFilters() {
    setFilters({
      ...INITIAL_RESTAURANT_FILTERS,
    });

    setPageSelection({
      key: "",
      page: 1,
    });

    setError("");
  }

  // Preserve existing city selection behavior
  function handleCityChange(newCity: string) {
    const normalizedCity = newCity.trim();

    setPageSelection({
      key: "",
      page: 1,
    });

    if (!normalizedCity) {
      clearLocation();
      return;
    }

    const areas = getUniqueValues(
      restaurants
        .filter(
          (restaurant) =>
            restaurant.city?.trim().toLowerCase() ===
            normalizedCity.toLowerCase(),
        )
        .flatMap(
          (restaurant) =>
            restaurant.deliveryAreas ?? [],
        ),
    );

    // Existing LocationContext requires both fields
    if (areas.length === 0) {
      clearLocation();
      return;
    }

    setLocation({
      city: normalizedCity,
      area: areas[0],
    });
  }

  // Preserve existing delivery area selection
  function handleAreaChange(newArea: string) {
    const normalizedArea = newArea.trim();

    if (!city || !normalizedArea) {
      return;
    }

    setPageSelection({
      key: "",
      page: 1,
    });

    setLocation({
      city,
      area: normalizedArea,
    });
  }

  // Clear selected location
  function handleClearLocation() {
    setPageSelection({
      key: "",
      page: 1,
    });

    clearLocation();
  }

  // Handle page navigation
  function handlePageChange(newPage: number) {
    if (
      !pagination ||
      newPage < 1 ||
      newPage > pagination.totalPages ||
      newPage > 10000
    ) {
      return;
    }

    setPageSelection({
      key: filterKey,
      page: newPage,
    });
  }

  // Retry or manually refresh the API
  function refreshRestaurants() {
    setError("");

    setRetryCount(
      (previous) => previous + 1,
    );
  }

  // Wait for localStorage location initialization
  if (!locationLoaded) {
    return (
      <div className="rounded-2xl border border-orange-100 bg-white p-6 text-sm text-gray-600">
        Loading your delivery location...
      </div>
    );
  }

  // Prevent displaying stale results after filter changes
  const isLoading =
    loading ||
    isDebouncing ||
    completedRequestKey !== requestKey;

  const hasActiveFilters =
    Boolean(filters.search.trim()) ||
    Boolean(filters.cuisine) ||
    filters.minRating > 0 ||
    filters.minPrice !== "" ||
    filters.maxPrice !== "";

  return (
    <div className="space-y-8">

      {/* Existing location filter */}
      <RestaurantLocationFilter
        restaurants={restaurants}
        city={city}
        area={area}
        onCityChange={handleCityChange}
        onAreaChange={handleAreaChange}
      />

      {/* Existing selected location information */}
      {location && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3">

          <div className="flex items-center gap-3">

            <MapPin
              size={22}
              className="text-orange-600"
            />

            <div>
              <p className="text-xs font-semibold text-orange-600">
                Delivering to
              </p>

              <p className="text-sm font-bold text-gray-900">
                {area}, {city}
              </p>
            </div>

          </div>

          <button
            type="button"
            onClick={handleClearLocation}
            className="rounded-lg border border-orange-200 bg-white px-3 py-2 text-xs font-semibold text-orange-600 transition hover:bg-orange-100"
          >
            Clear Location
          </button>

        </div>
      )}

      {/* Advanced search and filters */}
      <AdvancedRestaurantFilters
        filters={filters}
        cuisines={cuisines}
        onChange={handleFilterChange}
        onReset={resetFilters}
      />

      {/* Invalid price state */}
      {invalidPrice ? (
        <div
          role="alert"
          className="rounded-2xl border border-red-100 bg-red-50 p-6 text-center"
        >

          <AlertCircle
            size={30}
            className="mx-auto text-red-500"
          />

          <h3 className="mt-3 font-bold text-red-700">
            Invalid Price Range
          </h3>

          <p className="mt-2 text-sm text-red-600">
            Correct your minimum and maximum
            prices to continue searching.
          </p>

        </div>
      ) : isLoading ? (

        /* Loading state */
        <div
          role="status"
          aria-live="polite"
          className="space-y-5"
        >

          <div className="flex items-center gap-3 text-sm font-medium text-gray-500">

            <RefreshCw
              size={18}
              className="animate-spin text-orange-500"
            />

            Searching restaurants...

          </div>

          <div className="grid gap-7 sm:grid-cols-2 lg:grid-cols-3">

            {Array.from(
              { length: 6 },
              (_, index) => (
                <div
                  key={index}
                  className="overflow-hidden rounded-3xl border border-orange-100 bg-white"
                >

                  <div className="h-56 animate-pulse bg-orange-100" />

                  <div className="space-y-4 p-6">

                    <div className="h-6 w-3/4 animate-pulse rounded bg-orange-100" />

                    <div className="h-4 w-1/2 animate-pulse rounded bg-orange-50" />

                    <div className="h-12 animate-pulse rounded bg-orange-50" />

                    <div className="h-16 animate-pulse rounded-xl bg-orange-100" />

                  </div>

                </div>
              ),
            )}

          </div>

        </div>
      ) : error ? (

        /* API error state */
        <div
          role="alert"
          className="rounded-3xl border border-red-100 bg-white px-6 py-12 text-center shadow-sm"
        >

          <AlertCircle
            size={44}
            className="mx-auto text-red-500"
          />

          <h3 className="mt-4 text-xl font-bold text-gray-900">
            Unable to Load Restaurants
          </h3>

          <p className="mx-auto mt-3 max-w-md text-sm text-gray-500">
            {error}
          </p>

          <button
            type="button"
            onClick={refreshRestaurants}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-orange-500 px-6 py-3 font-semibold text-white transition hover:bg-orange-600"
          >
            <RefreshCw size={17} />

            Try Again
          </button>

        </div>
      ) : results.length === 0 ? (

        /* Empty search results */
        <div className="rounded-3xl border border-orange-100 bg-white px-6 py-16 text-center shadow-sm">

          <SearchX
            size={48}
            className="mx-auto text-orange-400"
          />

          <h3 className="mt-4 text-2xl font-bold text-gray-900">
            {hasActiveFilters
              ? "No Restaurants Found"
              : "No Restaurants Available"}
          </h3>

          <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-gray-500">
            {hasActiveFilters
              ? "Try another search or adjust your filters."
              : location
                ? `No restaurants currently deliver to ${area}, ${city}. Try selecting another location.`
                : "No restaurants are currently available."}
          </p>

          <div className="mt-6 flex flex-wrap justify-center gap-3">

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="rounded-xl bg-orange-500 px-6 py-3 font-semibold text-white transition hover:bg-orange-600"
              >
                Clear All Filters
              </button>
            )}

            {location && (
              <button
                type="button"
                onClick={handleClearLocation}
                className="rounded-xl border border-orange-200 px-6 py-3 font-semibold text-orange-600 transition hover:bg-orange-50"
              >
                Clear Location
              </button>
            )}

            <button
              type="button"
              onClick={refreshRestaurants}
              className="rounded-xl border border-gray-200 px-6 py-3 font-semibold text-gray-600 transition hover:bg-gray-50"
            >
              Refresh
            </button>

          </div>

        </div>
      ) : (

        /* Restaurant search results */
        <section className="space-y-6">

          {/* Results header */}
          <div className="flex flex-wrap items-center justify-between gap-4">

            <div>

              <h2 className="text-2xl font-bold text-gray-900">
                {filters.search.trim()
                  ? "Search Results"
                  : "Explore Restaurants"}
              </h2>

              <p
                aria-live="polite"
                className="mt-2 text-sm text-gray-500"
              >

                <span className="font-bold text-orange-600">
                  {pagination?.total ?? results.length}
                </span>

                {" "}restaurants found

                {filters.search.trim() && (
                  <>
                    {" "}for{" "}

                    <span className="font-semibold text-gray-800">
                      &quot;{filters.search.trim()}&quot;
                    </span>
                  </>
                )}

              </p>

            </div>

            <button
              type="button"
              onClick={refreshRestaurants}
              className="flex items-center gap-2 rounded-xl border border-orange-200 bg-white px-4 py-2.5 text-sm font-semibold text-orange-600 transition hover:bg-orange-50"
            >
              <RefreshCw size={16} />

              Refresh
            </button>

          </div>

          {/* Restaurant cards */}
          <div className="grid gap-7 sm:grid-cols-2 lg:grid-cols-3">

            {results.map((restaurant) => (
              <RestaurantCard
                key={restaurant._id}
                restaurant={restaurant}
              />
            ))}

          </div>

          {/* Pagination */}
          {pagination && (
            <RestaurantPagination
              pagination={pagination}
              loading={isLoading}
              onPageChange={handlePageChange}
            />
          )}

        </section>
      )}

    </div>
  );
}
