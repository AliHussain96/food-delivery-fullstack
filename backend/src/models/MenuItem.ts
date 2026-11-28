import mongoose, { Schema, Document } from "mongoose";

export interface IMenuItem extends Document {
  restaurantId: mongoose.Types.ObjectId;
  name: string;
  description: string;
  price: number;
  image: string;
  imagePublicId?: string;
  category: string;
  isAvailable: boolean;
  // imagePublicId?: string;
  imageId?: mongoose.Types.ObjectId;
}

const menuItemSchema = new Schema<IMenuItem>(
  {
    restaurantId: {
      type: Schema.Types.ObjectId,
      ref: "Restaurant",
      required: true,
    },

    name: {
      type: String,
      required: true,
      trim: true,
    },

    description: {
      type: String,
      required: true,
    },

    price: {
      type: Number,
      required: true,
      min: 0,
    },

    image: {
      type: String,
      required: true,
    },

    // Step 36: Cloudinary image identifier
    imagePublicId: {
      type: String,
      trim: true,
      index: true,
    },

    imageId: {
      type: Schema.Types.ObjectId,
      ref: "UploadedImage",
    },

    category: {
      type: String,
      required: true,
    },

    isAvailable: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  },
);

// Existing restaurant index
menuItemSchema.index({
  restaurantId: 1,
});

// Step 35: Available menu item price filtering
menuItemSchema.index({
  restaurantId: 1,
  isAvailable: 1,
  price: 1,
});

// Step 36: Image reference lookup indexes

menuItemSchema.index({
  imageId: 1,
});

menuItemSchema.index({
  image: 1,
});

// Restaurant menu listing and sorting
menuItemSchema.index({
  restaurantId: 1,
  category: 1,
  name: 1,
});

const MenuItem = mongoose.model<IMenuItem>("MenuItem", menuItemSchema);

export default MenuItem;
