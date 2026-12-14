
import { Suspense } from "react";

import { connection } from "next/server";

import { unstable_rethrow } from "next/navigation";

import HeroSection from "@/components/HeroSection";
import FoodCard from "@/components/FoodCard";
import HomeSearchResults from "@/components/HomeSearchResults";

import { getAllMenuItems } from "@/services/menuService";
import { getRestaurants } from "@/services/restaurantService";

interface HomePageProps {
  searchParams: Promise<{
    search?: string | string[];
  }>;
}

async function HomepageContent({
  searchParams,
}: HomePageProps) {
  await connection();

  const params = await searchParams;

  const search =
    typeof params.search === "string"
      ? params.search.trim()
      : "";

  try {
    // Fetch available menu items
    const menuItems = await getAllMenuItems();

    const foods = menuItems.filter(
      (item) => item.isAvailable,
    );

    // Display combined search results
    if (search) {
      const restaurants = await getRestaurants();

      return (
        <section className="mx-auto max-w-7xl px-6 py-12">

          <HomeSearchResults
            key={search}
            foods={foods}
            restaurants={restaurants}
            search={search}
          />

        </section>
      );
    }

    // Normal homepage
    return (
      <>
        <HeroSection />

        <section className="mx-auto max-w-7xl px-6 py-16">

          <div className="mb-8">

            <span className="text-sm font-semibold uppercase tracking-widest text-orange-500">
              Discover Your Favorites
            </span>

            <h2 className="mt-2 text-3xl font-extrabold text-gray-900 md:text-4xl">
              Popular{" "}
              <span className="text-orange-500">
                Dishes
              </span>
            </h2>

            <p className="mt-3 text-sm text-gray-500">
              Explore delicious food from our restaurants.
            </p>

          </div>

          {foods.length === 0 ? (
            <p className="rounded-xl border border-orange-100 bg-white p-6 text-gray-600">
              No food items available right now.
            </p>
          ) : (
            <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">

              {foods.map((food) => (
                <FoodCard
                  key={food._id}
                  item={food}
                />
              ))}

            </div>
          )}

        </section>
      </>
    );
  } catch (error) {
    unstable_rethrow(error);

    console.error(
      "Failed to load homepage:",
      error,
    );

    return (
      <>
        {!search && <HeroSection />}

        <section className="mx-auto max-w-7xl px-6 py-12">

          <p
            role="alert"
            className="rounded-xl border border-red-100 bg-red-50 p-5 text-red-600"
          >
            Unable to load food items or search results.
            Please try again.
          </p>

        </section>
      </>
    );
  }
}

export default function Home({
  searchParams,
}: HomePageProps) {
  return (
    <main className="min-h-screen bg-[#fffaf7]">

      <Suspense
        fallback={
          <div className="mx-auto max-w-7xl px-6 py-16">

            <p className="mb-6 animate-pulse text-center text-lg font-medium text-orange-600">
              Loading delicious food...
            </p>

            <div className="grid gap-7 sm:grid-cols-2 lg:grid-cols-3">

              {Array.from(
                { length: 6 },
                (_, index) => (
                  <div
                    key={index}
                    className="overflow-hidden rounded-2xl border border-orange-100 bg-white"
                  >
                    <div className="h-48 animate-pulse bg-orange-100" />

                    <div className="space-y-4 p-5">
                      <div className="h-6 w-3/4 animate-pulse rounded bg-orange-100" />

                      <div className="h-4 w-full animate-pulse rounded bg-orange-50" />

                      <div className="h-11 animate-pulse rounded-xl bg-orange-100" />
                    </div>
                  </div>
                ),
              )}

            </div>
          </div>
        }
      >
        <HomepageContent
          searchParams={searchParams}
        />
      </Suspense>

    </main>
  );
}
