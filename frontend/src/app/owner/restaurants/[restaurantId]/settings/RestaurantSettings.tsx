"use client";

import {
  useEffect,
  useState,
  type FormEvent,
} from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { useAuth } from "@/context/AuthContext";

import ImageUploader from "@/components/common/ImageUploader";

import type { ImageValue } from "@/types/imageUpload";

import {
  toImageValue,
  buildUpdateImagePayload,
} from "@/utils/imagePayload";

import {
  getMyRestaurantById,
  updateMyRestaurant,
  type UpdateRestaurantPayload,
} from "@/services/ownerRestaurantService";

// ======================================
// COMPONENT PROPS
// ======================================

interface Props {
  restaurantId: string;
}

// ======================================
// RESTAURANT FORM TYPE
// ======================================

type RestaurantSettingsForm = Omit<
  UpdateRestaurantPayload,
  "image" | "imageId"
>;

const initialForm: RestaurantSettingsForm = {
  name: "",
  cuisine: "",
  description: "",
  deliveryTime: "",
  city: "",
  area: "",
  deliveryAreas: [],
};

export default function RestaurantSettings({
  restaurantId,
}: Props) {
  const router = useRouter();

  const { user, authLoading } = useAuth();

  const isOwner =
    user?.role === "restaurant_owner";

  // ======================================
  // RESTAURANT FORM STATE
  // ======================================

  const [form, setForm] =
    useState<RestaurantSettingsForm>(
      initialForm,
    );

  const [deliveryAreasText, setDeliveryAreasText] =
    useState("");

  // ======================================
  // IMAGE STATE
  // ======================================

  const [originalImage, setOriginalImage] =
    useState<ImageValue>({
      url: "",
    });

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
    useState(true);

  const [loadedRestaurantId, setLoadedRestaurantId] =
    useState<string | null>(null);

  const [saving, setSaving] =
    useState(false);

  const [error, setError] =
    useState("");

  const [success, setSuccess] =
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
  // LOAD RESTAURANT DETAILS
  // ======================================

  useEffect(() => {
    if (authLoading || !isOwner) return;

    let active = true;

    async function loadRestaurant() {
      try {
        setLoading(true);
        setLoadedRestaurantId(null);
        setError("");
        setSuccess("");
        setImageBusy(false);

        const restaurant =
          await getMyRestaurantById(
            restaurantId,
          );

        if (!active) return;

        // Load restaurant information
        setForm({
          name: restaurant.name,
          cuisine: restaurant.cuisine,
          description: restaurant.description,
          deliveryTime: restaurant.deliveryTime,
          city: restaurant.city ?? "",
          area: restaurant.area ?? "",
          deliveryAreas:
            restaurant.deliveryAreas ?? [],
        });

        // Load delivery areas
        setDeliveryAreasText(
          (restaurant.deliveryAreas ?? []).join(
            ", ",
          ),
        );

        // Load existing image metadata
        const existingImage =
          toImageValue(restaurant);

        setOriginalImage(existingImage);
        setImageValue(existingImage);

        setLoadedRestaurantId(restaurantId);
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load restaurant",
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadRestaurant();

    return () => {
      active = false;
    };
  }, [
    authLoading,
    isOwner,
    restaurantId,
  ]);

  // ======================================
  // UPDATE FORM FIELD
  // ======================================

  function updateField<
    K extends keyof RestaurantSettingsForm,
  >(
    field: K,
    value: RestaurantSettingsForm[K],
  ) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));

    setSuccess("");
  }

  // ======================================
  // HANDLE IMAGE CHANGE
  // ======================================

  function handleImageChange(
    value: ImageValue,
  ) {
    setImageValue(value);
    setSuccess("");
  }

  // ======================================
  // SUBMIT RESTAURANT SETTINGS
  // ======================================

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (
      saving ||
      loading ||
      imageBusy ||
      !isOwner ||
      loadedRestaurantId !== restaurantId
    ) {
      return;
    }

    setError("");
    setSuccess("");

    // Validate required image
    if (!imageValue.url.trim()) {
      setError(
        "Please upload an image or provide an image URL.",
      );

      return;
    }

    // Prepare unique delivery areas
    const deliveryAreas = [
      ...new Set(
        deliveryAreasText
          .split(",")
          .map((area) => area.trim())
          .filter(Boolean),
      ),
    ];

    // Prepare restaurant fields
    const restaurantFields: RestaurantSettingsForm =
      {
        name: form.name.trim(),
        cuisine: form.cuisine.trim(),
        description: form.description.trim(),
        deliveryTime: form.deliveryTime.trim(),
        city: form.city.trim(),
        area: form.area.trim(),
        deliveryAreas,
      };

    // Validate required restaurant information
    if (
      !restaurantFields.name ||
      !restaurantFields.cuisine ||
      !restaurantFields.description ||
      !restaurantFields.deliveryTime
    ) {
      setError(
        "Please complete all required fields.",
      );

      return;
    }

    try {
      setSaving(true);

      // Build final update payload
      const payload: UpdateRestaurantPayload =
        {
          ...restaurantFields,

          ...buildUpdateImagePayload(
            imageValue,
            originalImage,
          ),
        };

      // Update restaurant
      const updatedRestaurant =
        await updateMyRestaurant(
          restaurantId,
          payload,
        );

      // Synchronize saved restaurant information
      setForm({
        name: updatedRestaurant.name,
        cuisine: updatedRestaurant.cuisine,
        description:
          updatedRestaurant.description,
        deliveryTime:
          updatedRestaurant.deliveryTime,
        city: updatedRestaurant.city ?? "",
        area: updatedRestaurant.area ?? "",
        deliveryAreas:
          updatedRestaurant.deliveryAreas ?? [],
      });

      setDeliveryAreasText(
        (
          updatedRestaurant.deliveryAreas ?? []
        ).join(", "),
      );

      // Synchronize saved image metadata
      const savedImage =
        toImageValue(updatedRestaurant);

      setOriginalImage(savedImage);
      setImageValue(savedImage);

      setSuccess(
        "Restaurant updated successfully!",
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to update restaurant",
      );
    } finally {
      setSaving(false);
    }
  }

  // ======================================
  // AUTHENTICATION LOADING
  // ======================================

  if (authLoading || !isOwner) {
    return (
      <main className="p-8 text-center text-gray-700">
        Checking access...
      </main>
    );
  }

  // ======================================
  // RESTAURANT LOADING
  // ======================================

  if (loading) {
    return (
      <main className="p-8 text-center text-gray-700">
        Loading restaurant settings...
      </main>
    );
  }

  // ======================================
  // RESTAURANT LOAD FAILURE
  // ======================================

  if (loadedRestaurantId !== restaurantId) {
    return (
      <main className="min-h-screen bg-gray-50 px-4 py-8">
        <div className="mx-auto max-w-3xl">

          <Link
            href="/owner/dashboard"
            className="font-medium text-orange-600"
          >
            ← Back to Owner Dashboard
          </Link>

          <div
            role="alert"
            className="mt-6 rounded-lg bg-red-50 p-4 text-red-700"
          >
            {error ||
              "Unable to load restaurant settings."}
          </div>

        </div>
      </main>
    );
  }

  // ======================================
  // PAGE UI
  // ======================================

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-8">
      <div className="mx-auto max-w-3xl">

        {/* Back Button */}

        <Link
          href={`/owner/restaurants/${restaurantId}`}
          className="font-medium text-orange-600"
        >
          ← Back to Menu Management
        </Link>

        {/* Page Header */}

        <h1 className="mt-6 text-3xl font-bold text-gray-900">
          Restaurant Settings
        </h1>

        <p className="mt-2 text-gray-600">
          Update your restaurant information
          and delivery areas.
        </p>

        {/* Error Message */}

        {error && (
          <div
            role="alert"
            className="mt-6 rounded-lg bg-red-50 p-4 text-red-700"
          >
            {error}
          </div>
        )}

        {/* Success Message */}

        {success && (
          <div
            role="status"
            className="mt-6 rounded-lg bg-green-50 p-4 text-green-700"
          >
            {success}
          </div>
        )}

        {/* Restaurant Form */}

        <form
          onSubmit={handleSubmit}
          className="mt-8 space-y-5 rounded-xl bg-white p-6 shadow-sm"
        >

          {/* ======================================
              RESTAURANT INFORMATION
          ====================================== */}

          <h2 className="text-xl font-bold text-gray-900">
            Restaurant Information
          </h2>

          {(
            [
              ["name", "Restaurant Name"],
              ["cuisine", "Cuisine"],
              ["description", "Description"],
              ["deliveryTime", "Delivery Time"],
            ] as const
          ).map(([field, label]) => (
            <label
              key={field}
              className="block text-sm font-medium text-gray-800"
            >
              {label}

              <input
                required
                disabled={saving}
                value={form[field]}
                onChange={(event) =>
                  updateField(
                    field,
                    event.target.value,
                  )
                }
                className="mt-2 w-full rounded-lg border border-gray-300 bg-white p-3 text-gray-900 disabled:opacity-50"
              />
            </label>
          ))}

          {/* ======================================
              RESTAURANT IMAGE
          ====================================== */}

          <section className="space-y-4 border-t border-gray-100 pt-6">

            <h2 className="text-xl font-bold text-gray-900">
              Restaurant Image
            </h2>

            <p className="text-sm text-gray-500">
              Upload a new restaurant image or
              continue using your existing image.
            </p>

            <ImageUploader
              key={restaurantId}
              category="restaurant"
              label="Restaurant Image"
              value={imageValue}
              onChange={handleImageChange}
              onBusyChange={setImageBusy}
              disabled={saving}
            />

            {imageBusy && (
              <p className="rounded-lg bg-orange-50 p-3 text-sm text-orange-700">
                Please complete or cancel the
                image upload before saving
                your changes.
              </p>
            )}

          </section>

          {/* ======================================
              LOCATION INFORMATION
          ====================================== */}

          <section className="space-y-5 border-t border-gray-100 pt-6">

            <h2 className="text-xl font-bold text-gray-900">
              Location Information
            </h2>

            {(
              [
                ["city", "City"],
                ["area", "Area"],
              ] as const
            ).map(([field, label]) => (
              <label
                key={field}
                className="block text-sm font-medium text-gray-800"
              >
                {label}

                <input
                  disabled={saving}
                  value={form[field]}
                  onChange={(event) =>
                    updateField(
                      field,
                      event.target.value,
                    )
                  }
                  className="mt-2 w-full rounded-lg border border-gray-300 bg-white p-3 text-gray-900 disabled:opacity-50"
                />
              </label>
            ))}

            {/* Delivery Areas */}

            <label className="block text-sm font-medium text-gray-800">
              Delivery Areas (comma-separated)

              <textarea
                rows={3}
                disabled={saving}
                value={deliveryAreasText}
                onChange={(event) => {
                  setDeliveryAreasText(
                    event.target.value,
                  );

                  setSuccess("");
                }}
                placeholder="Hiran Magri, Fatehpura, Sukher"
                className="mt-2 w-full rounded-lg border border-gray-300 bg-white p-3 text-gray-900 disabled:opacity-50"
              />

              <span className="mt-2 block text-xs text-gray-500">
                Separate each delivery area
                with a comma.
              </span>
            </label>

          </section>

          {/* ======================================
              FORM ACTIONS
          ====================================== */}

          <div className="flex flex-wrap gap-3 border-t border-gray-100 pt-6">

            <button
              type="submit"
              disabled={
                saving ||
                imageBusy ||
                !imageValue.url.trim()
              }
              className="rounded-lg bg-orange-500 px-6 py-3 font-semibold text-white hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving
                ? "Saving..."
                : imageBusy
                  ? "Image Upload Pending..."
                  : "Save Changes"}
            </button>

          </div>

        </form>
      </div>
    </main>
  );
}
