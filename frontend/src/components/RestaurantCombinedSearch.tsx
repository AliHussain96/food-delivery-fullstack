
"use client";

import { useEffect, useState } from "react";

import HomeSearchResults from "./HomeSearchResults";

import { getAllMenuItems } from "@/services/menuService";

import { useLocation } from "@/context/LocationContext";

import type { MenuItem } from "@/types/menu";
import type { Restaurant } from "@/types/restaurant";

interface Props {
  restaurants: Restaurant[];
  search: string;
}

export default function RestaurantCombinedSearch({
  restaurants,
  search,
}: Props) {
  const { location, locationLoaded } =
    useLocation();

  const [foods, setFoods] =
    useState<MenuItem[]>([]);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState("");

  useEffect(() => {
    const controller = new AbortController();

    let active = true;

    async function loadMenu() {
      try {
        const items = await getAllMenuItems(
          controller.signal,
        );

        if (active) {
          setFoods(items);
        }
      } catch {
        if (
          active &&
          !controller.signal.aborted
        ) {
          setError(
            "Unable to load matching dishes.",
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadMenu();

    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  // Preserve selected delivery location
  const availableRestaurants =
    restaurants.filter((restaurant) => {
      if (!location) return true;

      const matchesCity =
        restaurant.city?.trim().toLowerCase() ===
        location.city.trim().toLowerCase();

      const matchesArea =
        restaurant.deliveryAreas?.some(
          (area) =>
            area.trim().toLowerCase() ===
            location.area.trim().toLowerCase(),
        );

      return matchesCity && matchesArea;
    });

  if (loading || !locationLoaded) {
    return (
      <p className="animate-pulse rounded-xl bg-orange-50 p-5 text-orange-600">
        Searching delicious dishes...
      </p>
    );
  }

  return (
    <div className="space-y-4">

      {error && (
        <p
          role="alert"
          className="rounded-xl bg-red-50 p-4 text-red-600"
        >
          {error}
        </p>
      )}

      <HomeSearchResults
        foods={foods}
        restaurants={availableRestaurants}
        search={search}
      />

    </div>
  );
}
