
"use client";

import { useMemo, useState } from "react";

import {
  Utensils,
  Store,
  LayoutGrid,
  SearchX,
} from "lucide-react";

import FoodCard from "@/components/FoodCard";
import RestaurantCard from "@/components/RestaurantCard";

import type { MenuItem } from "@/types/menu";
import type { Restaurant } from "@/types/restaurant";

interface HomeSearchResultsProps {
  foods: MenuItem[];
  restaurants: Restaurant[];
  search: string;
}

type SearchTab = "all" | "dishes" | "restaurants";

export default function HomeSearchResults({
  foods,
  restaurants,
  search,
}: HomeSearchResultsProps) {
  const [activeTab, setActiveTab] =
    useState<SearchTab>("all");

  const query = search.trim().toLowerCase();

  // Search matching helper
  function matchesSearch(values: string[]) {
    const text = values.join(" ").toLowerCase();

    return query
      .split(/\s+/)
      .every((word) => text.includes(word));
  }

  // Restaurant lookup by ID
  const restaurantMap = useMemo(() => {
    return new Map(
      restaurants.map((restaurant) => [
        restaurant._id,
        restaurant,
      ]),
    );
  }, [restaurants]);

  // Search dishes
  const matchingDishes = foods.filter((food) => {
    if (!food.isAvailable) return false;

    const restaurant = restaurantMap.get(
      food.restaurantId,
    );

    if (!restaurant) return false;

    return matchesSearch([
      food.name,
      food.description,
      food.category,
      restaurant.name,
      restaurant.cuisine,
    ]);
  });

  // Restaurants containing matching dishes
  const matchingRestaurantIds = new Set(
    matchingDishes.map(
      (food) => food.restaurantId,
    ),
  );

  // Search restaurants
  const matchingRestaurants = restaurants.filter(
    (restaurant) =>
      matchesSearch([
        restaurant.name,
        restaurant.cuisine,
        restaurant.description,
        restaurant.city ?? "",
        restaurant.area ?? "",
      ]) ||
      matchingRestaurantIds.has(restaurant._id),
  );

  const totalResults =
    matchingDishes.length +
    matchingRestaurants.length;

  const tabs = [
    {
      id: "all" as const,
      name: "All",
      icon: LayoutGrid,
      count: totalResults,
    },
    {
      id: "dishes" as const,
      name: "Dishes",
      icon: Utensils,
      count: matchingDishes.length,
    },
    {
      id: "restaurants" as const,
      name: "Restaurants",
      icon: Store,
      count: matchingRestaurants.length,
    },
  ];

  const showDishes =
    activeTab === "all" ||
    activeTab === "dishes";

  const showRestaurants =
    activeTab === "all" ||
    activeTab === "restaurants";

  return (
    <div className="animate-fade-in space-y-10">

      {/* Search heading */}
      <div>
        <span className="text-sm font-semibold uppercase tracking-widest text-orange-500">
          Discover FoodNest
        </span>

        <h2 className="mt-2 text-3xl font-extrabold text-gray-900 md:text-4xl">
          Search Results
        </h2>

        <p
          aria-live="polite"
          className="mt-3 text-sm text-gray-500"
        >
          Found{" "}
          <span className="font-bold text-orange-600">
            {totalResults}
          </span>{" "}
          results for{" "}
          <span className="font-semibold text-gray-900">
            &quot;{search}&quot;
          </span>
        </p>
      </div>

      {/* Search category tabs */}
      <div className="flex flex-wrap gap-3 rounded-2xl border border-orange-100 bg-white p-3 shadow-sm">

        {tabs.map((tab) => {
          const Icon = tab.icon;

          const active = activeTab === tab.id;

          return (
            <button
              key={tab.id}
              type="button"
              aria-pressed={active}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition-all duration-300 ${
                active
                  ? "bg-orange-500 text-white shadow-md shadow-orange-500/20"
                  : "bg-orange-50 text-gray-600 hover:bg-orange-100 hover:text-orange-600"
              }`}
            >
              <Icon size={17} />

              {tab.name}

              <span
                className={`rounded-full px-2 py-0.5 text-xs ${
                  active
                    ? "bg-white/20 text-white"
                    : "bg-white text-orange-600"
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}

      </div>

      {/* Matching dishes */}
      {showDishes && (
        <section className="space-y-6">

          <div className="flex items-center gap-3">

            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-orange-100 text-orange-600">
              <Utensils size={22} />
            </span>

            <div>
              <h3 className="text-2xl font-bold text-gray-900">
                Matching Dishes
              </h3>

              <p className="text-sm text-gray-500">
                {matchingDishes.length} dishes found
              </p>
            </div>

          </div>

          {matchingDishes.length > 0 ? (
            <div className="grid gap-7 sm:grid-cols-2 lg:grid-cols-3">

              {matchingDishes.map((food) => (
                <FoodCard
                  key={food._id}
                  item={food}
                />
              ))}

            </div>
          ) : (
            <div className="rounded-2xl border border-orange-100 bg-white p-10 text-center">

              <SearchX
                size={40}
                className="mx-auto text-orange-400"
              />

              <h4 className="mt-4 font-bold text-gray-900">
                No Matching Dishes
              </h4>

              <p className="mt-2 text-sm text-gray-500">
                Try searching for another dish.
              </p>

            </div>
          )}

        </section>
      )}

      {/* Matching restaurants */}
      {showRestaurants && (
        <section className="space-y-6">

          <div className="flex items-center gap-3">

            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-orange-100 text-orange-600">
              <Store size={22} />
            </span>

            <div>
              <h3 className="text-2xl font-bold text-gray-900">
                Matching Restaurants
              </h3>

              <p className="text-sm text-gray-500">
                {matchingRestaurants.length} restaurants found
              </p>
            </div>

          </div>

          {matchingRestaurants.length > 0 ? (
            <div className="grid gap-7 sm:grid-cols-2 lg:grid-cols-3">

              {matchingRestaurants.map((restaurant) => (
                <RestaurantCard
                  key={restaurant._id}
                  restaurant={restaurant}
                />
              ))}

            </div>
          ) : (
            <div className="rounded-2xl border border-orange-100 bg-white p-10 text-center">

              <SearchX
                size={40}
                className="mx-auto text-orange-400"
              />

              <h4 className="mt-4 font-bold text-gray-900">
                No Matching Restaurants
              </h4>

              <p className="mt-2 text-sm text-gray-500">
                Try another restaurant or cuisine.
              </p>

            </div>
          )}

        </section>
      )}

    </div>
  );
}

