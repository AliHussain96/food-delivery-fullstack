"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { use } from "react";
import Link from "next/link";

import { useAuth } from "@/context/AuthContext";

import {
  getOwnerMenu,
  createOwnerMenuItem,
  updateOwnerMenuItem,
  deleteOwnerMenuItem,
  type OwnerMenuItem,
  type MenuItemPayload,
} from "@/services/ownerMenuService";

const emptyForm: MenuItemPayload = {
  name: "",
  description: "",
  price: 0,
  image: "",
  category: "",
  isAvailable: true,
};

interface ManageRestaurantPageProps {
  params: Promise<{
    restaurantId: string;
  }>;
}

export default function ManageRestaurantPage({
  params,
}: ManageRestaurantPageProps) {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen p-8 text-center">
          Loading restaurant management...
        </main>
      }
    >
      <ManageRestaurantContent params={params} />
    </Suspense>
  );
}

function ManageRestaurantContent({ params }: ManageRestaurantPageProps) {
  const { restaurantId } = use(params);
  const router = useRouter();
  const { user, authLoading } = useAuth();

  // const restaurantId = params.restaurantId;

  const [items, setItems] = useState<OwnerMenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<MenuItemPayload>(emptyForm);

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

    async function loadMenu() {
      try {
        setLoading(true);
        setError("");

        const data = await getOwnerMenu(restaurantId);

        if (active) setItems(data);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load menu");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadMenu();

    return () => {
      active = false;
    };
  }, [authLoading, isOwner, restaurantId]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    try {
      setSaving(true);
      setError("");

      if (editingId) {
        await updateOwnerMenuItem(restaurantId, editingId, form);
      } else {
        await createOwnerMenuItem(restaurantId, form);
      }

      const updatedItems = await getOwnerMenu(restaurantId);
      setItems(updatedItems);

      setForm({ ...emptyForm });
      setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save item");
    } finally {
      setSaving(false);
    }
  }

  function startEditing(item: OwnerMenuItem) {
    setEditingId(item._id);

    setForm({
      name: item.name,
      description: item.description,
      price: item.price,
      image: item.image,
      category: item.category,
      isAvailable: item.isAvailable,
    });

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleDelete(itemId: string) {
    if (!window.confirm("Delete this menu item?")) return;

    try {
      setError("");
      await deleteOwnerMenuItem(restaurantId, itemId);
      setItems((current) => current.filter((item) => item._id !== itemId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    }
  }

  async function toggleAvailability(item: OwnerMenuItem) {
    try {
      setError("");

      const updated = await updateOwnerMenuItem(restaurantId, item._id, {
        isAvailable: !item.isAvailable,
      });

      setItems((current) =>
        current.map((existing) =>
          existing._id === updated._id ? updated : existing,
        ),
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update availability",
      );
    }
  }

  if (authLoading || !isOwner) {
    return (
      <main className="p-8 text-center">Checking restaurant access...</main>
    );
  }

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-8">
      <div className="mx-auto max-w-6xl">
        <Link
          href="/owner/dashboard"
          className="text-sm font-medium text-orange-600"
        >
          ← Back to Dashboard
        </Link>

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
          Add, edit, and manage restaurant menu items.
        </p>

        {error && (
          <div
            role="alert"
            className="mt-6 rounded-lg bg-red-50 p-4 text-red-700"
          >
            {error}
          </div>
        )}

        <section className="mt-8 rounded-xl bg-white p-6 shadow-sm">
          <h2 className="text-xl font-semibold text-gray-900">
            {editingId ? "Edit Menu Item" : "Add Menu Item"}
          </h2>

          <form
            onSubmit={handleSubmit}
            className="mt-5 grid gap-4 md:grid-cols-2"
          >
            {(
              [
                ["name", "Item Name"],
                ["category", "Category"],
                ["image", "Image URL"],
                ["description", "Description"],
              ] as const
            ).map(([field, label]) => (
              <label
                key={field}
                className="block text-sm font-medium text-gray-700"
              >
                {label}
                <input
                  required
                  value={form[field]}
                  onChange={(e) =>
                    setForm((current) => ({
                      ...current,
                      [field]: e.target.value,
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-gray-300 p-3"
                />
              </label>
            ))}

            <label className="block text-sm font-medium text-gray-700">
              Price (₹)
              <input
                required
                type="number"
                min="0"
                step="0.01"
                value={form.price}
                onChange={(e) =>
                  setForm((current) => ({
                    ...current,
                    price: Number(e.target.value),
                  }))
                }
                className="mt-1 w-full rounded-lg border border-gray-300 p-3"
              />
            </label>

            <label className="flex items-center gap-3 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={form.isAvailable}
                onChange={(e) =>
                  setForm((current) => ({
                    ...current,
                    isAvailable: e.target.checked,
                  }))
                }
              />
              Available for ordering
            </label>

            <div className="flex gap-3 md:col-span-2">
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-orange-500 px-5 py-3 font-semibold text-white disabled:opacity-50"
              >
                {saving ? "Saving..." : editingId ? "Update Item" : "Add Item"}
              </button>

              {editingId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(null);
                    setForm({ ...emptyForm });
                  }}
                  className="rounded-lg border px-5 py-3"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        </section>

        <section className="mt-8">
          <h2 className="text-xl font-semibold text-gray-900">
            Restaurant Menu ({items.length})
          </h2>

          {loading ? (
            <p className="mt-5">Loading menu...</p>
          ) : (
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              {items.map((item) => (
                <article
                  key={item._id}
                  className="rounded-xl bg-white p-5 shadow-sm"
                >
                  <div className="flex gap-4">
                    <img
                      src={item.image}
                      alt={item.name}
                      className="h-24 w-24 rounded-lg object-cover"
                    />

                    <div className="flex-1">
                      <h3 className="font-semibold text-gray-900">
                        {item.name}
                      </h3>

                      <p className="text-sm text-gray-500">{item.category}</p>

                      <p className="mt-2 font-bold text-orange-600">
                        ₹{item.price.toFixed(2)}
                      </p>

                      <p className="mt-1 text-sm">
                        {item.isAvailable ? "Available" : "Unavailable"}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-3">
                    <button
                      onClick={() => startEditing(item)}
                      className="rounded-lg border border-blue-500 bg-blue-50 px-4 py-2 font-medium text-blue-700 transition hover:bg-blue-100"
                    >
                      Edit
                    </button>

                    <button
                      onClick={() => toggleAvailability(item)}
                      className="rounded-lg border border-blue-500 bg-blue-50 px-4 py-2 font-medium text-blue-700 transition hover:bg-blue-100"
                    >
                      {item.isAvailable ? "Mark Unavailable" : "Mark Available"}
                    </button>

                    <button
                      onClick={() => handleDelete(item._id)}
                      className="rounded-lg bg-red-50 px-4 py-2 text-red-600"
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
