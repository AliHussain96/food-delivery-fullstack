"use client";

import {
  useState,
  type FormEvent,
} from "react";

import ImageUploader from "@/components/common/ImageUploader";

import type {
  MenuItem,
  MenuItemFormFields,
  CreateMenuItemInput,
  UpdateMenuItemInput,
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
  initialData?: MenuItem | null;

  onSave: (
    data:
      | CreateMenuItemInput
      | UpdateMenuItemInput,
  ) => Promise<void>;

  onCancel: () => void;
}

export default function MenuItemForm({
  initialData,
  onSave,
  onCancel,
}: Props) {
  // ======================================
  // FORM STATE
  // ======================================

  const [form, setForm] =
    useState<MenuItemFormFields>({
      name: initialData?.name ?? "",
      description:
        initialData?.description ?? "",
      price: initialData?.price ?? 0,
      category:
        initialData?.category ?? "",
      isAvailable:
        initialData?.isAvailable ?? true,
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
    K extends keyof MenuItemFormFields,
  >(
    field: K,
    value: MenuItemFormFields[K],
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

    // Validate image
    if (!imageValue.url.trim()) {
      setError(
        "Please upload an image or provide an image URL.",
      );

      return;
    }

    // Prepare menu item fields
    const menuFields: MenuItemFormFields =
      {
        name: form.name.trim(),
        description:
          form.description.trim(),
        price: form.price,
        category: form.category.trim(),
        isAvailable: form.isAvailable,
      };

    // Validate required fields
    if (
      !menuFields.name ||
      !menuFields.description ||
      !menuFields.category
    ) {
      setError(
        "Please complete all required fields.",
      );

      return;
    }

    // Validate price
    if (
      !Number.isFinite(menuFields.price) ||
      menuFields.price < 0
    ) {
      setError(
        "Please enter a valid price.",
      );

      return;
    }

    setSaving(true);

    try {
      if (initialData) {
        // Update existing menu item
        const payload: UpdateMenuItemInput =
          {
            ...menuFields,

            ...buildUpdateImagePayload(
              imageValue,
              originalImage,
            ),
          };

        await onSave(payload);
      } else {
        // Create new menu item
        const payload: CreateMenuItemInput =
          {
            ...menuFields,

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
          : "Failed to save menu item",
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
          ? "Edit Food Item"
          : "Add Food Item"}
      </h2>

      {/* Food Name */}

      <label className="block text-sm text-gray-700">
        Food Name

        <input
          required
          disabled={saving}
          value={form.name}
          onChange={(e) =>
            change("name", e.target.value)
          }
          className="mt-1 w-full rounded-lg border p-3 text-gray-900"
        />
      </label>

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

      <div className="grid gap-4 md:grid-cols-2">

        {/* Price */}

        <label className="block text-sm text-gray-700">
          Price (₹)

          <input
            type="number"
            min={0}
            step="0.01"
            required
            disabled={saving}
            value={form.price}
            onChange={(e) =>
              change(
                "price",
                e.target.valueAsNumber,
              )
            }
            className="mt-1 w-full rounded-lg border p-3 text-gray-900"
          />
        </label>

        {/* Category */}

        <label className="block text-sm text-gray-700">
          Category

          <input
            required
            disabled={saving}
            placeholder="Pizza, Burger, Drinks"
            value={form.category}
            onChange={(e) =>
              change(
                "category",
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
        category="menu-item"
        label="Food Item Image"
        value={imageValue}
        onChange={setImageValue}
        onBusyChange={setImageBusy}
        disabled={saving}
      />

      {/* Availability */}

      <label className="flex items-center gap-3 text-sm text-gray-700">
        <input
          type="checkbox"
          disabled={saving}
          checked={form.isAvailable}
          onChange={(e) =>
            change(
              "isAvailable",
              e.target.checked,
            )
          }
          className="h-4 w-4 accent-orange-500"
        />

        Available for ordering
      </label>

      {/* Image Upload Status */}

      {imageBusy && (
        <p className="rounded-lg bg-orange-50 p-3 text-sm text-orange-700">
          Please complete or cancel the image
          upload before saving the food item.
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
              : "Save Food Item"}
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
