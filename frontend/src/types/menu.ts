export interface MenuItem {
  _id: string;
  restaurantId: string;
  name: string;
  description: string;
  price: number;
  image: string;
  category: string;
  isAvailable: boolean;

  // Step 36: Managed image fields
  imageId?: string;
  imagePublicId?: string;
}
