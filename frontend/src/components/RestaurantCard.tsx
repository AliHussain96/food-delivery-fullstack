import Link from "next/link";

import type { Restaurant } from "@/types/restaurant";

import FavoriteButton from "@/components/FavoriteButton";

interface RestaurantCardProps {
  restaurant: Restaurant;
  onFavoriteRemoved?: (
    restaurantId: string
  ) => void;
}

// Format menu prices
function formatPrice(price: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  }).format(price);
}

export default function RestaurantCard({
  restaurant,
  onFavoriteRemoved,
}: RestaurantCardProps) {
  // Check calculated menu price
  const hasStartingPrice =
    typeof restaurant.startingPrice === "number" &&
    Number.isFinite(restaurant.startingPrice);

  return (
    <article className="group relative overflow-hidden rounded-3xl border border-orange-100 bg-white shadow-sm transition-all duration-300 hover:-translate-y-2 hover:shadow-2xl">

      {/* Restaurant image */}
      <div className="relative h-56 overflow-hidden bg-orange-50">

        <Link
          href={`/restaurants/${restaurant._id}`}
          className="block h-full w-full"
          aria-label={`View ${restaurant.name}`}
        >
          <img
            src={restaurant.image}
            alt={restaurant.name}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
          />
        </Link>

        {/* Rating */}
        <div className="absolute left-4 top-4 rounded-full bg-white/95 px-3 py-1.5 text-sm shadow">

          <div className="flex items-center gap-2">

            <span className="font-bold text-green-700">
              ⭐ {restaurant.rating ?? 0}
            </span>

            <span className="text-xs font-medium text-gray-600">
              ({restaurant.totalReviews ?? 0} reviews)
            </span>

          </div>

        </div>

        {/* Favorite button */}
        <div className="absolute right-4 top-4 z-10">

          <FavoriteButton
            restaurantId={restaurant._id}
            onRemoved={onFavoriteRemoved}
          />

        </div>

        {/* Explore menu */}
        <div className="pointer-events-none absolute bottom-4 right-4 rounded-full bg-white/95 px-3 py-1.5 text-xs font-semibold text-orange-600 shadow">
          Explore Menu
        </div>

      </div>

      {/* Restaurant details */}
      <div className="p-6">

        <Link
          href={`/restaurants/${restaurant._id}`}
        >
          <h2 className="text-2xl font-bold text-gray-900 transition-colors group-hover:text-orange-600">
            {restaurant.name}
          </h2>
        </Link>

        {/* Cuisine */}
        <p className="mt-1 text-sm font-medium text-orange-600">
          {restaurant.cuisine}
        </p>

        {/* Description */}
        <p className="mt-4 line-clamp-2 min-h-12 text-sm leading-6 text-gray-500">
          {restaurant.description ||
            "Discover delicious food and explore the menu."}
        </p>

        {/* Step 35: Menu statistics */}
        {(hasStartingPrice ||
          restaurant.availableMenuItems !== undefined) && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-orange-50 px-4 py-3">

            {/* Starting price */}
            {typeof restaurant.startingPrice === "number" &&
              Number.isFinite(restaurant.startingPrice) && (
                <div>

                  <p className="text-xs font-medium text-gray-500">
                    Starting from
                  </p>

                  <p className="mt-1 text-lg font-bold text-orange-600">
                    {formatPrice(
                      restaurant.startingPrice,
                    )}
                  </p>

                </div>
              )}

            {/* Available menu items */}
            {typeof restaurant.availableMenuItems === "number" &&
              restaurant.availableMenuItems > 0 && (
                <span className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-gray-600 shadow-sm">

                  {restaurant.availableMenuItems}{" "}

                  {restaurant.availableMenuItems === 1
                    ? "item available"
                    : "items available"}

                </span>
              )}

            {/* No available menu items */}
            {restaurant.availableMenuItems === 0 && (
              <p className="text-sm font-medium text-gray-500">
                No menu items currently available
              </p>
            )}

          </div>
        )}

        {/* Delivery time and navigation */}
        <div className="mt-5 flex items-center justify-between border-t border-gray-100 pt-4">

          <span className="flex items-center gap-2 text-sm font-medium text-gray-600">

            <span className="text-orange-500">
              ◷
            </span>

            {restaurant.deliveryTime}

          </span>

          <Link
            href={`/restaurants/${restaurant._id}`}
            aria-label={`Explore ${restaurant.name} menu`}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-orange-500 text-xl text-white transition-all group-hover:translate-x-1 group-hover:bg-orange-600"
          >
            →
          </Link>

        </div>

      </div>

    </article>
  );
}
