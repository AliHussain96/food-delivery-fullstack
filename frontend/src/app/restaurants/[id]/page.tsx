import { Suspense } from "react";
import { notFound } from "next/navigation";

import {
  getRestaurantById,
} from "@/services/restaurantService";

import {
  getRestaurantMenu,
} from "@/services/menuService";

import MenuItemCard from "@/components/MenuItemCard";
import RestaurantReviews from "@/components/RestaurantReviews";
import RecommendedRestaurants from "@/components/RecommendedRestaurants";
import FavoriteButton from "@/components/FavoriteButton";
import OptimizedImage from "@/components/OptimizedImage";

interface PageProps {
  params: Promise<{ id: string }>;
}

// ======================================
// MENU LOADING SKELETON
// ======================================

function MenuSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
      {[1, 2, 3, 4].map((item) => (
        <div
          key={item}
          className="flex animate-pulse gap-4 rounded-xl bg-white p-4 shadow-sm"
        >
          <div className="h-28 w-28 shrink-0 rounded-lg bg-gray-200" />

          <div className="flex-1 space-y-3">
            <div className="h-5 w-3/4 rounded bg-gray-200" />

            <div className="h-4 w-full rounded bg-gray-200" />

            <div className="h-5 w-1/3 rounded bg-gray-200" />

            <div className="h-9 w-28 rounded bg-gray-200" />
          </div>
        </div>
      ))}
    </div>
  );
}

// ======================================
// INDEPENDENT MENU COMPONENT
// ======================================

async function RestaurantMenu({
  restaurantId,
}: {
  restaurantId: string;
}) {
  const menuItems =
    await getRestaurantMenu(restaurantId);

  if (menuItems.length === 0) {
    return (
      <div className="rounded-lg bg-white p-8 text-center shadow">
        <p className="text-gray-500">
          No menu items available for this restaurant yet.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
      {menuItems.map((item) => (
        <MenuItemCard
          key={item._id}
          item={item}
        />
      ))}
    </div>
  );
}

// ======================================
// RESTAURANT DETAILS
// ======================================

async function RestaurantDetails({
  params,
}: PageProps) {
  const { id } = await params;

  const restaurant =
    await getRestaurantById(id);

  if (!restaurant) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-6xl">

      {/* Restaurant information */}
      <div className="overflow-hidden rounded-xl bg-white shadow-lg">

        {/* Optimized restaurant image */}
        <div className="relative h-80 w-full overflow-hidden bg-gray-100">
          <OptimizedImage
            src={restaurant.image}
            alt={restaurant.name}
            sizes="(max-width: 1200px) 100vw, 1152px"
            preload
            className="object-cover"
          />

          {/* Favorite button */}
          <div className="absolute right-5 top-5">
            <FavoriteButton restaurantId={id} />
          </div>
        </div>

        {/* Restaurant information */}
        <div className="p-8">
          <h1 className="text-4xl font-bold text-gray-900">
            {restaurant.name}
          </h1>

          <p className="mt-3 text-lg text-gray-600">
            {restaurant.cuisine}
          </p>

          <p className="mt-5 text-gray-700">
            {restaurant.description}
          </p>

          {/* Rating and delivery time */}
          <div className="mt-6 flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-3">
              <span className="rounded-lg bg-green-100 px-4 py-2 font-semibold text-green-700">
                ⭐ {restaurant.rating ?? 0}
              </span>

              <span className="text-sm text-gray-500">
                ({restaurant.totalReviews ?? 0} reviews)
              </span>
            </div>

            <span className="rounded-lg bg-orange-100 px-4 py-2 font-semibold text-orange-700">
              {restaurant.deliveryTime}
            </span>

            <a
              href="#reviews"
              className="rounded-lg bg-yellow-100 px-4 py-2 font-semibold text-yellow-800 transition hover:bg-yellow-200"
            >
              ⭐ Customer Reviews
            </a>

            <a
              href="#recommendations"
              className="rounded-lg bg-orange-100 px-4 py-2 font-semibold text-orange-700 transition hover:bg-orange-200"
            >
              ✨ Similar Restaurants
            </a>
          </div>
        </div>
      </div>

      {/* Restaurant menu */}
      <section className="mt-12">
        <h2 className="mb-6 text-3xl font-bold text-gray-900">
          Restaurant Menu
        </h2>

        <Suspense fallback={<MenuSkeleton />}>
          <RestaurantMenu restaurantId={id} />
        </Suspense>
      </section>

      {/* Customer reviews */}
      <RestaurantReviews restaurantId={id} />

      {/* Personalized recommendations */}
      <RecommendedRestaurants restaurantId={id} />
    </div>
  );
}

// ======================================
// MAIN PAGE
// ======================================

export default function RestaurantDetailsPage(
  props: PageProps,
) {
  return (
    <main className="min-h-screen bg-gray-50 px-6 py-12">
      <Suspense
        fallback={
          <div className="mx-auto max-w-6xl animate-pulse">
            <div className="h-80 rounded-t-xl bg-gray-200" />

            <div className="space-y-5 rounded-b-xl bg-white p-8">
              <div className="h-10 w-2/3 rounded bg-gray-200" />

              <div className="h-5 w-1/3 rounded bg-gray-200" />

              <div className="h-5 w-full rounded bg-gray-200" />

              <div className="h-10 w-1/2 rounded bg-gray-200" />
            </div>
          </div>
        }
      >
        <RestaurantDetails params={props.params} />
      </Suspense>
    </main>
  );
}
