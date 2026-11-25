
import { Response } from "express";
import mongoose from "mongoose";

import Restaurant from "../models/Restaurant";
import { AuthRequest } from "../middleware/authMiddleware";

// GET /api/owner/restaurants
export async function getMyRestaurants(
  req: AuthRequest,
  res: Response
): Promise<void> {
  try {
    if (!req.userId || !mongoose.isValidObjectId(req.userId)) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });
      return;
    }

    const restaurants = await Restaurant.find({
      ownerId: new mongoose.Types.ObjectId(req.userId),
    }).lean();

    res.status(200).json({
      success: true,
      count: restaurants.length,
      data: restaurants,
    });
  } catch (error) {
    console.error("Get owner restaurants error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to fetch your restaurants",
    });
  }
}

// GET /api/owner/restaurants/:restaurantId
export async function getMyRestaurantById(
  req: AuthRequest,
  res: Response
): Promise<void> {
  try {
    if (!req.userId || !mongoose.isValidObjectId(req.userId)) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });
      return;
    }

    const restaurantId = req.params.restaurantId;

    if (
      typeof restaurantId !== "string" ||
      !mongoose.isValidObjectId(restaurantId)
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid restaurant ID",
      });
      return;
    }

    const restaurant = await Restaurant.findOne({
      _id: restaurantId,
      ownerId: req.userId,
    }).lean();

    if (!restaurant) {
      res.status(404).json({
        success: false,
        message: "Restaurant not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: restaurant,
    });
  } catch (error) {
    console.error("Get owner restaurant error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to fetch restaurant",
    });
  }
}


const EDITABLE_FIELDS = [
  "name",
  "cuisine",
  "description",
  "image",
  "deliveryTime",
  "city",
  "area",
] as const;

// PATCH /api/owner/restaurants/:restaurantId
export async function updateMyRestaurant(
  req: AuthRequest,
  res: Response
): Promise<void> {
  try {
    const { restaurantId } = req.params;

    if (
      typeof restaurantId !== "string" ||
      !mongoose.isValidObjectId(restaurantId)
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid restaurant ID",
      });
      return;
    }

    const body = req.body;

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      res.status(400).json({
        success: false,
        message: "Invalid request body",
      });
      return;
    }

    const updates: Record<string, unknown> = {};

    for (const field of EDITABLE_FIELDS) {
      if (!(field in body)) continue;

      const value = body[field];

      if (typeof value !== "string") {
        res.status(400).json({
          success: false,
          message: `Invalid ${field}`,
        });
        return;
      }

      const trimmed = value.trim();

      if (
        !trimmed &&
        field !== "city" &&
        field !== "area"
      ) {
        res.status(400).json({
          success: false,
          message: `${field} cannot be empty`,
        });
        return;
      }

      updates[field] = trimmed;
    }

    if ("deliveryAreas" in body) {
      if (
        !Array.isArray(body.deliveryAreas) ||
        !body.deliveryAreas.every(
          (area: unknown) =>
            typeof area === "string" &&
            area.trim().length > 0
        )
      ) {
        res.status(400).json({
          success: false,
          message: "Invalid delivery areas",
        });
        return;
      }

      updates.deliveryAreas = [
        ...new Set(
          (body.deliveryAreas as string[]).map(
            (area) => area.trim()
          )
        ),
      ];
    }

    if (Object.keys(updates).length === 0) {
      res.status(400).json({
        success: false,
        message: "No valid fields provided",
      });
      return;
    }

    if (!req.userId) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });
      return;
    }

    const restaurant = await Restaurant.findOneAndUpdate(
      {
        _id: restaurantId,
        ownerId: req.userId,
      },
      { $set: updates },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!restaurant) {
      res.status(404).json({
        success: false,
        message: "Restaurant not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Restaurant updated successfully",
      data: restaurant,
    });
  } catch (error) {
    console.error("Update restaurant error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to update restaurant",
    });
  }
}

// POST /api/owner/restaurants
export async function createOwnerRestaurant(
  req: AuthRequest,
  res: Response
): Promise<void> {
  try {
    // Validate authenticated owner
    if (!req.userId || !mongoose.isValidObjectId(req.userId)) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });
      return;
    }

    const body = req.body;

    // Validate request body
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      res.status(400).json({
        success: false,
        message: "Invalid request body",
      });
      return;
    }

    const requiredFields = [
      "name",
      "cuisine",
      "description",
      "image",
      "deliveryTime",
      "city",
      "area",
    ] as const;

    const restaurantData: Record<string, string> = {};

    // Validate restaurant fields
    for (const field of requiredFields) {
      const value = body[field];

      if (typeof value !== "string" || !value.trim()) {
        res.status(400).json({
          success: false,
          message: `${field} is required`,
        });
        return;
      }

      restaurantData[field] = value.trim();
    }

    // Validate delivery areas
    if (
      !Array.isArray(body.deliveryAreas) ||
      body.deliveryAreas.length === 0 ||
      !body.deliveryAreas.every(
        (area: unknown) =>
          typeof area === "string" && area.trim().length > 0
      )
    ) {
      res.status(400).json({
        success: false,
        message: "At least one valid delivery area is required",
      });
      return;
    }

    const deliveryAreas = [
      ...new Set(
        (body.deliveryAreas as string[]).map((area) =>
          area.trim()
        )
      ),
    ];

    // Create restaurant
    const restaurant = await Restaurant.create({
      ...restaurantData,

      deliveryAreas,

      ownerId: new mongoose.Types.ObjectId(req.userId),

      rating: 0,
      totalReviews: 0,
    });

    res.status(201).json({
      success: true,
      message: "Restaurant created successfully",
      data: restaurant,
    });
  } catch (error) {
    console.error("Create restaurant error:", error);

    if (error instanceof mongoose.Error.ValidationError) {
      res.status(400).json({
        success: false,
        message: error.message,
      });
      return;
    }

    res.status(500).json({
      success: false,
      message: "Unable to create restaurant",
    });
  }
}
