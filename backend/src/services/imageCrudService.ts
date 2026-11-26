import mongoose, {
  type Model,
  type ClientSession,
  type QueryFilter,
} from "mongoose";

import type {
  ImageCategory,
} from "../models/UploadedImage";

import {
  withImageTransaction,
  resolveImageFields,
  detachImage,
} from "./imageAttachmentService";


interface ImageRecord {
  _id: mongoose.Types.ObjectId;
  image: string;
  imageId?: mongoose.Types.ObjectId;
  imagePublicId?: string;
}

type RequestBody = Record<string, unknown>;

// Create a restaurant or menu item
export async function createWithImage<
  T extends ImageRecord,
>(
  model: Model<T>,
  category: ImageCategory,
  userId: string,
  body: RequestBody,
  data: RequestBody,
) {
  return withImageTransaction(
    async (session) => {
      const recordId =
        new mongoose.Types.ObjectId();

      const imageFields =
        await resolveImageFields({
          userId,
          category,
          recordId,
          body,
          session,
        });

      const record = new model({
        ...data,
        _id: recordId,
        ...imageFields,
      });

      await record.save({
        session,
      });

      return record;
    },
  );
}

// Update a restaurant or menu item
export async function updateWithImage<
  T extends ImageRecord,
>(
  model: Model<T>,
  category: ImageCategory,
  userId: string,
  filter: QueryFilter<T>,
  body: RequestBody,
  updates: RequestBody,
) {
  return withImageTransaction(
    async (session) => {
      const current = await model
        .findOne(filter)
        .session(session);

      if (!current) {
        return null;
      }

      // Store previous image ID
      const previousImageId = current.imageId;

      // Resolve new image information
      const imageFields =
        await resolveImageFields({
          userId,
          category,
          recordId: current._id,
          body,

          currentImage: {
            image: current.image,
            imageId: current.imageId,
            imagePublicId: current.imagePublicId,
          },

          session,
        });

      // Update existing document
      current.set(updates);

      // Update image fields
      current.set("image", imageFields.image);

      current.set(
        "imageId",
        imageFields.imageId,
      );

      current.set(
        "imagePublicId",
        imageFields.imagePublicId,
      );

      // Save document within transaction
      await current.save({
        session,
      });

      // Detach previous image if replaced
      if (
        previousImageId &&
        previousImageId.toString() !==
          imageFields.imageId?.toString()
      ) {
        await detachImage(
          previousImageId,
          category,
          current._id,
          session,
        );
      }

      return current;
    },
  );
}

// Delete a restaurant or menu item
export async function deleteWithImage<
  T extends ImageRecord,
>(
  model: Model<T>,
  category: ImageCategory,
  filter: QueryFilter<T>,
) {
  return withImageTransaction(
    async (session: ClientSession) => {
      const record =
        await model.findOneAndDelete(
          filter,
          { session },
        );

      if (!record) {
        return null;
      }

      await detachImage(
        record.imageId,
        category,
        record._id,
        session,
      );

      return record;
    },
  );
}
