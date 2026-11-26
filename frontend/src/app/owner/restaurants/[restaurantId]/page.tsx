"use client";

import {
  Suspense,
  use,
  useEffect,
  useState,
  type FormEvent,
} from "react";

import { useRouter } from "next/navigation";
import Link from "next/link";

import { useAuth } from "@/context/AuthContext";

import ImageUploader from "@/components/common/ImageUploader";

import type { ImageValue } from "@/types/imageUpload";

import {
  toImageValue,
  buildCreateImagePayload,
  buildUpdateImagePayload,
} from "@/utils/imagePayload";

import {
  getOwnerMenu,
  createOwnerMenuItem,
  updateOwnerMenuItem,
  deleteOwnerMenuItem,
  type OwnerMenuItem,
  type CreateMenuItemPayload,
  type UpdateMenuItemPayload,
} from "@/services/ownerMenuService";

// ======================================
// MENU ITEM FORM TYPE
// ======================================

interface MenuItemFormFields {
  name: string;
  description: string;
  price: number;
  category: string;
  isAvailable: boolean;
}

const emptyForm: MenuItemFormFields = {
  name: "",
  description: "",
  price: 0,
  category: "",
  isAvailable: true,
};

const emptyImage: ImageValue = {
  url: "",
};

// ======================================
// PAGE PROPS
// ======================================

interface ManageRestaurantPageProps {
  params: Promise<{
    restaurantId: string;
  }>;
}

// ======================================
// PAGE COMPONENT
// ======================================

export default function ManageRestaurantPage({
  params,
}: ManageRestaurantPageProps) {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen p-8 text-center text-gray-700">
          Loading restaurant management...
        </main>
      }
    >
      <ManageRestaurantContent params={params} />
    </Suspense>
  );
}

// ======================================
// RESOLVE RESTAURANT ID
// ======================================

function ManageRestaurantContent({
  params,
}: ManageRestaurantPageProps) {
  const { restaurantId } = use(params);

  return (
    <OwnerMenuManagement
      key={restaurantId}
      restaurantId={restaurantId}
    />
  );
}

// ======================================
// OWNER MENU MANAGEMENT
// ======================================

function OwnerMenuManagement({
  restaurantId,
}: {
  restaurantId: string;
}) {
  const router = useRouter();

  const { user, authLoading } = useAuth();

  const isOwner =
    user?.role === "restaurant_owner";

  // ======================================
  // MENU STATE
  // ======================================

  const [items, setItems] =
    useState<OwnerMenuItem[]>([]);

  const [form, setForm] =
    useState<MenuItemFormFields>({
      ...emptyForm,
    });

  const [editingId, setEditingId] =
    useState<string | null>(null);

  // ======================================
  // IMAGE STATE
  // ======================================

  const [originalImage, setOriginalImage] =
    useState<ImageValue>({
      ...emptyImage,
    });

  const [imageValue, setImageValue] =
    useState<ImageValue>({
      ...emptyImage,
    });

  const [imageBusy, setImageBusy] =
    useState(false);

  const [uploaderVersion, setUploaderVersion] =
    useState(0);

  // ======================================
  // PAGE STATUS
  // ======================================

  const [loading, setLoading] =
    useState(true);

  const [menuLoaded, setMenuLoaded] =
    useState(false);

  const [saving, setSaving] =
    useState(false);

  const [busyItemId, setBusyItemId] =
    useState<string | null>(null);

  const [error, setError] =
    useState("");

  const [success, setSuccess] =
    useState("");

  const actionBusy =
    saving || busyItemId !== null;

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
  // LOAD RESTAURANT MENU
  // ======================================

  useEffect(() => {
    if (authLoading || !isOwner) return;

    let active = true;

    async function loadMenu() {
      try {
        setLoading(true);
        setMenuLoaded(false);
        setError("");
        setSuccess("");

        const data =
          await getOwnerMenu(restaurantId);

        if (!active) return;

        setItems(data);
        setMenuLoaded(true);
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load menu",
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadMenu();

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
    K extends keyof MenuItemFormFields,
  >(
    field: K,
    value: MenuItemFormFields[K],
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
  // RESET FORM
  // ======================================

  function resetForm() {
    setForm({
      ...emptyForm,
    });

    setEditingId(null);

    setOriginalImage({
      ...emptyImage,
    });

    setImageValue({
      ...emptyImage,
    });

    setImageBusy(false);

    // Reset internal uploader state
    setUploaderVersion(
      (current) => current + 1,
    );
  }

  // ======================================
  // CREATE OR UPDATE MENU ITEM
  // ======================================

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (
      actionBusy ||
      imageBusy ||
      loading ||
      !menuLoaded ||
      !isOwner
    ) {
      return;
    }

    setError("");
    setSuccess("");

    // Validate required image
    if (!imageValue.url.trim()) {
      setError(
        "Please upload a food image or provide an image URL.",
      );

      return;
    }

    // Prepare menu fields
    const menuFields: MenuItemFormFields = {
      name: form.name.trim(),
      description: form.description.trim(),
      category: form.category.trim(),
      price: form.price,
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
        "Please enter a valid item price.",
      );

      return;
    }

    try {
      setSaving(true);

      if (editingId) {
        // ==================================
        // UPDATE EXISTING ITEM
        // ==================================

        const payload: UpdateMenuItemPayload = {
          ...menuFields,

          ...buildUpdateImagePayload(
            imageValue,
            originalImage,
          ),
        };

        const updatedItem =
          await updateOwnerMenuItem(
            restaurantId,
            editingId,
            payload,
          );

        // Update local menu state
        setItems((current) =>
          current.map((item) =>
            item._id === updatedItem._id
              ? updatedItem
              : item,
          ),
        );

        setSuccess(
          "Menu item updated successfully!",
        );
      } else {
        // ==================================
        // CREATE NEW ITEM
        // ==================================

        const payload: CreateMenuItemPayload = {
          ...menuFields,

          ...buildCreateImagePayload(
            imageValue,
          ),
        };

        const createdItem =
          await createOwnerMenuItem(
            restaurantId,
            payload,
          );

        // Add new item to local menu
        setItems((current) => [
          ...current,
          createdItem,
        ]);

        setSuccess(
          "Menu item created successfully!",
        );
      }

      resetForm();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save item",
      );
    } finally {
      setSaving(false);
    }
  }

  // ======================================
  // START EDITING MENU ITEM
  // ======================================

  function startEditing(
    item: OwnerMenuItem,
  ) {
    if (
      actionBusy ||
      imageBusy ||
      !menuLoaded
    ) {
      return;
    }

    setError("");
    setSuccess("");

    setEditingId(item._id);

    setForm({
      name: item.name,
      description: item.description,
      price: item.price,
      category: item.category,
      isAvailable: item.isAvailable,
    });

    // Convert saved image metadata
    const existingImage =
      toImageValue(item);

    setOriginalImage(existingImage);
    setImageValue(existingImage);

    setImageBusy(false);

    // Reset uploader when switching items
    setUploaderVersion(
      (current) => current + 1,
    );

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  }

  // ======================================
  // CANCEL EDITING
  // ======================================

  function cancelEditing() {
    if (actionBusy || imageBusy) {
      return;
    }

    resetForm();

    setError("");
    setSuccess("");
  }

  // ======================================
  // DELETE MENU ITEM
  // ======================================

  async function handleDelete(
    itemId: string,
  ) {
    if (
      actionBusy ||
      imageBusy ||
      !isOwner ||
      !menuLoaded
    ) {
      return;
    }

    if (
      !window.confirm(
        "Delete this menu item?",
      )
    ) {
      return;
    }

    try {
      setBusyItemId(itemId);
      setError("");
      setSuccess("");

      await deleteOwnerMenuItem(
        restaurantId,
        itemId,
      );

      setItems((current) =>
        current.filter(
          (item) => item._id !== itemId,
        ),
      );

      // Reset form if deleted item
      // is currently being edited
      if (editingId === itemId) {
        resetForm();
      }

      setSuccess(
        "Menu item deleted successfully!",
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Delete failed",
      );
    } finally {
      setBusyItemId(null);
    }
  }

  // ======================================
  // TOGGLE MENU ITEM AVAILABILITY
  // ======================================

  async function toggleAvailability(
    item: OwnerMenuItem,
  ) {
    if (
      actionBusy ||
      imageBusy ||
      !isOwner ||
      !menuLoaded
    ) {
      return;
    }

    try {
      setBusyItemId(item._id);
      setError("");
      setSuccess("");

      // Send only availability field
      const updated =
        await updateOwnerMenuItem(
          restaurantId,
          item._id,
          {
            isAvailable: !item.isAvailable,
          },
        );

      setItems((current) =>
        current.map((existing) =>
          existing._id === updated._id
            ? updated
            : existing,
        ),
      );

      // Synchronize edit form if necessary
      if (editingId === updated._id) {
        setForm((current) => ({
          ...current,
          isAvailable: updated.isAvailable,
        }));
      }

      setSuccess(
        "Item availability updated successfully!",
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to update availability",
      );
    } finally {
      setBusyItemId(null);
    }
  }

  // ======================================
  // AUTHENTICATION LOADING
  // ======================================

  if (authLoading || !isOwner) {
    return (
      <main className="p-8 text-center text-gray-700">
        Checking restaurant access...
      </main>
    );
  }

  // ======================================
  // MENU LOADING
  // ======================================

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="text-center">

          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-orange-500 border-t-transparent" />

          <p className="text-gray-600">
            Loading restaurant menu...
          </p>

        </div>
      </main>
    );
  }

  // ======================================
  // MENU LOAD FAILURE
  // ======================================

  if (!menuLoaded) {
    return (
      <main className="min-h-screen bg-gray-50 px-4 py-8">
        <div className="mx-auto max-w-6xl">

          <Link
            href="/owner/dashboard"
            className="text-sm font-medium text-orange-600"
          >
            ← Back to Dashboard
          </Link>

          <div
            role="alert"
            className="mt-6 rounded-lg bg-red-50 p-4 text-red-700"
          >
            {error || "Unable to load menu."}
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
      <div className="mx-auto max-w-6xl">

        {/* Back Button */}

        <Link
          href="/owner/dashboard"
          className="text-sm font-medium text-orange-600"
        >
          ← Back to Dashboard
        </Link>

        {/* Page Header */}

        <h1 className="mt-5 text-3xl font-bold text-gray-900">
          Menu Management
        </h1>

        <Link
          href={`/owner/restaurants/${restaurantId}/settings`}
          className="mt-4 inline-block rounded-lg bg-orange-500 px-5 py-3 font-semibold text-white hover:bg-orange-600"
        >
          Edit Restaurant Details
        </Link>

        <p className="mt-2 text-gray-600">
          Add, edit, and manage restaurant
          menu items.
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

        {/* ======================================
            MENU ITEM FORM
        ====================================== */}

        <section className="mt-8 rounded-xl bg-white p-6 shadow-sm">

          <h2 className="text-xl font-semibold text-gray-900">
            {editingId
              ? "Edit Menu Item"
              : "Add Menu Item"}
          </h2>

          <form
            onSubmit={handleSubmit}
            className="mt-5 grid gap-4 md:grid-cols-2"
          >

            {/* Menu Information */}

            {(
              [
                ["name", "Item Name"],
                ["category", "Category"],
                ["description", "Description"],
              ] as const
            ).map(([field, label]) => (
              <label
                key={field}
                className={`block text-sm font-medium text-gray-700 ${
                  field === "description"
                    ? "md:col-span-2"
                    : ""
                }`}
              >
                {label}

                <input
                  required
                  disabled={actionBusy}
                  value={form[field]}
                  onChange={(event) =>
                    updateField(
                      field,
                      event.target.value,
                    )
                  }
                  className="mt-1 w-full rounded-lg border border-gray-300 bg-white p-3 text-gray-900 disabled:opacity-50"
                />
              </label>
            ))}

            {/* Price */}

            <label className="block text-sm font-medium text-gray-700">
              Price (₹)

              <input
                required
                type="number"
                min="0"
                step="0.01"
                disabled={actionBusy}
                value={
                  Number.isNaN(form.price)
                    ? ""
                    : form.price
                }
                onChange={(event) =>
                  updateField(
                    "price",
                    event.target.valueAsNumber,
                  )
                }
                className="mt-1 w-full rounded-lg border border-gray-300 bg-white p-3 text-gray-900 disabled:opacity-50"
              />
            </label>

            {/* Availability */}

            <label className="flex items-center gap-3 text-sm text-gray-700">

              <input
                type="checkbox"
                disabled={actionBusy}
                checked={form.isAvailable}
                onChange={(event) =>
                  updateField(
                    "isAvailable",
                    event.target.checked,
                  )
                }
                className="h-4 w-4 accent-orange-500"
              />

              Available for ordering

            </label>

            {/* ======================================
                FOOD ITEM IMAGE
            ====================================== */}

            <section className="space-y-4 border-t border-gray-100 pt-5 md:col-span-2">

              <h3 className="text-lg font-semibold text-gray-900">
                Food Item Image
              </h3>

              <p className="text-sm text-gray-500">
                Upload a food image or provide
                an external image URL.
              </p>

              <ImageUploader
                key={uploaderVersion}
                category="menu-item"
                label="Food Item Image"
                value={imageValue}
                onChange={handleImageChange}
                onBusyChange={setImageBusy}
                disabled={actionBusy}
              />

              {imageBusy && (
                <p className="rounded-lg bg-orange-50 p-3 text-sm text-orange-700">
                  Please complete or cancel
                  the pending image selection
                  before continuing.
                </p>
              )}

            </section>

            {/* ======================================
                FORM ACTIONS
            ====================================== */}

            <div className="flex flex-wrap gap-3 border-t border-gray-100 pt-5 md:col-span-2">

              <button
                type="submit"
                disabled={
                  actionBusy ||
                  imageBusy ||
                  !imageValue.url.trim()
                }
                className="rounded-lg bg-orange-500 px-5 py-3 font-semibold text-white hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving
                  ? "Saving..."
                  : imageBusy
                    ? "Image Upload Pending..."
                    : editingId
                      ? "Update Item"
                      : "Add Item"}
              </button>

              {editingId && (
                <button
                  type="button"
                  disabled={
                    actionBusy || imageBusy
                  }
                  onClick={cancelEditing}
                  className="rounded-lg border border-gray-300 px-5 py-3 text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                >
                  Cancel
                </button>
              )}

            </div>

          </form>
        </section>

        {/* ======================================
            RESTAURANT MENU LIST
        ====================================== */}

        <section className="mt-8">

          <h2 className="text-xl font-semibold text-gray-900">
            Restaurant Menu ({items.length})
          </h2>

          {/* Empty Menu */}

          {items.length === 0 ? (
            <div className="mt-5 rounded-xl bg-white p-8 text-center shadow-sm">

              <p className="font-medium text-gray-700">
                No menu items available.
              </p>

              <p className="mt-2 text-sm text-gray-500">
                Add your first food item
                using the form above.
              </p>

            </div>
          ) : (
            <div className="mt-5 grid gap-4 md:grid-cols-2">

              {items.map((item) => (
                <article
                  key={item._id}
                  className="rounded-xl bg-white p-5 shadow-sm"
                >

                  <div className="flex gap-4">

                    {/* Food Image */}

                    <img
                      src={item.image}
                      alt={item.name}
                      loading="lazy"
                      className="h-24 w-24 rounded-lg object-cover"
                    />

                    {/* Food Information */}

                    <div className="flex-1">

                      <h3 className="font-semibold text-gray-900">
                        {item.name}
                      </h3>

                      <p className="text-sm text-gray-500">
                        {item.category}
                      </p>

                      <p className="mt-2 font-bold text-orange-600">
                        ₹{item.price.toFixed(2)}
                      </p>

                      <p
                        className={`mt-1 text-sm font-medium ${
                          item.isAvailable
                            ? "text-green-600"
                            : "text-red-600"
                        }`}
                      >
                        {item.isAvailable
                          ? "Available"
                          : "Unavailable"}
                      </p>

                    </div>

                  </div>

                  {/* Item Actions */}

                  <div className="mt-4 flex flex-wrap gap-3">

                    {/* Edit */}

                    <button
                      type="button"
                      disabled={
                        actionBusy || imageBusy
                      }
                      onClick={() =>
                        startEditing(item)
                      }
                      className="rounded-lg border border-blue-500 bg-blue-50 px-4 py-2 font-medium text-blue-700 transition hover:bg-blue-100 disabled:opacity-50"
                    >
                      Edit
                    </button>

                    {/* Toggle Availability */}

                    <button
                      type="button"
                      disabled={
                        actionBusy || imageBusy
                      }
                      onClick={() =>
                        toggleAvailability(item)
                      }
                      className="rounded-lg border border-blue-500 bg-blue-50 px-4 py-2 font-medium text-blue-700 transition hover:bg-blue-100 disabled:opacity-50"
                    >
                      {busyItemId === item._id
                        ? "Processing..."
                        : item.isAvailable
                          ? "Mark Unavailable"
                          : "Mark Available"}
                    </button>

                    {/* Delete */}

                    <button
                      type="button"
                      disabled={
                        actionBusy || imageBusy
                      }
                      onClick={() =>
                        handleDelete(item._id)
                      }
                      className="rounded-lg bg-red-50 px-4 py-2 text-red-600 hover:bg-red-100 disabled:opacity-50"
                    >
                      Delete
                    </button>

                  </div>

                </article>
              ))}

            </div>
          )}

        </section>
      </div>
    </main>
  );
}
