"use client";

import { useState } from "react";

import ImageUploader from "../../components/common/ImageUploader";

import type {
  ImageValue,
} from "../../types/imageUpload";

export default function TestUploadPage() {
  const [restaurantImage, setRestaurantImage] =
    useState<ImageValue>({
      url: "",
    });

  const [menuImage, setMenuImage] =
    useState<ImageValue>({
      url: "",
    });

  const [restaurantBusy, setRestaurantBusy] =
    useState(false);

  const [menuBusy, setMenuBusy] =
    useState(false);

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-12">

      <div className="mx-auto max-w-6xl">

        {/* Page heading */}
        <div className="mb-10 text-center">

          <h1 className="text-3xl font-bold text-gray-900">
            Image Upload Testing
          </h1>

          <p className="mt-3 text-gray-500">
            Test FoodNest Cloudinary image uploads.
          </p>

        </div>

        <div className="grid gap-8 lg:grid-cols-2">

          {/* Restaurant image uploader */}
          <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">

            <h2 className="mb-6 text-xl font-bold text-gray-900">
              Restaurant Image
            </h2>

            <ImageUploader
              category="restaurant"
              label="Restaurant Cover Image"
              value={restaurantImage}
              onChange={setRestaurantImage}
              onBusyChange={setRestaurantBusy}
            />

            <div className="mt-6">

              <h3 className="mb-3 font-semibold text-gray-800">
                Image Metadata
              </h3>

              <pre className="overflow-auto whitespace-pre-wrap break-all rounded-xl bg-gray-900 p-4 text-xs text-green-400">
                {JSON.stringify(
                  restaurantImage,
                  null,
                  2,
                )}
              </pre>

              <button
                type="button"
                disabled={
                  restaurantBusy ||
                  !restaurantImage.url
                }
                onClick={() =>
                  console.log(
                    "Restaurant image:",
                    restaurantImage,
                  )
                }
                className="mt-4 w-full rounded-lg bg-gray-900 px-4 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                Test Form Submission
              </button>

            </div>

          </section>

          {/* Menu item image uploader */}
          <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">

            <h2 className="mb-6 text-xl font-bold text-gray-900">
              Menu Item Image
            </h2>

            <ImageUploader
              category="menu-item"
              label="Food Image"
              value={menuImage}
              onChange={setMenuImage}
              onBusyChange={setMenuBusy}
            />

            <div className="mt-6">

              <h3 className="mb-3 font-semibold text-gray-800">
                Image Metadata
              </h3>

              <pre className="overflow-auto whitespace-pre-wrap break-all rounded-xl bg-gray-900 p-4 text-xs text-green-400">
                {JSON.stringify(
                  menuImage,
                  null,
                  2,
                )}
              </pre>

              <button
                type="button"
                disabled={
                  menuBusy ||
                  !menuImage.url
                }
                onClick={() =>
                  console.log(
                    "Menu image:",
                    menuImage,
                  )
                }
                className="mt-4 w-full rounded-lg bg-gray-900 px-4 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                Test Form Submission
              </button>

            </div>

          </section>

        </div>

      </div>

    </main>
  );
}
