"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { useAuth } from "@/context/AuthContext";

import DeliveryDashboardHome from "@/components/delivery/DeliveryDashboardHome";

export default function DeliveryDashboardPage() {
  const router = useRouter();

  const {
    user,
    authLoading,
  } = useAuth();

  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      router.replace("/login");
      return;
    }

    if (user.role !== "delivery_partner") {
      router.replace("/");
    }
  }, [user, authLoading, router]);

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-gray-500">
          Checking dashboard access...
        </p>
      </div>
    );
  }

  if (
    !user ||
    user.role !== "delivery_partner"
  ) {
    return null;
  }

  return <DeliveryDashboardHome />;
}