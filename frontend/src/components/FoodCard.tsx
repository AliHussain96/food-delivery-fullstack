
"use client";

import {
  ShoppingCart,
  Plus,
  Minus,
} from "lucide-react";

import { useCart } from "@/context/CartContext";

import type { MenuItem } from "@/types/menu";

import OptimizedImage from "@/components/OptimizedImage";

interface FoodCardProps {
  item: MenuItem;
}

export default function FoodCard({
  item,
}: FoodCardProps) {
  const {
    cart,
    addToCart,
    increaseQuantity,
    decreaseQuantity,
    loaded,
  } = useCart();

  // Find the existing cart item
  const existingItem = cart.find(
    (food) => food._id === item._id,
  );

  // Get current quantity
  const quantity = existingItem?.quantity ?? 0;

  return (
    <div className="group flex h-full flex-col overflow-hidden rounded-2xl border border-orange-100 bg-white shadow-sm transition-all duration-300 ease-out hover:-translate-y-2 hover:border-orange-300 hover:shadow-xl hover:shadow-orange-500/15">

      {/* Food image */}
      <div className="relative h-48 w-full overflow-hidden bg-gray-100">

        <OptimizedImage
          src={item.image}
          alt={item.name}
          sizes="(max-width: 767px) 100vw, (max-width: 1023px) 50vw, 33vw"
          className="object-cover transition-transform duration-500 ease-out group-hover:scale-110"
        />

        {/* Image hover overlay */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/20 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />

        {/* Availability badge */}
        {!item.isAvailable && (
          <span className="absolute left-3 top-3 rounded-full bg-red-500 px-3 py-1 text-xs font-semibold text-white shadow-sm">
            Unavailable
          </span>
        )}

        {/* Cart quantity badge */}
        {quantity > 0 && (
          <div className="absolute right-3 top-3 flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1.5 text-xs font-semibold text-orange-600 shadow-md backdrop-blur-sm">

            <ShoppingCart size={14} />

            {quantity} in cart
          </div>
        )}
      </div>

      {/* Food information */}
      <div className="flex flex-1 flex-col p-5">

        {/* Food name */}
        <h3 className="text-xl font-bold text-gray-900 transition-colors duration-300 group-hover:text-orange-600">
          {item.name}
        </h3>

        {/* Food description */}
        <p className="mt-2 text-sm leading-relaxed text-gray-600">
          {item.description}
        </p>

        {/* Price and cart controls */}
        <div className="mt-auto pt-4">

          {/* Food price */}
          <p className="text-xl font-bold text-orange-600">
            ₹{item.price}
          </p>

          {/* Cart controls */}
          <div className="mt-4">

            {quantity > 0 ? (

              /* Quantity selector */
              <div className="flex h-11 w-full items-center justify-between overflow-hidden rounded-xl border border-orange-300 bg-orange-50">

                {/* Decrease quantity */}
                <button
                  type="button"
                  onClick={() =>
                    decreaseQuantity(item._id)
                  }
                  disabled={!loaded}
                  aria-label={`Decrease quantity of ${item.name}`}
                  className="flex h-full w-12 items-center justify-center bg-orange-500 text-white transition-all duration-200 hover:bg-orange-600 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Minus size={19} />
                </button>

                {/* Current quantity */}
                <div
                  className="flex flex-1 flex-col items-center justify-center"
                  aria-live="polite"
                >
                  <span className="text-base font-bold leading-tight text-orange-600">
                    {quantity}
                  </span>

                  <span className="text-[10px] font-medium text-orange-500">
                    In cart
                  </span>
                </div>

                {/* Increase quantity */}
                <button
                  type="button"
                  onClick={() =>
                    increaseQuantity(item._id)
                  }
                  disabled={
                    !loaded || !item.isAvailable
                  }
                  aria-label={`Increase quantity of ${item.name}`}
                  className="flex h-full w-12 items-center justify-center bg-orange-500 text-white transition-all duration-200 hover:bg-orange-600 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Plus size={19} />
                </button>
              </div>

            ) : (

              /* Initial Add to Cart button */
              <button
                type="button"
                onClick={() => addToCart(item)}
                disabled={
                  !loaded || !item.isAvailable
                }
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-orange-500 px-4 text-sm font-semibold text-white transition-all duration-300 enabled:hover:-translate-y-0.5 enabled:hover:bg-orange-600 enabled:hover:shadow-lg enabled:hover:shadow-orange-500/30 enabled:active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-gray-400"
              >
                {item.isAvailable && (
                  <Plus size={17} />
                )}

                {!item.isAvailable
                  ? "Unavailable"
                  : "Add to Cart"}
              </button>

            )}
          </div>
        </div>
      </div>
    </div>
  );
}
