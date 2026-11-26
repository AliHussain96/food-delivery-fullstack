import { Request, Response } from "express";
import mongoose, { type PipelineStage } from "mongoose";

import Restaurant from "../models/Restaurant";
import MenuItem from "../models/MenuItem";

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

// Escape special characters in search input
function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Read string query parameters safely
function getQueryString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

// Read optional numeric query parameters
function getQueryNumber(value: unknown): number | undefined {
  if (value === undefined) {
    return undefined;
  }

  if (typeof value !== "string" || value.trim() === "") {
    return NaN;
  }

  return Number(value);
}

// Supported sorting options
const sortOptions: Record<string, Record<string, 1 | -1>> = {
  rating_desc: {
    rating: -1,
    _id: 1,
  },

  rating_asc: {
    rating: 1,
    _id: 1,
  },

  name_asc: {
    name: 1,
    _id: 1,
  },

  name_desc: {
    name: -1,
    _id: 1,
  },

  price_asc: {
    hasAvailableMenu: -1,
    startingPrice: 1,
    _id: 1,
  },

  price_desc: {
    hasAvailableMenu: -1,
    startingPrice: -1,
    _id: 1,
  },

  newest: {
    createdAt: -1,
    _id: 1,
  },

  delivery_asc: {
    hasDeliveryMinutes: -1,
    deliveryMinutes: 1,
    _id: 1,
  },
};

// GET: Retrieve restaurants with advanced filters
export async function getRestaurants(
  req: Request,
  res: Response,
): Promise<void> {
  try {
    // Read query parameters
    const search = getQueryString(req.query.search);

    const cuisine = getQueryString(req.query.cuisine);

    const city = getQueryString(req.query.city);

    const area = getQueryString(req.query.area);

    const sort = getQueryString(req.query.sort) || "rating_desc";

    const minRating = getQueryNumber(req.query.minRating);

    const minPrice = getQueryNumber(req.query.minPrice);

    const maxPrice = getQueryNumber(req.query.maxPrice);

    // Pagination is optional for compatibility
    const usePagination =
      req.query.page !== undefined || req.query.limit !== undefined;

    const page = getQueryNumber(req.query.page) ?? 1;

    const limit = getQueryNumber(req.query.limit) ?? 12;

    // Validate text query parameters
    const textParameters = [
      req.query.search,
      req.query.cuisine,
      req.query.city,
      req.query.area,
      req.query.sort,
    ];

    if (
      textParameters.some(
        (value) => value !== undefined && typeof value !== "string",
      )
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid search parameters",
      });
      return;
    }

    // Validate search length
    if (
      search.length > 100 ||
      cuisine.length > 100 ||
      city.length > 100 ||
      area.length > 100
    ) {
      res.status(400).json({
        success: false,
        message: "Search parameters must not exceed 100 characters",
      });
      return;
    }

    // Preserve existing location validation
    if (area && !city) {
      res.status(400).json({
        success: false,
        message: "City is required when filtering by area",
      });
      return;
    }

    // Validate rating
    if (
      minRating !== undefined &&
      (!Number.isFinite(minRating) || minRating < 0 || minRating > 5)
    ) {
      res.status(400).json({
        success: false,
        message: "Minimum rating must be between 0 and 5",
      });
      return;
    }

    // Validate minimum price
    if (
      minPrice !== undefined &&
      (!Number.isFinite(minPrice) || minPrice < 0)
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid minimum price",
      });
      return;
    }

    // Validate maximum price
    if (
      maxPrice !== undefined &&
      (!Number.isFinite(maxPrice) || maxPrice < 0)
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid maximum price",
      });
      return;
    }

    // Validate price range
    if (
      minPrice !== undefined &&
      maxPrice !== undefined &&
      minPrice > maxPrice
    ) {
      res.status(400).json({
        success: false,
        message: "Minimum price cannot exceed maximum price",
      });
      return;
    }

    // Validate pagination
    if (
      !Number.isSafeInteger(page) ||
      page < 1 ||
      page > 10000 ||
      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      limit > 100
    ) {
      res.status(400).json({
        success: false,
        message: "Page must be between 1 and 10000 and limit between 1 and 100",
      });
      return;
    }

    // Validate sorting
    if (!Object.prototype.hasOwnProperty.call(sortOptions, sort)) {
      res.status(400).json({
        success: false,
        message: "Invalid sorting option",
      });
      return;
    }

    // Restaurant filters
    const restaurantFilter: Record<string, unknown> = {};

    // Filter by city
    if (city) {
      restaurantFilter.city = new RegExp(`^${escapeRegex(city)}$`, "i");
    }

    // Filter by delivery area
    if (area) {
      restaurantFilter.deliveryAreas = new RegExp(
        `^${escapeRegex(area)}$`,
        "i",
      );
    }

    // Filter by cuisine
    if (cuisine && cuisine !== "all") {
      restaurantFilter.cuisine = new RegExp(`^${escapeRegex(cuisine)}$`, "i");
    }

    // Filter by minimum rating
    if (minRating !== undefined) {
      restaurantFilter.rating = {
        $gte: minRating,
      };
    }

    // Build safe search expression
    const searchRegex = search ? new RegExp(escapeRegex(search), "i") : null;

    // Determine whether a price filter is active
    const hasPriceFilter = minPrice !== undefined || maxPrice !== undefined;

    // Menu item price conditions
    const priceConditions: Record<string, number> = {};

    if (minPrice !== undefined) {
      priceConditions.$gte = minPrice;
    }

    if (maxPrice !== undefined) {
      priceConditions.$lte = maxPrice;
    }

    // Build menu matching conditions
    const matchingMenuFilter: Record<string, unknown> = {
      isAvailable: true,
    };

    if (hasPriceFilter) {
      matchingMenuFilter.price = priceConditions;
    }

    // Match food name, category or description
    if (searchRegex) {
      matchingMenuFilter.$or = [
        { name: searchRegex },
        { category: searchRegex },
        { description: searchRegex },
      ];
    }

    // Main aggregation pipeline
    const pipeline: PipelineStage[] = [
      // Apply restaurant filters first
      {
        $match: restaurantFilter,
      },

      // Calculate available menu statistics
      {
        $lookup: {
          from: MenuItem.collection.name,

          localField: "_id",

          foreignField: "restaurantId",

          pipeline: [
            {
              $match: {
                isAvailable: true,
              },
            },
            {
              $group: {
                _id: null,

                startingPrice: {
                  $min: "$price",
                },

                maximumPrice: {
                  $max: "$price",
                },

                availableMenuItems: {
                  $sum: 1,
                },
              },
            },
          ],

          as: "menuStats",
        },
      },

      // Add calculated menu fields
      {
        $addFields: {
          startingPrice: {
            $ifNull: [
              {
                $arrayElemAt: ["$menuStats.startingPrice", 0],
              },
              null,
            ],
          },

          maximumPrice: {
            $ifNull: [
              {
                $arrayElemAt: ["$menuStats.maximumPrice", 0],
              },
              null,
            ],
          },

          availableMenuItems: {
            $ifNull: [
              {
                $arrayElemAt: ["$menuStats.availableMenuItems", 0],
              },
              0,
            ],
          },

          hasAvailableMenu: {
            $gt: [{ $size: "$menuStats" }, 0],
          },
        },
      },
    ];

    // Search available menu items
    if (searchRegex || hasPriceFilter) {
      pipeline.push({
        $lookup: {
          from: MenuItem.collection.name,

          localField: "_id",

          foreignField: "restaurantId",

          pipeline: [
            {
              $match: matchingMenuFilter,
            },

            // Only existence is required
            {
              $limit: 1,
            },

            {
              $project: {
                _id: 1,
              },
            },
          ],

          as: "matchingMenuItems",
        },
      });
    }

    // Search restaurant details and menu items
    if (searchRegex) {
      const restaurantSearchConditions = [
        { name: searchRegex },
        { cuisine: searchRegex },
        { description: searchRegex },
      ];

      if (hasPriceFilter) {
        // Check for available items in the price range
        // when the restaurant itself matches the search.
        pipeline.push({
          $lookup: {
            from: MenuItem.collection.name,

            localField: "_id",

            foreignField: "restaurantId",

            pipeline: [
              {
                $match: {
                  isAvailable: true,
                  price: priceConditions,
                },
              },
              {
                $limit: 1,
              },
              {
                $project: {
                  _id: 1,
                },
              },
            ],

            as: "priceMatchingItems",
          },
        });

        pipeline.push({
          $match: {
            $or: [
              {
                "matchingMenuItems.0": {
                  $exists: true,
                },
              },
              {
                $and: [
                  {
                    $or: restaurantSearchConditions,
                  },
                  {
                    "priceMatchingItems.0": {
                      $exists: true,
                    },
                  },
                ],
              },
            ],
          },
        });
      } else {
        pipeline.push({
          $match: {
            $or: [
              ...restaurantSearchConditions,
              {
                "matchingMenuItems.0": {
                  $exists: true,
                },
              },
            ],
          },
        });
      }
    } else if (hasPriceFilter) {
      // Price filtering without search text
      pipeline.push({
        $match: {
          "matchingMenuItems.0": {
            $exists: true,
          },
        },
      });
    }

    // Preserve existing fastest delivery sorting
    if (sort === "delivery_asc") {
      pipeline.push(
        {
          $addFields: {
            deliveryTimeMatch: {
              $regexFind: {
                input: {
                  $ifNull: ["$deliveryTime", ""],
                },
                regex: /\d+/,
              },
            },
          },
        },
        {
          $addFields: {
            deliveryMinutes: {
              $convert: {
                input: "$deliveryTimeMatch.match",
                to: "double",
                onError: null,
                onNull: null,
              },
            },
          },
        },
        {
          $addFields: {
            hasDeliveryMinutes: {
              $ne: ["$deliveryMinutes", null],
            },
          },
        },
      );
    }

    // Remove internal aggregation fields
    pipeline.push({
      $project: {
        menuStats: 0,
        matchingMenuItems: 0,
        priceMatchingItems: 0,
      },
    });

    // Sorting
    const dataPipeline: PipelineStage.FacetPipelineStage[] = [
      {
        $sort: sortOptions[sort],
      },
    ];

    // Pagination
    if (usePagination) {
      dataPipeline.push(
        {
          $skip: (page - 1) * limit,
        },
        {
          $limit: limit,
        },
      );
    }

    // Remove internal sorting field
    dataPipeline.push({
      $project: {
        hasAvailableMenu: 0,
        deliveryTimeMatch: 0,
        deliveryMinutes: 0,
        hasDeliveryMinutes: 0,
      },
    });

    // Preserve unpaginated API consumers
    if (!usePagination) {
      pipeline.push(
        {
          $sort: sortOptions[sort],
        },
        {
          $project: {
            hasAvailableMenu: 0,
          },
        },
      );

      const restaurants = await Restaurant.aggregate(pipeline).option({
        maxTimeMS: 10000,
      });

      res.status(200).json({
        success: true,
        count: restaurants.length,
        data: restaurants,
      });

      return;
    }

    // Return paginated results and total count
    pipeline.push({
      $facet: {
        data: dataPipeline,

        metadata: [
          {
            $count: "total",
          },
        ],
      },
    });

    const results = await Restaurant.aggregate(pipeline).option({
      maxTimeMS: 10000,
    });

    const restaurants = results[0]?.data ?? [];

    const total = results[0]?.metadata?.[0]?.total ?? 0;

    const totalPages = Math.ceil(total / limit);

    res.status(200).json({
      success: true,

      count: restaurants.length,

      data: restaurants,

      pagination: {
        total,
        page,
        limit,
        totalPages,

        hasNextPage: page < totalPages,

        hasPreviousPage: page > 1 && totalPages > 0,
      },
    });
  } catch (error) {
    console.error("Get restaurants error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch restaurants",
    });
  }
}

// GET: Retrieve restaurant by ID
export async function getRestaurantById(
  req: Request<{ id: string }>,
  res: Response,
): Promise<void> {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      res.status(400).json({
        success: false,
        message: "Invalid restaurant ID",
      });
      return;
    }

    const restaurant = await Restaurant.findById(id);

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
    res.status(500).json({
      success: false,
      message: "Failed to fetch restaurant",
    });
  }
}

// POST: Create a new restaurant
// POST: Create a new restaurant
export async function createRestaurant(
  req: Request,
  res: Response,
): Promise<void> {
  try {
    const userId =
      (req as AuthRequest).userId;

    if (!userId) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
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
      "cuisine",
      "rating",
      "deliveryTime",
      "description",
      "totalReviews",
      "ownerId",
      "city",
      "area",
      "deliveryAreas",
    ];

    const data: Record<string, unknown> = {};

    for (const field of allowedFields) {
      if (
        Object.prototype.hasOwnProperty.call(
          body,
          field,
        )
      ) {
        data[field] = body[field];
      }
    }

    const restaurant =
      await createWithImage(
        Restaurant,
        "restaurants",
        userId,
        body,
        data,
      );

    res.status(201).json({
      success: true,
      message: "Restaurant created successfully",
      data: restaurant,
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
      "Create restaurant error:",
      error,
    );

    res.status(500).json({
      success: false,
      message: "Failed to create restaurant",
    });
  }
}

// PATCH: Update restaurant details
export async function updateRestaurant(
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
        message: "Invalid restaurant ID",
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
      "cuisine",
      "deliveryTime",
      "description",
      "city",
      "area",
      "deliveryAreas",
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

    const restaurant =
      await updateWithImage(
        Restaurant,
        "restaurants",
        userId,
        { _id: id },
        body,
        updates,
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
      "Update restaurant error:",
      error,
    );

    res.status(500).json({
      success: false,
      message: "Failed to update restaurant",
    });
  }
}

// DELETE: Remove a restaurant
export async function deleteRestaurant(
  req: Request<{ id: string }>,
  res: Response,
): Promise<void> {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      res.status(400).json({
        success: false,
        message: "Invalid restaurant ID",
      });

      return;
    }

    const restaurant =
      await deleteWithImage(
        Restaurant,
        "restaurants",
        { _id: id },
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
      message: "Restaurant deleted successfully",
    });
  } catch (error) {
    console.error(
      "Delete restaurant error:",
      error,
    );

    res.status(500).json({
      success: false,
      message: "Failed to delete restaurant",
    });
  }
}
