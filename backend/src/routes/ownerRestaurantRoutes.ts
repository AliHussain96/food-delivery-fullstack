import { Router } from "express";

import {
  protect,
  restaurantOwnerOnly,
} from "../middleware/authMiddleware";

import {
  requireTrustedOrigin,
} from "../middleware/requireTrustedOrigin";

import {
  getMyRestaurants,
  getMyRestaurantById,
  updateMyRestaurant,
  createOwnerRestaurant,
} from "../controllers/ownerRestaurantController";

import {
  getOwnerMenu,
  createOwnerMenuItem,
  updateOwnerMenuItem,
  deleteOwnerMenuItem,
} from "../controllers/ownerMenuController";

import {
  getOwnerOrders,
  getOwnerOrderStats,
  getOwnerOrderById,
  updateOwnerOrderStatus,
} from "../controllers/ownerOrderController";

import {
  getOwnerAnalytics,
} from "../controllers/ownerAnalyticsController";

import {
  getDeliveryPartners,
  assignDeliveryPartner,
} from "../controllers/deliveryAssignmentController";

const router = Router();

// Authentication and role protection
router.use(protect, restaurantOwnerOnly);

// Restaurant routes
router.get(
  "/restaurants",
  getMyRestaurants,
);

router.post(
  "/restaurants",
  requireTrustedOrigin,
  createOwnerRestaurant,
);

router.get(
  "/restaurants/:restaurantId",
  getMyRestaurantById,
);

router.patch(
  "/restaurants/:restaurantId",
  requireTrustedOrigin,
  updateMyRestaurant,
);

// Owner menu routes
router.get(
  "/restaurants/:restaurantId/menu",
  getOwnerMenu,
);

router.post(
  "/restaurants/:restaurantId/menu",
  requireTrustedOrigin,
  createOwnerMenuItem,
);

router.patch(
  "/restaurants/:restaurantId/menu/:itemId",
  requireTrustedOrigin,
  updateOwnerMenuItem,
);

router.delete(
  "/restaurants/:restaurantId/menu/:itemId",
  requireTrustedOrigin,
  deleteOwnerMenuItem,
);

// Owner order management
router.get("/orders", getOwnerOrders);

router.get(
  "/orders/stats",
  getOwnerOrderStats,
);

router.get(
  "/orders/:orderId",
  getOwnerOrderById,
);

router.patch(
  "/orders/:orderId/status",
  requireTrustedOrigin,
  updateOwnerOrderStatus,
);

// Delivery partner management
router.get(
  "/delivery-partners",
  getDeliveryPartners,
);

router.patch(
  "/orders/:orderId/assign",
  requireTrustedOrigin,
  assignDeliveryPartner,
);

// Owner analytics
router.get(
  "/analytics",
  getOwnerAnalytics,
);

export default router;
