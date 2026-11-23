import { Suspense } from "react";
import RestaurantSettingsPageContent from "./RestaurantSettingsPageContent";

export default function RestaurantSettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen p-8 text-center text-gray-700">
          Loading restaurant settings...
        </div>
      }
    >
      <RestaurantSettingsPageContent />
    </Suspense>
  );
}