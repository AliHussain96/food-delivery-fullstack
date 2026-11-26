export interface Restaurant {
  _id: string;
  name: string;
  cuisine: string;
  rating: number;
  totalReviews?: number;
  deliveryTime: string;
  image: string;
  description: string;

  // Step 36: Managed image fields
  imageId?: string;
  imagePublicId?: string;

  // Step 25: Location fields
  city?: string;
  area?: string;
  deliveryAreas?: string[];

  // Step 35: Calculated menu statistics
  startingPrice?: number | null;
  maximumPrice?: number | null;
  availableMenuItems?: number;

  createdAt?: string;
  updatedAt?: string;
}
