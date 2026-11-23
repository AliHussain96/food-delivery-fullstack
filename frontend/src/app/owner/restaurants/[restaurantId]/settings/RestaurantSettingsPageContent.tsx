"use client";

import { useParams } from "next/navigation";
import RestaurantSettings from "./RestaurantSettings";

export default function RestaurantSettingsPageContent() {
  const { restaurantId } = useParams<{
    restaurantId: string;
  }>();

  return <RestaurantSettings restaurantId={restaurantId} />;
}