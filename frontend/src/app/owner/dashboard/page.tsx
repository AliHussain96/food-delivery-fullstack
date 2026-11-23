"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { useAuth } from "@/context/AuthContext";
import OwnerDashboardHome from "@/components/owner/OwnerDashboardHome";

export default function OwnerDashboard() {
  const router = useRouter();
  const { user, authLoading } = useAuth();

  const isOwner = user?.role === "restaurant_owner";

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

  // Wait until authentication and authorization finish.
  if (authLoading || !user || !isOwner) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-orange-500 border-t-transparent" />

          <p className="font-medium text-gray-600">
            Checking dashboard access...
          </p>
        </div>
      </main>
    );
  }

  // Render the dashboard once, at full page width.
  return <OwnerDashboardHome />;
}