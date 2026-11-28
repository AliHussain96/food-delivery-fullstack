import type { Request, Response } from "express";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";

import Restaurant, {
  type IRestaurant,
} from "../models/Restaurant";

import Favorite from "../models/Favorite";
import User from "../models/User";

import logger from "../config/logger";

import {
  AUTH_COOKIE_NAME,
} from "../config/cookieConfig";

import {
  verifyAuthToken,
} from "../utils/jwtUtils";

// ======================================
// INTERFACES
// ======================================

interface RecommendationParams {
  id: string;
}

interface RankedCandidate {
  restaurant: Pick<
    IRestaurant,
    "name" | "cuisine" | "rating" |
    "totalReviews" | "deliveryTime"
  >;
  score: number;
}

// ======================================
// NORMALIZE CUISINE
// ======================================

function normalizeCuisine(value: string): string {
  return value.trim().toLowerCase();
}

// ======================================
// EXTRACT DELIVERY TIME
// ======================================

function getDeliveryMinutes(value: string): number {
  const match = value.match(/\d+/);

  return match ? Number(match[0]) : 999;
}

// ======================================
// RESOLVE OPTIONAL AUTHENTICATION
// ======================================

async function getAuthenticatedUserId(
  token: unknown,
): Promise<string | null> {
  if (
    typeof token !== "string" ||
    !token
  ) {
    return null;
  }

  try {
    const decoded = verifyAuthToken(token);

    // Ensure the authenticated user exists.

    const user = await User.exists({
      _id: decoded.userId,
    });

    return user ? decoded.userId : null;
  } catch (error) {
    // Invalid or expired JWT:
    // Continue with general recommendations.

    if (
      error instanceof jwt.JsonWebTokenError
    ) {
      return null;
    }

    throw error;
  }
}

// ======================================
// GET RESTAURANT RECOMMENDATIONS
// ======================================

export async function getRestaurantRecommendations(
  req: Request<RecommendationParams>,
  res: Response,
): Promise<void> {
  try {
    const { id } = req.params;

    // Prevent caching of personalized responses.

    res.setHeader(
      "Cache-Control",
      "private, no-store",
    );

    // ==================================
    // VALIDATE RESTAURANT ID
    // ==================================

    if (!mongoose.isValidObjectId(id)) {
      res.status(400).json({
        success: false,
        message: "Invalid restaurant ID",
      });

      return;
    }

    // ==================================
    // FETCH CURRENT RESTAURANT
    // ==================================

    const currentRestaurant =
      await Restaurant.findById(id)
        .select("_id cuisine")
        .lean();

    if (!currentRestaurant) {
      res.status(404).json({
        success: false,
        message: "Restaurant not found",
      });

      return;
    }

    // ==================================
    // CUSTOMER CUISINE PREFERENCES
    // ==================================

    const cuisinePreferences =
      new Map<string, number>();

    const token =
      req.cookies?.[AUTH_COOKIE_NAME];

    const userId =
      await getAuthenticatedUserId(token);

    // Personalize recommendations for
    // authenticated users.

    if (userId) {
      const favorites = await Favorite.find({
        userId,
      })
        .select("restaurantId")
        .lean();

      const favoriteRestaurantIds =
        favorites.map(
          (favorite) => favorite.restaurantId,
        );

      if (favoriteRestaurantIds.length > 0) {
        const favoriteRestaurants =
          await Restaurant.find({
            _id: {
              $in: favoriteRestaurantIds,
            },
          })
            .select("cuisine")
            .lean();

        for (
          const restaurant of favoriteRestaurants
        ) {
          const cuisine = normalizeCuisine(
            restaurant.cuisine,
          );

          cuisinePreferences.set(
            cuisine,
            (cuisinePreferences.get(cuisine) ?? 0) + 1,
          );
        }
      }
    }

    // ==================================
    // NORMALIZE CURRENT CUISINE
    // ==================================

    const currentCuisine = normalizeCuisine(
      currentRestaurant.cuisine,
    );

    // ==================================
    // OPTIMIZED MONGODB CURSOR
    // ==================================

    // Exclude the currently viewed restaurant.
    // Process candidates in batches instead
    // of loading the entire collection.

    const cursor = Restaurant.find({
      _id: {
        $ne: currentRestaurant._id,
      },
    })
      .lean()
      .cursor({
        batchSize: 100,
      });

    const rankedCandidates: RankedCandidate[] = [];

    // ==================================
    // RECOMMENDATION SCORING
    // ==================================

    try {
      for await (const restaurant of cursor) {
        const cuisine = normalizeCuisine(
          restaurant.cuisine,
        );

        const rating =
          restaurant.rating ?? 0;

        const totalReviews =
          restaurant.totalReviews ?? 0;

        let score = 0;

        // 1. Similar cuisine preference

        if (cuisine === currentCuisine) {
          score += 30;
        }

        // 2. Personalized cuisine preference

        score +=
          (cuisinePreferences.get(cuisine) ?? 0) * 20;

        // 3. Higher restaurant ratings

        score += rating * 8;

        // 4. Review evidence

        score +=
          Math.min(totalReviews, 100) * 0.1;

        // 5. Faster delivery preference

        const deliveryMinutes =
          getDeliveryMinutes(
            restaurant.deliveryTime,
          );

        if (deliveryMinutes <= 30) {
          score += 5;
        } else if (deliveryMinutes <= 45) {
          score += 2;
        }

        // Add candidate with calculated score.

        rankedCandidates.push({
          restaurant,
          score,
        });

        // Sort candidates by score.

        rankedCandidates.sort((a, b) => {
          if (b.score !== a.score) {
            return b.score - a.score;
          }

          return a.restaurant.name.localeCompare(
            b.restaurant.name,
          );
        });

        // Retain only the six highest-ranked
        // restaurants to reduce memory usage.

        if (rankedCandidates.length > 6) {
          rankedCandidates.pop();
        }
      }
    } finally {
      // Always release cursor resources.

      await cursor.close();
    }

    // ==================================
    // PREPARE FINAL RECOMMENDATIONS
    // ==================================

    const ranked = rankedCandidates.map(
      ({ restaurant }) => restaurant,
    );

    // ==================================
    // RETURN RESPONSE
    // ==================================

    res.status(200).json({
      success: true,
      count: ranked.length,
      data: ranked,
    });
  } catch (error) {
    logger.error(
      {
        requestId: req.id,

        errorName:
          error instanceof Error
            ? error.name
            : "UnknownError",
      },
      "Restaurant recommendation failed",
    );

    res.status(500).json({
      success: false,
      message:
        "Unable to load restaurant recommendations",
    });
  }
}
