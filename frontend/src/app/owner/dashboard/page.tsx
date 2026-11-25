"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { useAuth } from "@/context/AuthContext";
import OwnerDashboardHome from "@/components/owner/OwnerDashboardHome";

export default function OwnerDashboard() {
  const router = useRouter();

  const { user, authLoading } = useAuth();

  const isOwner = user?.role === "restaurant_owner";

  // Debug authentication state
  useEffect(() => {
    console.log("Dashboard Auth:", {
      authLoading,
      isLoggedIn: Boolean(user),
      role: user?.role,
      isOwner,
    });
  }, [user, authLoading, isOwner]);

  // Authentication and authorization
  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      router.replace("/login");
      return;
    }

    if (!isOwner) {
      router.replace("/");
    }
  }, [authLoading, user, isOwner, router]);

  // Authentication loading
  if (authLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-orange-500 border-t-transparent" />

          <p className="font-medium text-gray-600">
            Checking authentication...
          </p>
        </div>
      </main>
    );
  }

  // User is not logged in
  if (!user) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-gray-50">
        <p className="font-medium text-gray-600">
          Please log in. Redirecting to login...
        </p>
      </main>
    );
  }

  // User is not a restaurant owner
  if (!isOwner) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-gray-50">
        <p className="font-medium text-red-600">
          Access denied. Restaurant owner account required.
        </p>
      </main>
    );
  }

  // Render owner dashboard
  return <OwnerDashboardHome />;
}