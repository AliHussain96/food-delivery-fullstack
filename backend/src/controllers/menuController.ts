import { Request, Response } from "express";
import mongoose from "mongoose";

import MenuItem from "../models/MenuItem";
import Restaurant from "../models/Restaurant";

import type {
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

// GET all menu items for a restaurant
export async function getRestaurantMenu(
  req: Request<{ restaurantId: string }>,
  res: Response,
): Promise<void> {
  try {
    const { restaurantId } = req.params;

    if (!mongoose.isValidObjectId(restaurantId)) {
      res.status(400).json({
        success: false,
        message: "Invalid restaurant ID",
      });

      return;
    }

    const restaurantExists =
      await Restaurant.exists({
        _id: restaurantId,
      });

    if (!restaurantExists) {
      res.status(404).json({
        success: false,
        message: "Restaurant not found",
      });

      return;
    }

    const menuItems = await MenuItem.find({
      restaurantId,
    }).sort({
      category: 1,
      name: 1,
    }).lean();

    res.status(200).json({
      success: true,
      count: menuItems.length,
      data: menuItems,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch menu items",
    });
  }
}

// POST: Create a new menu item
export async function createMenuItem(
  req: Request<{ restaurantId: string }>,
  res: Response,
): Promise<void> {
  try {
    const { restaurantId } = req.params;

    const userId =
      (req as AuthRequest).userId;

    if (!userId) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });

      return;
    }

    if (!mongoose.isValidObjectId(restaurantId)) {
      res.status(400).json({
        success: false,
        message: "Invalid restaurant ID",
      });

      return;
    }

    const restaurantExists =
      await Restaurant.exists({
        _id: restaurantId,
      });

    if (!restaurantExists) {
      res.status(404).json({
        success: false,
        message: "Restaurant not found",
      });

      return;
    }

    const body = req.body;

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid request body",
      });

      return;
    }

    const {
      name,
      description,
      price,
      category,
      isAvailable,
    } = body;

    const menuItem =
      await createWithImage(
        MenuItem,
        "menu-items",
        userId,
        body,
        {
          restaurantId,
          name,
          description,
          price,
          category,
          isAvailable,
        },
      );

    res.status(201).json({
      success: true,
      message: "Menu item created successfully",
      data: menuItem,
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
      "Create menu item error:",
      error,
    );

    res.status(500).json({
      success: false,
      message: "Failed to create menu item",
    });
  }
}

// PATCH: Update a menu item
export async function updateMenuItem(
  req: Request<{ id: string }>,
  res: Response,
): Promise<void> {
  try {
    const { id } = req.params;

    const userId =
      (req as AuthRequest).userId;

    if (!userId) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });

      return;
    }

    if (!mongoose.isValidObjectId(id)) {
      res.status(400).json({
        success: false,
        message: "Invalid menu item ID",
      });

      return;
    }

    const body = req.body;

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid request body",
      });

      return;
    }

    const allowedFields = [
      "name",
      "description",
      "price",
      "category",
      "isAvailable",
    ];

    const updates: Record<string, unknown> = {};

    for (const field of allowedFields) {
      if (
        Object.prototype.hasOwnProperty.call(
          body,
          field,
        )
      ) {
        updates[field] = body[field];
      }
    }

    const menuItem =
      await updateWithImage(
        MenuItem,
        "menu-items",
        userId,
        { _id: id },
        body,
        updates,
      );

    if (!menuItem) {
      res.status(404).json({
        success: false,
        message: "Menu item not found",
      });

      return;
    }

    res.status(200).json({
      success: true,
      message: "Menu item updated successfully",
      data: menuItem,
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
      "Update menu item error:",
      error,
    );

    res.status(500).json({
      success: false,
      message: "Failed to update menu item",
    });
  }
}

// DELETE: Remove a menu item
export async function deleteMenuItem(
  req: Request<{ id: string }>,
  res: Response,
): Promise<void> {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      res.status(400).json({
        success: false,
        message: "Invalid menu item ID",
      });

      return;
    }

    const menuItem =
      await deleteWithImage(
        MenuItem,
        "menu-items",
        { _id: id },
      );

    if (!menuItem) {
      res.status(404).json({
        success: false,
        message: "Menu item not found",
      });

      return;
    }

    res.status(200).json({
      success: true,
      message: "Menu item deleted successfully",
    });
  } catch (error) {
    console.error(
      "Delete menu item error:",
      error,
    );

    res.status(500).json({
      success: false,
      message: "Failed to delete menu item",
    });
  }
}
