"use client";

import {
  SlidersHorizontal,
  RotateCcw,
} from "lucide-react";

import type {
  RestaurantSort,
} from "@/types/restaurantSearch";

// ======================================
// FILTER INTERFACE
// ======================================

export interface RestaurantFilterValues {
  search: string;
  cuisine: string;
  minRating: number;
  minPrice: string;
  maxPrice: string;
  sort: RestaurantSort;
}

// ======================================
// INITIAL FILTER VALUES
// ======================================

export const INITIAL_RESTAURANT_FILTERS:
  RestaurantFilterValues = {
    search: "",
    cuisine: "",
    minRating: 0,
    minPrice: "",
    maxPrice: "",
    sort: "rating_desc",
  };

// ======================================
// COMPONENT PROPS
// ======================================

interface Props {
  filters: RestaurantFilterValues;

  cuisines: string[];

  onChange: (
    filters: RestaurantFilterValues
  ) => void;

  onReset: () => void;
}

// ======================================
// SORT OPTIONS
// ======================================

const sortOptions: {
  value: RestaurantSort;
  label: string;
}[] = [
  {
    value: "rating_desc",
    label: "Highest Rated",
  },
  {
    value: "delivery_asc",
    label: "Fastest Delivery",
  },
  {
    value: "rating_asc",
    label: "Lowest Rated",
  },
  {
    value: "price_asc",
    label: "Price: Low to High",
  },
  {
    value: "price_desc",
    label: "Price: High to Low",
  },
  {
    value: "name_asc",
    label: "Name: A to Z",
  },
  {
    value: "name_desc",
    label: "Name: Z to A",
  },
  {
    value: "newest",
    label: "Newest Restaurants",
  },
];

// ======================================
// COMMON INPUT STYLING
// ======================================

const inputClass =
  "w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-900 outline-none transition focus:border-orange-400 focus:ring-2 focus:ring-orange-100";

// ======================================
// MAIN FILTER COMPONENT
// ======================================

export default function AdvancedRestaurantFilters({
  filters,
  cuisines,
  onChange,
  onReset,
}: Props) {

  // ======================================
  // UPDATE INDIVIDUAL FILTER
  // ======================================

  function updateFilter<
    K extends Exclude<
      keyof RestaurantFilterValues,
      "search"
    >
  >(
    key: K,
    value: RestaurantFilterValues[K],
  ) {
    onChange({
      ...filters,
      [key]: value,
    });
  }

  // ======================================
  // COUNT ACTIVE FILTERS
  // ======================================

  // Navbar search is not counted as a filter.

  const activeFilters = [
    Boolean(filters.cuisine),
    filters.minRating > 0,
    filters.minPrice !== "",
    filters.maxPrice !== "",
    filters.sort !== "rating_desc",
  ].filter(Boolean).length;

  // ======================================
  // VALIDATE PRICE RANGE
  // ======================================

  const invalidPrice =
    (
      filters.minPrice !== "" &&
      (
        !Number.isFinite(
          Number(filters.minPrice),
        ) ||
        Number(filters.minPrice) < 0
      )
    ) ||
    (
      filters.maxPrice !== "" &&
      (
        !Number.isFinite(
          Number(filters.maxPrice),
        ) ||
        Number(filters.maxPrice) < 0
      )
    ) ||
    (
      filters.minPrice !== "" &&
      filters.maxPrice !== "" &&
      Number(filters.minPrice) >
        Number(filters.maxPrice)
    );

  // ======================================
  // FILTER UI
  // ======================================

  return (
    <section className="rounded-3xl border border-orange-100 bg-white p-5 shadow-sm sm:p-6">

      {/* =================================
          FILTER HEADER
      ================================= */}

      <div className="flex flex-wrap items-center justify-between gap-4">

        <div className="flex items-center gap-3">

          <div className="rounded-xl bg-orange-100 p-3 text-orange-600">

            <SlidersHorizontal size={22} />

          </div>

          <div>

            <h2 className="text-xl font-bold text-gray-900">
              Restaurant Filters
            </h2>

            <p className="mt-1 text-xs text-gray-500">
              Refine restaurants by cuisine, rating and price
            </p>

          </div>

        </div>

        {/* Reset filters */}
        <button
          type="button"
          onClick={onReset}
          disabled={activeFilters === 0}
          className="flex items-center gap-2 rounded-xl border border-orange-200 px-4 py-2.5 text-sm font-semibold text-orange-600 transition hover:bg-orange-50 disabled:cursor-not-allowed disabled:opacity-50"
        >

          <RotateCcw size={16} />

          Reset Filters

        </button>

      </div>

      {/* =================================
          ADVANCED FILTERS
      ================================= */}

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">

        {/* =================================
            CUISINE FILTER
        ================================= */}

        <div>

          <label
            htmlFor="restaurant-cuisine"
            className="mb-2 block text-sm font-semibold text-gray-700"
          >
            Cuisine
          </label>

          <select
            id="restaurant-cuisine"
            value={filters.cuisine}
            onChange={(event) =>
              updateFilter(
                "cuisine",
                event.target.value,
              )
            }
            className={inputClass}
          >

            <option value="">
              All Cuisines
            </option>

            {cuisines.map((cuisine) => (
              <option
                key={cuisine}
                value={cuisine}
              >
                {cuisine}
              </option>
            ))}

          </select>

        </div>

        {/* =================================
            RATING FILTER
        ================================= */}

        <div>

          <label
            htmlFor="restaurant-rating"
            className="mb-2 block text-sm font-semibold text-gray-700"
          >
            Minimum Rating
          </label>

          <select
            id="restaurant-rating"
            value={filters.minRating}
            onChange={(event) =>
              updateFilter(
                "minRating",
                Number(event.target.value),
              )
            }
            className={inputClass}
          >

            <option value={0}>
              All Ratings
            </option>

            <option value={3}>
              3.0+ Stars
            </option>

            <option value={3.5}>
              3.5+ Stars
            </option>

            <option value={4}>
              4.0+ Stars
            </option>

            <option value={4.5}>
              4.5+ Stars
            </option>

          </select>

        </div>

        {/* =================================
            SORTING FILTER
        ================================= */}

        <div>

          <label
            htmlFor="restaurant-sort"
            className="mb-2 block text-sm font-semibold text-gray-700"
          >
            Sort By
          </label>

          <select
            id="restaurant-sort"
            value={filters.sort}
            onChange={(event) =>
              updateFilter(
                "sort",
                event.target.value as RestaurantSort,
              )
            }
            className={inputClass}
          >

            {sortOptions.map((option) => (
              <option
                key={option.value}
                value={option.value}
              >
                {option.label}
              </option>
            ))}

          </select>

        </div>

        {/* =================================
            MINIMUM PRICE FILTER
        ================================= */}

        <div>

          <label
            htmlFor="restaurant-min-price"
            className="mb-2 block text-sm font-semibold text-gray-700"
          >
            Minimum Item Price (₹)
          </label>

          <input
            id="restaurant-min-price"
            type="number"
            min={0}
            step="0.01"
            placeholder="No minimum"
            value={filters.minPrice}
            onChange={(event) =>
              updateFilter(
                "minPrice",
                event.target.value,
              )
            }
            className={inputClass}
          />

        </div>

        {/* =================================
            MAXIMUM PRICE FILTER
        ================================= */}

        <div>

          <label
            htmlFor="restaurant-max-price"
            className="mb-2 block text-sm font-semibold text-gray-700"
          >
            Maximum Item Price (₹)
          </label>

          <input
            id="restaurant-max-price"
            type="number"
            min={0}
            step="0.01"
            placeholder="No maximum"
            value={filters.maxPrice}
            onChange={(event) =>
              updateFilter(
                "maxPrice",
                event.target.value,
              )
            }
            className={inputClass}
          />

        </div>

        {/* =================================
            ACTIVE FILTER COUNT
        ================================= */}

        <div className="flex items-end">

          <div className="w-full rounded-xl border border-orange-100 bg-orange-50 px-4 py-3">

            <p className="text-xs font-medium text-gray-500">
              Active Filters
            </p>

            <p className="mt-1 text-lg font-bold text-orange-600">
              {activeFilters}
            </p>

          </div>

        </div>

      </div>

      {/* =================================
          PRICE VALIDATION MESSAGE
      ================================= */}

      {invalidPrice && (
        <p
          role="alert"
          className="mt-4 rounded-xl bg-red-50 p-3 text-sm font-medium text-red-600"
        >
          Enter a valid price range. Prices must
          be non-negative, and the minimum price
          cannot exceed the maximum price.
        </p>
      )}

      {/* Price information */}
      <p className="mt-4 text-xs leading-relaxed text-gray-500">
        Price filters match available menu items,
        not the total order amount or delivery charges.
      </p>

    </section>
  );
}