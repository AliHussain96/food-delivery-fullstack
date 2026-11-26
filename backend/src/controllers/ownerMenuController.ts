import { Response } from "express";
import mongoose from "mongoose";

import MenuItem from "../models/MenuItem";
import Restaurant from "../models/Restaurant";

import {
  AuthRequest,
} from "../middleware/authMiddleware";

import {
  createWithImage,
  updateWithImage,
  deleteWithImage,
} from "../services/imageCrudService";

import {
  ImageAttachmentError,
} from "../services/imageAttachmentService";

function validId(
  value: unknown,
): value is string {
  return (
    typeof value === "string" &&
    mongoose.isValidObjectId(value)
  );
}

async function ownsRestaurant(
  restaurantId: string,
  ownerId: string,
): Promise<boolean> {
  const restaurant =
    await Restaurant.exists({
      _id: restaurantId,
      ownerId,
    });

  return Boolean(restaurant);
}

function validateMenuFields(
  body: any,
  partial = false,
) {
  const allowed = [
    "name",
    "description",
    "price",
    "category",
    "isAvailable",
  ] as const;

  const data: Record<string, unknown> = {};

  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body)
  ) {
    return null;
  }

  for (const field of allowed) {
    if (!(field in body)) {
      if (
        !partial &&
        field !== "isAvailable"
      ) {
        return null;
      }

      continue;
    }

    const value = body[field];

    if (field === "price") {
      if (
        typeof value !== "number" ||
        !Number.isFinite(value) ||
        value < 0
      ) {
        return null;
      }
    } else if (field === "isAvailable") {
      if (typeof value !== "boolean") {
        return null;
      }
    } else {
      if (
        typeof value !== "string" ||
        !value.trim()
      ) {
        return null;
      }
    }

    data[field] =
      typeof value === "string"
        ? value.trim()
        : value;
  }

  const hasImageChange =
    Object.prototype.hasOwnProperty.call(
      body,
      "image",
    ) ||
    Object.prototype.hasOwnProperty.call(
      body,
      "imageId",
    );

  if (
    partial &&
    Object.keys(data).length === 0 &&
    !hasImageChange
  ) {
    return null;
  }

  return data;
}

// GET /api/owner/restaurants/:restaurantId/menu
export async function getOwnerMenu(
  req: AuthRequest,
  res: Response,
): Promise<void> {
  try {
    const restaurantId =
      req.params.restaurantId;

    if (!validId(restaurantId)) {
      res.status(400).json({
        success: false,
        message: "Invalid restaurant ID",
      });

      return;
    }

    if (
      !req.userId ||
      !(await ownsRestaurant(
        restaurantId,
        req.userId,
      ))
    ) {
      res.status(404).json({
        success: false,
        message: "Restaurant not found",
      });

      return;
    }

    const items = await MenuItem.find({
      restaurantId,
    }).sort({
      category: 1,
      name: 1,
    });

    res.json({
      success: true,
      count: items.length,
      data: items,
    });
  } catch (error) {
    console.error(
      "Owner menu error:",
      error,
    );

    res.status(500).json({
      success: false,
      message: "Unable to fetch menu",
    });
  }
}

// POST /api/owner/restaurants/:restaurantId/menu
export async function createOwnerMenuItem(
  req: AuthRequest,
  res: Response,
): Promise<void> {
  try {
    const restaurantId =
      req.params.restaurantId;

    if (!validId(restaurantId)) {
      res.status(400).json({
        success: false,
        message: "Invalid restaurant ID",
      });

      return;
    }

    if (
      !req.userId ||
      !(await ownsRestaurant(
        restaurantId,
        req.userId,
      ))
    ) {
      res.status(404).json({
        success: false,
        message: "Restaurant not found",
      });

      return;
    }

    const data =
      validateMenuFields(req.body);

    if (!data) {
      res.status(400).json({
        success: false,
        message: "Invalid menu item details",
      });

      return;
    }

    const item =
      await createWithImage(
        MenuItem,
        "menu-items",
        req.userId,
        req.body,
        {
          ...data,
          restaurantId,
        },
      );

    res.status(201).json({
      success: true,
      message: "Menu item created",
      data: item,
    });
  } catch (error) {
    if (
      error instanceof ImageAttachmentError
    ) {
      res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });

      return;
    }

    if (
      error instanceof mongoose.Error.ValidationError ||
      error instanceof mongoose.Error.CastError
    ) {
      res.status(400).json({
        success: false,
        message: error.message,
      });

      return;
    }

    console.error(
      "Create owner menu error:",
      error,
    );

    res.status(500).json({
      success: false,
      message: "Unable to create menu item",
    });
  }
}

// PATCH /api/owner/restaurants/:restaurantId/menu/:itemId
export async function updateOwnerMenuItem(
  req: AuthRequest,
  res: Response,
): Promise<void> {
  try {
    const {
      restaurantId,
      itemId,
    } = req.params;

    if (
      !validId(restaurantId) ||
      !validId(itemId)
    ) {
      res.status(400).json({
        success: false,
        message:
          "Invalid restaurant or menu item ID",
      });

      return;
    }

    if (
      !req.userId ||
      !(await ownsRestaurant(
        restaurantId,
        req.userId,
      ))
    ) {
      res.status(404).json({
        success: false,
        message: "Restaurant not found",
      });

      return;
    }

    const data =
      validateMenuFields(
        req.body,
        true,
      );

    if (!data) {
      res.status(400).json({
        success: false,
        message: "Invalid update data",
      });

      return;
    }

    const item =
      await updateWithImage(
        MenuItem,
        "menu-items",
        req.userId,
        {
          _id: itemId,
          restaurantId,
        },
        req.body,
        data,
      );

    if (!item) {
      res.status(404).json({
        success: false,
        message: "Menu item not found",
      });

      return;
    }

    res.json({
      success: true,
      message: "Menu item updated",
      data: item,
    });
  } catch (error) {
    if (
      error instanceof ImageAttachmentError
    ) {
      res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });

      return;
    }

    if (
      error instanceof mongoose.Error.ValidationError ||
      error instanceof mongoose.Error.CastError
    ) {
      res.status(400).json({
        success: false,
        message: error.message,
      });

      return;
    }

    console.error(
      "Update owner menu error:",
      error,
    );

    res.status(500).json({
      success: false,
      message: "Unable to update menu item",
    });
  }
}

// DELETE /api/owner/restaurants/:restaurantId/menu/:itemId
export async function deleteOwnerMenuItem(
  req: AuthRequest,
  res: Response,
): Promise<void> {
  try {
    const {
      restaurantId,
      itemId,
    } = req.params;

    if (
      !validId(restaurantId) ||
      !validId(itemId)
    ) {
      res.status(400).json({
        success: false,
        message:
          "Invalid restaurant or menu item ID",
      });

      return;
    }

    if (
      !req.userId ||
      !(await ownsRestaurant(
        restaurantId,
        req.userId,
      ))
    ) {
      res.status(404).json({
        success: false,
        message: "Restaurant not found",
      });

      return;
    }

    const item =
      await deleteWithImage(
        MenuItem,
        "menu-items",
        {
          _id: itemId,
          restaurantId,
        },
      );

    if (!item) {
      res.status(404).json({
        success: false,
        message: "Menu item not found",
      });

      return;
    }

    res.json({
      success: true,
      message: "Menu item deleted",
    });
  } catch (error) {
    console.error(
      "Delete owner menu error:",
      error,
    );

    res.status(500).json({
      success: false,
      message: "Unable to delete menu item",
    });
  }
}
