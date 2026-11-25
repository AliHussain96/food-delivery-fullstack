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

import {
  createOwnerRestaurant,
  type CreateRestaurantPayload,
} from "@/services/ownerRestaurantService";

const initialForm = {
  name: "",
  cuisine: "",
  description: "",
  image: "",
  deliveryTime: "",
  city: "",
  area: "",
  deliveryAreas: "",
};

const inputClass =
  "w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-gray-900 outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100";

const labelClass =
  "mb-2 block text-sm font-semibold text-gray-700";

export default function AddRestaurantPage() {
  const router = useRouter();

  const { user, authLoading } = useAuth();

  const isOwner = user?.role === "restaurant_owner";

  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Protect owner route
  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      router.replace("/login");
    } else if (!isOwner) {
      router.replace("/");
    }
  }, [authLoading, user, isOwner, router]);

  // Handle form inputs
  function handleChange(
    event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  // Submit restaurant details
  async function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (loading || !isOwner) return;

    setError("");

    const deliveryAreas = [
      ...new Set(
        form.deliveryAreas
          .split(",")
          .map((area) => area.trim())
          .filter(Boolean)
      ),
    ];

    const payload: CreateRestaurantPayload = {
      name: form.name.trim(),
      cuisine: form.cuisine.trim(),
      description: form.description.trim(),
      image: form.image.trim(),
      deliveryTime: form.deliveryTime.trim(),
      city: form.city.trim(),
      area: form.area.trim(),
      deliveryAreas,
    };

    // Validate required fields
    if (
      !payload.name ||
      !payload.cuisine ||
      !payload.description ||
      !payload.image ||
      !payload.deliveryTime ||
      !payload.city ||
      !payload.area ||
      payload.deliveryAreas.length === 0
    ) {
      setError("Please fill in all required fields.");
      return;
    }

    try {
      setLoading(true);

      await createOwnerRestaurant(payload);

      router.push("/owner/dashboard");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to create restaurant"
      );
    } finally {
      setLoading(false);
    }
  }

  // Authentication loading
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
            Register a new restaurant under your owner account.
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

          {/* Basic Information */}
          <section>
            <h2 className="mb-5 text-xl font-bold text-gray-900">
              Basic Information
            </h2>

            <div className="grid gap-5 md:grid-cols-2">

              {/* Restaurant Name */}
              <div>
                <label htmlFor="name" className={labelClass}>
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
                  required
                />
              </div>

              {/* Cuisine */}
              <div>
                <label htmlFor="cuisine" className={labelClass}>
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
                  required
                />
              </div>

              {/* Restaurant Image */}
              <div>
                <label htmlFor="image" className={labelClass}>
                  Restaurant Image URL *
                </label>

                <input
                  id="image"
                  type="url"
                  name="image"
                  value={form.image}
                  onChange={handleChange}
                  placeholder="https://example.com/image.jpg"
                  className={inputClass}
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
                  required
                />
              </div>
            </div>
          </section>

          {/* Location Information */}
          <section className="border-t border-gray-100 pt-6">
            <h2 className="mb-5 text-xl font-bold text-gray-900">
              Location Information
            </h2>

            <div className="grid gap-5 md:grid-cols-2">

              {/* City */}
              <div>
                <label htmlFor="city" className={labelClass}>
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
                  required
                />
              </div>

              {/* Restaurant Area */}
              <div>
                <label htmlFor="area" className={labelClass}>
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
                  required
                />

                <p className="mt-2 text-xs text-gray-500">
                  Separate each delivery area with a comma.
                </p>
              </div>
            </div>
          </section>

          {/* Form Actions */}
          <div className="flex flex-wrap justify-end gap-3 border-t border-gray-100 pt-6">
            <Link
              href="/owner/dashboard"
              className="rounded-xl border border-gray-200 px-6 py-3 font-semibold text-gray-700 transition hover:bg-gray-50"
            >
              Cancel
            </Link>

            <button
              type="submit"
              disabled={loading}
              className="rounded-xl bg-orange-500 px-6 py-3 font-semibold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading
                ? "Creating Restaurant..."
                : "Create Restaurant"}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}