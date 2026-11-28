import { Suspense } from "react";

import { connection } from "next/server";

import { unstable_rethrow } from "next/navigation";

import HeroSection from "@/components/HeroSection";

import FoodCard from "@/components/FoodCard";

import {
  getAllMenuItems,
} from "@/services/menuService";

import type {
  MenuItem,
} from "@/types/menu";

// ======================================
// DYNAMIC POPULAR DISHES COMPONENT
// ======================================

async function PopularDishes() {
  // Wait for an incoming request.
  //
  // Everything below this point is
  // executed dynamically at request time.

  await connection();

  let foods: MenuItem[] = [];

  let errorMessage = "";

  try {
    // Fetch fresh menu items from backend.

    const menuItems =
      await getAllMenuItems();

    // Display available menu items only.

    foods = menuItems.filter(
      (item) => item.isAvailable,
    );
  } catch (error) {
    // Allow Next.js internal rendering
    // errors to propagate correctly.

    unstable_rethrow(error);

    // Handle genuine API failures.

    console.error(
      "Failed to load homepage menu:",
      error,
    );

    errorMessage =
      "Unable to load food items. Please try again.";
  }

  // ====================================
  // ERROR STATE
  // ====================================

  if (errorMessage) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-red-600">
        {errorMessage}
      </p>
    );
  }

  // ====================================
  // EMPTY STATE
  // ====================================

  if (foods.length === 0) {
    return (
      <p className="rounded-lg bg-white p-6 text-gray-600">
        No food items available right now.
      </p>
    );
  }

  // ====================================
  // DISPLAY FOOD ITEMS
  // ====================================

  return (
    <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-3">
      {foods.map((food) => (
        <FoodCard
          key={food._id}
          item={food}
        />
      ))}
    </div>
  );
}

// ======================================
// MAIN HOMEPAGE
// ======================================

export default function Home() {
  return (
    <main className="min-h-screen bg-gray-50">
      <HeroSection />

      <section className="mx-auto max-w-7xl px-6 py-16">
        <h2 className="mb-8 text-3xl font-bold text-gray-900">
          Popular Dishes
        </h2>

        <Suspense
          fallback={
            <div className="py-12 text-center">
              <p className="text-lg text-gray-600">
                Loading delicious food...
              </p>
            </div>
          }
        >
          <PopularDishes />
        </Suspense>
      </section>
    </main>
  );
}
