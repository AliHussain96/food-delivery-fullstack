
const API_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"
).replace(/\/$/, "");

export interface OwnerRestaurant {
  _id: string;
  name: string;
  cuisine: string;
  rating: number;
  deliveryTime: string;
  image: string;
  description: string;
  totalReviews: number;
  ownerId?: string;
  city?: string;
  area?: string;
  deliveryAreas: string[];
}

interface RestaurantsResponse {
  success: boolean;
  message?: string;
  data?: OwnerRestaurant[];
}

export async function getMyRestaurants(
  signal?: AbortSignal
): Promise<OwnerRestaurant[]> {
  const response = await fetch(
    `${API_URL}/api/owner/restaurants`,
    {
      method: "GET",
      credentials: "include",
      cache: "no-store",
      signal,
    }
  );

  const result: RestaurantsResponse = await response.json();

  if (!response.ok || !result.success) {
    throw new Error(
      result.message || "Unable to fetch your restaurants"
    );
  }

  if (!Array.isArray(result.data)) {
    throw new Error("Invalid restaurant response");
  }

  return result.data;
}


export interface UpdateRestaurantPayload {
  name: string;
  cuisine: string;
  description: string;
  image: string;
  deliveryTime: string;
  city: string;
  area: string;
  deliveryAreas: string[];
}

export async function getMyRestaurantById(
  restaurantId: string
): Promise<OwnerRestaurant> {
  const response = await fetch(
    `${API_URL}/api/owner/restaurants/${restaurantId}`,
    {
      credentials: "include",
      cache: "no-store",
    }
  );

  const result: {
    success: boolean;
    message?: string;
    data?: OwnerRestaurant;
  } = await response.json();

  if (!response.ok || !result.success || !result.data) {
    throw new Error(
      result.message || "Unable to fetch restaurant"
    );
  }

  return result.data;
}

export async function updateMyRestaurant(
  restaurantId: string,
  payload: UpdateRestaurantPayload
): Promise<OwnerRestaurant> {
  const response = await fetch(
    `${API_URL}/api/owner/restaurants/${restaurantId}`,
    {
      method: "PATCH",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    }
  );

  const result: {
    success: boolean;
    message?: string;
    data?: OwnerRestaurant;
  } = await response.json();

  if (!response.ok || !result.success || !result.data) {
    throw new Error(
      result.message || "Unable to update restaurant"
    );
  }

  return result.data;
}
