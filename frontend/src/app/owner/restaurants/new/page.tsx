"use client";

import {
  useEffect,
  useState,
  type FormEvent,
  type ChangeEvent,
} from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { useAuth } from "@/context/AuthContext";

import ImageUploader from "@/components/common/ImageUploader";

import type { ImageValue } from "@/types/imageUpload";

import {
  buildCreateImagePayload,
} from "@/utils/imagePayload";

import {
  createOwnerRestaurant,
  type CreateRestaurantPayload,
} from "@/services/ownerRestaurantService";

// ======================================
// INITIAL FORM
// ======================================

const initialForm = {
  name: "",
  cuisine: "",
  description: "",
  deliveryTime: "",
  city: "",
  area: "",
  deliveryAreas: "",
};

const inputClass =
  "w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-gray-900 outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100 disabled:opacity-50";

const labelClass =
  "mb-2 block text-sm font-semibold text-gray-700";

export default function AddRestaurantPage() {
  const router = useRouter();

  const { user, authLoading } = useAuth();

  const isOwner =
    user?.role === "restaurant_owner";

  // ======================================
  // FORM STATE
  // ======================================

  const [form, setForm] =
    useState(initialForm);

  // ======================================
  // IMAGE STATE
  // ======================================

  const [imageValue, setImageValue] =
    useState<ImageValue>({
      url: "",
    });

  const [imageBusy, setImageBusy] =
    useState(false);

  // ======================================
  // PAGE STATUS
  // ======================================

  const [loading, setLoading] =
    useState(false);

  const [error, setError] =
    useState("");

  // ======================================
  // PROTECT OWNER ROUTE
  // ======================================

  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      router.replace("/login");
    } else if (!isOwner) {
      router.replace("/");
    }
  }, [
    authLoading,
    user,
    isOwner,
    router,
  ]);

  // ======================================
  // HANDLE FORM INPUTS
  // ======================================

  function handleChange(
    event: ChangeEvent<
      HTMLInputElement | HTMLTextAreaElement
    >,
  ) {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  // ======================================
  // SUBMIT RESTAURANT DETAILS
  // ======================================

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (
      loading ||
      imageBusy ||
      !isOwner
    ) {
      return;
    }

    setError("");

    // Prepare unique delivery areas
    const deliveryAreas = [
      ...new Set(
        form.deliveryAreas
          .split(",")
          .map((area) => area.trim())
          .filter(Boolean),
      ),
    ];

    // Prepare restaurant information
    const restaurantFields = {
      name: form.name.trim(),
      cuisine: form.cuisine.trim(),
      description: form.description.trim(),
      deliveryTime: form.deliveryTime.trim(),
      city: form.city.trim(),
      area: form.area.trim(),
      deliveryAreas,
    };

    // Validate required fields
    if (
      !restaurantFields.name ||
      !restaurantFields.cuisine ||
      !restaurantFields.description ||
      !restaurantFields.deliveryTime ||
      !restaurantFields.city ||
      !restaurantFields.area ||
      restaurantFields.deliveryAreas.length === 0
    ) {
      setError(
        "Please fill in all required fields.",
      );

      return;
    }

    // Validate image
    if (!imageValue.url.trim()) {
      setError(
        "Please upload an image or provide an image URL.",
      );

      return;
    }

    try {
      setLoading(true);

      // Build final payload
      const payload: CreateRestaurantPayload =
        {
          ...restaurantFields,

          ...buildCreateImagePayload(
            imageValue,
          ),
        };

      // Create restaurant
      await createOwnerRestaurant(payload);

      // Redirect to owner dashboard
      router.push("/owner/dashboard");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to create restaurant",
      );
    } finally {
      setLoading(false);
    }
  }

  // ======================================
  // AUTHENTICATION LOADING
  // ======================================

  if (authLoading || !isOwner) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-orange-500 border-t-transparent" />

          <p className="text-gray-600">
            Checking access...
          </p>
        </div>
      </main>
    );
  }

  // ======================================
  // PAGE UI
  // ======================================

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-10">
      <div className="mx-auto max-w-4xl">

        {/* Back Button */}

        <Link
          href="/owner/dashboard"
          className="font-medium text-orange-600 hover:underline"
        >
          ← Back to Owner Dashboard
        </Link>

        {/* Page Header */}

        <div className="mb-8 mt-6">
          <h1 className="text-3xl font-bold text-gray-900">
            Add New Restaurant
          </h1>

          <p className="mt-2 text-gray-500">
            Register a new restaurant under
            your owner account.
          </p>
        </div>

        {/* Error Message */}

        {error && (
          <div
            role="alert"
            className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {/* Restaurant Form */}

        <form
          onSubmit={handleSubmit}
          className="space-y-8 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm md:p-8"
        >

          {/* ======================================
              BASIC INFORMATION
          ====================================== */}

          <section>
            <h2 className="mb-5 text-xl font-bold text-gray-900">
              Basic Information
            </h2>

            <div className="grid gap-5 md:grid-cols-2">

              {/* Restaurant Name */}

              <div>
                <label
                  htmlFor="name"
                  className={labelClass}
                >
                  Restaurant Name *
                </label>

                <input
                  id="name"
                  type="text"
                  name="name"
                  value={form.name}
                  onChange={handleChange}
                  placeholder="e.g. Spice Garden"
                  className={inputClass}
                  disabled={loading}
                  required
                />
              </div>

              {/* Cuisine */}

              <div>
                <label
                  htmlFor="cuisine"
                  className={labelClass}
                >
                  Cuisine *
                </label>

                <input
                  id="cuisine"
                  type="text"
                  name="cuisine"
                  value={form.cuisine}
                  onChange={handleChange}
                  placeholder="e.g. North Indian, Chinese"
                  className={inputClass}
                  disabled={loading}
                  required
                />
              </div>

              {/* Delivery Time */}

              <div>
                <label
                  htmlFor="deliveryTime"
                  className={labelClass}
                >
                  Estimated Delivery Time *
                </label>

                <input
                  id="deliveryTime"
                  type="text"
                  name="deliveryTime"
                  value={form.deliveryTime}
                  onChange={handleChange}
                  placeholder="e.g. 25-35 min"
                  className={inputClass}
                  disabled={loading}
                  required
                />
              </div>

              {/* Description */}

              <div className="md:col-span-2">
                <label
                  htmlFor="description"
                  className={labelClass}
                >
                  Restaurant Description *
                </label>

                <textarea
                  id="description"
                  name="description"
                  value={form.description}
                  onChange={handleChange}
                  placeholder="Describe your restaurant..."
                  rows={4}
                  className={inputClass}
                  disabled={loading}
                  required
                />
              </div>

            </div>
          </section>

          {/* ======================================
              RESTAURANT IMAGE
          ====================================== */}

          <section className="border-t border-gray-100 pt-6">

            <h2 className="mb-5 text-xl font-bold text-gray-900">
              Restaurant Image
            </h2>

            <ImageUploader
              category="restaurant"
              label="Restaurant Image *"
              value={imageValue}
              onChange={setImageValue}
              onBusyChange={setImageBusy}
              disabled={loading}
            />

            {imageBusy && (
              <p className="mt-4 rounded-lg bg-orange-50 p-3 text-sm text-orange-700">
                Please complete or cancel the
                image upload before creating
                the restaurant.
              </p>
            )}

          </section>

          {/* ======================================
              LOCATION INFORMATION
          ====================================== */}

          <section className="border-t border-gray-100 pt-6">

            <h2 className="mb-5 text-xl font-bold text-gray-900">
              Location Information
            </h2>

            <div className="grid gap-5 md:grid-cols-2">

              {/* City */}

              <div>
                <label
                  htmlFor="city"
                  className={labelClass}
                >
                  City *
                </label>

                <input
                  id="city"
                  type="text"
                  name="city"
                  value={form.city}
                  onChange={handleChange}
                  placeholder="e.g. Udaipur"
                  className={inputClass}
                  disabled={loading}
                  required
                />
              </div>

              {/* Restaurant Area */}

              <div>
                <label
                  htmlFor="area"
                  className={labelClass}
                >
                  Restaurant Area *
                </label>

                <input
                  id="area"
                  type="text"
                  name="area"
                  value={form.area}
                  onChange={handleChange}
                  placeholder="e.g. Hiran Magri"
                  className={inputClass}
                  disabled={loading}
                  required
                />
              </div>

              {/* Delivery Areas */}

              <div className="md:col-span-2">
                <label
                  htmlFor="deliveryAreas"
                  className={labelClass}
                >
                  Supported Delivery Areas *
                </label>

                <textarea
                  id="deliveryAreas"
                  name="deliveryAreas"
                  value={form.deliveryAreas}
                  onChange={handleChange}
                  placeholder="Hiran Magri, Sector 4, Sector 5, Surajpole"
                  rows={3}
                  className={inputClass}
                  disabled={loading}
                  required
                />

                <p className="mt-2 text-xs text-gray-500">
                  Separate each delivery area
                  with a comma.
                </p>
              </div>

            </div>
          </section>

          {/* ======================================
              FORM ACTIONS
          ====================================== */}

          <div className="flex flex-wrap justify-end gap-3 border-t border-gray-100 pt-6">

            <button
              type="button"
              disabled={loading}
              onClick={() =>
                router.push("/owner/dashboard")
              }
              className="rounded-xl border border-gray-200 px-6 py-3 font-semibold text-gray-700 transition hover:bg-gray-50 disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={
                loading ||
                imageBusy ||
                !imageValue.url.trim()
              }
              className="rounded-xl bg-orange-500 px-6 py-3 font-semibold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading
                ? "Creating Restaurant..."
                : imageBusy
                  ? "Image Upload Pending..."
                  : "Create Restaurant"}
            </button>

          </div>

        </form>
      </div>
    </main>
  );
}
