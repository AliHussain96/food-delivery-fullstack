import mongoose, { Schema, Document } from "mongoose";

export interface IRestaurant extends Document {
  name: string;
  cuisine: string;
  rating: number;
  deliveryTime: string;
  image: string;
  // imagePublicId?: string;
  imageId?: mongoose.Types.ObjectId;
  imagePublicId?: string;
  description: string;
  totalReviews: number;
  ownerId?: mongoose.Types.ObjectId;

  city?: string;
  area?: string;
  deliveryAreas: string[];
}

const restaurantSchema = new Schema<IRestaurant>(
  {
    name: {
      type: String,
      required: [true, "Restaurant name is required"],
      trim: true,
    },

    cuisine: {
      type: String,
      required: [true, "Cuisine is required"],
      trim: true,
    },

    rating: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },

    totalReviews: {
      type: Number,
      default: 0,
      min: 0,
    },

    deliveryTime: {
      type: String,
      required: true,
    },

    image: {
      type: String,
      required: true,
    },

    imagePublicId: {
      type: String,
      trim: true,
    },

    imageId: {
      type: Schema.Types.ObjectId,
      ref: "UploadedImage",
    },

    description: {
      type: String,
      required: true,
    },

    city: {
      type: String,
      trim: true,
    },

    area: {
      type: String,
      trim: true,
    },

    deliveryAreas: {
      type: [String],
      default: [],
    },

    ownerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      index: true,
    },
  },
  {
    timestamps: true,
  },
);

// Existing location index
restaurantSchema.index({
  city: 1,
  deliveryAreas: 1,
});

// Step 35: Restaurant search indexes
restaurantSchema.index({
  name: 1,
});

restaurantSchema.index({
  cuisine: 1,
  rating: -1,
});

restaurantSchema.index({
  rating: -1,
  _id: 1,
});

// Step 36: Image reference lookup indexes

restaurantSchema.index({
  imageId: 1,
});

restaurantSchema.index({
  imagePublicId: 1,
});

restaurantSchema.index({
  image: 1,
});

restaurantSchema.index({
  ownerId: 1,
  createdAt: -1,
});

const Restaurant =
  mongoose.models.Restaurant ||
  mongoose.model<IRestaurant>("Restaurant", restaurantSchema);

export default Restaurant;
