import { Router } from "express";

import MenuItem from "../models/MenuItem";

import {
  getRestaurantMenu,
  createMenuItem,
  updateMenuItem,
  deleteMenuItem,
} from "../controllers/menuController";

import {
  protect,
  adminOnly,
} from "../middleware/authMiddleware";

import {
  requireTrustedOrigin,
} from "../middleware/requireTrustedOrigin";

import {
  validateRequest,
} from "../middleware/validateRequest";

import {
  idParamsSchema,
  restaurantIdParamsSchema,
} from "../validators/paramSchemas";

import {
  createMenuItemSchema,
  updateMenuItemSchema,
} from "../validators/menuSchemas";

const router = Router();

// ======================================
// PUBLIC: GET ALL MENU ITEMS
// ======================================

router.get("/", async (_req, res) => {
  try {
    const items = await MenuItem.find();

    res.status(200).json({
      success: true,

      count: items.length,

      data: items,
    });
  } catch (error) {
    console.error(
      "Fetch menu error:",
      error,
    );

    res.status(500).json({
      success: false,

      message:
        "Failed to fetch menu items",
    });
  }
});

// ======================================
// PUBLIC: GET RESTAURANT MENU
// ======================================

router.get(
  "/restaurants/:restaurantId/menu",

  validateRequest({
    params: restaurantIdParamsSchema,
  }),

  getRestaurantMenu,
);

// ======================================
// ADMIN: CREATE MENU ITEM
// ======================================

router.post(
  "/restaurants/:restaurantId/menu",

  protect,

  adminOnly,

  requireTrustedOrigin,

  validateRequest({
    params: restaurantIdParamsSchema,

    body: createMenuItemSchema,
  }),

  createMenuItem,
);

// ======================================
// ADMIN: UPDATE MENU ITEM
// ======================================

router.patch(
  "/menu/:id",

  protect,

  adminOnly,

  requireTrustedOrigin,

  validateRequest({
    params: idParamsSchema,

    body: updateMenuItemSchema,
  }),

  updateMenuItem,
);

// ======================================
// ADMIN: DELETE MENU ITEM
// ======================================

router.delete(
  "/menu/:id",

  protect,

  adminOnly,

  requireTrustedOrigin,

  validateRequest({
    params: idParamsSchema,
  }),

  deleteMenuItem,
);

export default router;
