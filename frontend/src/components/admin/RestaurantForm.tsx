"use client";

import {
  useState,
  type FormEvent,
} from "react";

import ImageUploader from "@/components/common/ImageUploader";

import type {
  Restaurant,
  RestaurantFormFields,
  CreateRestaurantInput,
  UpdateRestaurantInput,
} from "@/types/management";

import type {
  ImageValue,
} from "@/types/imageUpload";

import {
  toImageValue,
  buildCreateImagePayload,
  buildUpdateImagePayload,
} from "@/utils/imagePayload";

// ======================================
// COMPONENT PROPS
// ======================================

interface Props {
  initialData?: Restaurant | null;

  onSave: (
    data:
      | CreateRestaurantInput
      | UpdateRestaurantInput,
  ) => Promise<void>;

  onCancel: () => void;
}

export default function RestaurantForm({
  initialData,
  onSave,
  onCancel,
}: Props) {
  // ======================================
  // RESTAURANT FORM STATE
  // ======================================

  const [form, setForm] =
    useState<RestaurantFormFields>({
      name: initialData?.name ?? "",
      cuisine: initialData?.cuisine ?? "",
      rating: initialData?.rating ?? 0,
      deliveryTime:
        initialData?.deliveryTime ?? "",
      description:
        initialData?.description ?? "",
    });

  // ======================================
  // IMAGE STATE
  // ======================================

  const [originalImage] =
    useState<ImageValue>(() =>
      initialData
        ? toImageValue(initialData)
        : { url: "" },
    );

  const [imageValue, setImageValue] =
    useState<ImageValue>(originalImage);

  const [imageBusy, setImageBusy] =
    useState(false);

  // ======================================
  // FORM STATUS
  // ======================================

  const [saving, setSaving] =
    useState(false);

  const [error, setError] =
    useState("");

  // ======================================
  // UPDATE FORM FIELD
  // ======================================

  function change<
    K extends keyof RestaurantFormFields,
  >(
    field: K,
    value: RestaurantFormFields[K],
  ) {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  }

  // ======================================
  // HANDLE FORM SUBMISSION
  // ======================================

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (saving || imageBusy) {
      return;
    }

    setError("");

    if (!imageValue.url.trim()) {
      setError(
        "Please upload an image or provide an image URL.",
      );

      return;
    }

    const restaurantFields: RestaurantFormFields =
      {
        name: form.name.trim(),
        cuisine: form.cuisine.trim(),
        rating: form.rating,
        deliveryTime:
          form.deliveryTime.trim(),
        description:
          form.description.trim(),
      };

    if (
      !restaurantFields.name ||
      !restaurantFields.cuisine ||
      !restaurantFields.deliveryTime ||
      !restaurantFields.description
    ) {
      setError(
        "Please complete all required fields.",
      );

      return;
    }

    if (
      !Number.isFinite(form.rating) ||
      form.rating < 0 ||
      form.rating > 5
    ) {
      setError(
        "Rating must be between 0 and 5.",
      );

      return;
    }

    setSaving(true);

    try {
      if (initialData) {
        // Update existing restaurant
        const payload: UpdateRestaurantInput =
          {
            ...restaurantFields,

            ...buildUpdateImagePayload(
              imageValue,
              originalImage,
            ),
          };

        await onSave(payload);
      } else {
        // Create new restaurant
        const payload: CreateRestaurantInput =
          {
            ...restaurantFields,

            ...buildCreateImagePayload(
              imageValue,
            ),
          };

        await onSave(payload);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to save restaurant",
      );
    } finally {
      setSaving(false);
    }
  }

  // ======================================
  // FORM UI
  // ======================================

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-xl border bg-white p-6 shadow-sm"
    >
      <h2 className="text-xl font-bold text-gray-900">
        {initialData
          ? "Edit Restaurant"
          : "Add Restaurant"}
      </h2>

      <div className="grid gap-4 md:grid-cols-2">

        {/* Restaurant Name */}

        <label className="block text-sm text-gray-700">
          Restaurant Name

          <input
            required
            disabled={saving}
            value={form.name}
            onChange={(e) =>
              change(
                "name",
                e.target.value,
              )
            }
            className="mt-1 w-full rounded-lg border p-3 text-gray-900"
          />
        </label>

        {/* Cuisine */}

        <label className="block text-sm text-gray-700">
          Cuisine

          <input
            required
            disabled={saving}
            placeholder="Italian, Indian, Chinese"
            value={form.cuisine}
            onChange={(e) =>
              change(
                "cuisine",
                e.target.value,
              )
            }
            className="mt-1 w-full rounded-lg border p-3 text-gray-900"
          />
        </label>

        {/* Rating */}

        <label className="block text-sm text-gray-700">
          Rating (0–5)

          <input
            type="number"
            required
            disabled={saving}
            min={0}
            max={5}
            step="0.1"
            value={form.rating}
            onChange={(e) =>
              change(
                "rating",
                Number(e.target.value),
              )
            }
            className="mt-1 w-full rounded-lg border p-3 text-gray-900"
          />
        </label>

        {/* Delivery Time */}

        <label className="block text-sm text-gray-700">
          Delivery Time

          <input
            required
            disabled={saving}
            placeholder="25-35 min"
            value={form.deliveryTime}
            onChange={(e) =>
              change(
                "deliveryTime",
                e.target.value,
              )
            }
            className="mt-1 w-full rounded-lg border p-3 text-gray-900"
          />
        </label>

      </div>

      {/* ======================================
          IMAGE UPLOADER
      ====================================== */}

      <ImageUploader
        category="restaurant"
        label="Restaurant Image"
        value={imageValue}
        onChange={setImageValue}
        onBusyChange={setImageBusy}
        disabled={saving}
      />

      {/* Description */}

      <label className="block text-sm text-gray-700">
        Description

        <textarea
          required
          disabled={saving}
          rows={3}
          value={form.description}
          onChange={(e) =>
            change(
              "description",
              e.target.value,
            )
          }
          className="mt-1 w-full rounded-lg border p-3 text-gray-900"
        />
      </label>

      {/* Image upload status */}

      {imageBusy && (
        <p className="rounded-lg bg-orange-50 p-3 text-sm text-orange-700">
          Please complete or cancel the image
          upload before saving the restaurant.
        </p>
      )}

      {/* Error Message */}

      {error && (
        <p
          role="alert"
          className="rounded-lg bg-red-50 p-3 text-sm text-red-600"
        >
          {error}
        </p>
      )}

      {/* Form Actions */}

      <div className="flex flex-wrap gap-3">

        <button
          type="submit"
          disabled={
            saving ||
            imageBusy ||
            !imageValue.url.trim()
          }
          className="rounded-lg bg-orange-500 px-5 py-2 font-semibold text-white hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving
            ? "Saving..."
            : imageBusy
              ? "Image Upload Pending..."
              : "Save Restaurant"}
        </button>

        <button
          type="button"
          disabled={saving}
          onClick={onCancel}
          className="rounded-lg border px-5 py-2 text-gray-700 disabled:opacity-50"
        >
          Cancel
        </button>

      </div>
    </form>
  );
}
