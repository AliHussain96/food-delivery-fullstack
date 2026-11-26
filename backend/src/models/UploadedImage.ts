import mongoose, {
  Schema,
  Document,
  type Model,
} from "mongoose";

export type ImageCategory =
  | "restaurants"
  | "menu-items";

export type ImageStatus =
  | "pending"
  | "attached"
  | "detached"
  | "deleting";

export interface IUploadedImage extends Document {
  uploadedBy: mongoose.Types.ObjectId;
  publicId: string;
  url: string;
  category: ImageCategory;
  status: ImageStatus;

  width: number;
  height: number;
  format: string;
  bytes: number;

  attachedTo?: mongoose.Types.ObjectId;
  detachedAt?: Date;

  // Cleanup metadata
  cleanupToken?: string;
  cleanupLeaseUntil?: Date;
  cleanupAttempts: number;
  cleanupError?: string;

  createdAt: Date;
  updatedAt: Date;
}

const uploadedImageSchema =
  new Schema<IUploadedImage>(
    {
      uploadedBy: {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true,
        index: true,
      },

      publicId: {
        type: String,
        required: true,
        unique: true,
        trim: true,
      },

      url: {
        type: String,
        required: true,
      },

      category: {
        type: String,
        enum: [
          "restaurants",
          "menu-items",
        ],
        required: true,
      },

      status: {
        type: String,
        enum: [
          "pending",
          "attached",
          "detached",
          "deleting",
        ],
        default: "pending",
      },

      width: {
        type: Number,
        required: true,
        min: 1,
      },

      height: {
        type: Number,
        required: true,
        min: 1,
      },

      format: {
        type: String,
        required: true,
      },

      bytes: {
        type: Number,
        required: true,
        min: 1,
      },

      attachedTo: {
        type: Schema.Types.ObjectId,
      },

      detachedAt: {
        type: Date,
      },

      // ==================================
      // CLEANUP METADATA
      // ==================================

      cleanupToken: {
        type: String,
      },

      cleanupLeaseUntil: {
        type: Date,
      },

      cleanupAttempts: {
        type: Number,
        default: 0,
        min: 0,
      },

      cleanupError: {
        type: String,
      },
    },
    {
      timestamps: true,
    },
  );

// Existing indexes

uploadedImageSchema.index({
  uploadedBy: 1,
  status: 1,
});

uploadedImageSchema.index({
  status: 1,
  createdAt: 1,
});

uploadedImageSchema.index({
  status: 1,
  detachedAt: 1,
});

uploadedImageSchema.index({
  category: 1,
  attachedTo: 1,
});

// Step 36: Cleanup retry index

uploadedImageSchema.index({
  status: 1,
  cleanupLeaseUntil: 1,
});

const UploadedImage: Model<IUploadedImage> =
  mongoose.models.UploadedImage ||
  mongoose.model<IUploadedImage>(
    "UploadedImage",
    uploadedImageSchema,
  );

export default UploadedImage;
