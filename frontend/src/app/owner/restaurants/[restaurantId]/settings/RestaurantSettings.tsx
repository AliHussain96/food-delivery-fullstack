
"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { useAuth } from "@/context/AuthContext";

import {
  getMyRestaurantById,
  updateMyRestaurant,
  type UpdateRestaurantPayload,
} from "@/services/ownerRestaurantService";

interface Props {
  restaurantId: string;
}

const initialForm: UpdateRestaurantPayload = {
  name: "",
  cuisine: "",
  description: "",
  image: "",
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

  const [form, setForm] =
    useState<UpdateRestaurantPayload>(initialForm);

  const [deliveryAreasText, setDeliveryAreasText] =
    useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const isOwner = user?.role === "restaurant_owner";

  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      router.replace("/login");
    } else if (!isOwner) {
      router.replace("/");
    }
  }, [authLoading, user, isOwner, router]);

  useEffect(() => {
    if (authLoading || !isOwner) return;

    let active = true;

    async function loadRestaurant() {
      try {
        setLoading(true);
        setError("");

        const restaurant =
          await getMyRestaurantById(restaurantId);

        if (!active) return;

        setForm({
          name: restaurant.name,
          cuisine: restaurant.cuisine,
          description: restaurant.description,
          image: restaurant.image,
          deliveryTime: restaurant.deliveryTime,
          city: restaurant.city ?? "",
          area: restaurant.area ?? "",
          deliveryAreas: restaurant.deliveryAreas ?? [],
        });

        setDeliveryAreasText(
          (restaurant.deliveryAreas ?? []).join(", ")
        );
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load restaurant"
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadRestaurant();

    return () => {
      active = false;
    };
  }, [authLoading, isOwner, restaurantId]);

  function updateField(
    field: keyof UpdateRestaurantPayload,
    value: string
  ) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const payload: UpdateRestaurantPayload = {
        ...form,
        deliveryAreas: deliveryAreasText
          .split(",")
          .map((area) => area.trim())
          .filter(Boolean),
      };

      await updateMyRestaurant(restaurantId, payload);

      setSuccess("Restaurant updated successfully!");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to update restaurant"
      );
    } finally {
      setSaving(false);
    }
  }

  if (authLoading || !isOwner) {
    return (
      <main className="p-8 text-center text-gray-700">
        Checking access...
      </main>
    );
  }

  if (loading) {
    return (
      <main className="p-8 text-center text-gray-700">
        Loading restaurant settings...
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-8">
      <div className="mx-auto max-w-3xl">
        <Link
          href={`/owner/restaurants/${restaurantId}`}
          className="font-medium text-orange-600"
        >
          ← Back to Menu Management
        </Link>

        <h1 className="mt-6 text-3xl font-bold text-gray-900">
          Restaurant Settings
        </h1>

        <p className="mt-2 text-gray-600">
          Update your restaurant information and delivery areas.
        </p>

        {error && (
          <div
            role="alert"
            className="mt-6 rounded-lg bg-red-50 p-4 text-red-700"
          >
            {error}
          </div>
        )}

        {success && (
          <div
            role="status"
            className="mt-6 rounded-lg bg-green-50 p-4 text-green-700"
          >
            {success}
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="mt-8 space-y-5 rounded-xl bg-white p-6 shadow-sm"
        >
          {(
            [
              ["name", "Restaurant Name"],
              ["cuisine", "Cuisine"],
              ["description", "Description"],
              ["image", "Image URL"],
              ["deliveryTime", "Delivery Time"],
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
                required={field !== "city" && field !== "area"}
                value={form[field]}
                onChange={(event) =>
                  updateField(field, event.target.value)
                }
                className="mt-2 w-full rounded-lg border border-gray-300 bg-white p-3 text-gray-900"
              />
            </label>
          ))}

          <label className="block text-sm font-medium text-gray-800">
            Delivery Areas (comma-separated)
            <textarea
              rows={3}
              value={deliveryAreasText}
              onChange={(event) =>
                setDeliveryAreasText(event.target.value)
              }
              placeholder="Hiran Magri, Fatehpura, Sukher"
              className="mt-2 w-full rounded-lg border border-gray-300 bg-white p-3 text-gray-900"
            />
          </label>

          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-orange-500 px-6 py-3 font-semibold text-white hover:bg-orange-600 disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </form>
      </div>
    </main>
  );
}
