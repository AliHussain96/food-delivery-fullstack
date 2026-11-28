import { Router } from "express";

// ======================================
// AUTHENTICATION AND AUTHORIZATION
// ======================================

import {
  protect,
  restaurantOwnerOnly,
} from "../middleware/authMiddleware";

import {
  requireTrustedOrigin,
} from "../middleware/requireTrustedOrigin";

import {
  validateRequest,
} from "../middleware/validateRequest";

// ======================================
// PARAMETER VALIDATION
// ======================================

import {
  restaurantIdParamsSchema,
  ownerMenuParamsSchema,
  orderIdParamsSchema,
} from "../validators/paramSchemas";

// ======================================
// GENERAL REQUEST VALIDATION
// ======================================

import {
  emptyQuerySchema,
} from "../validators/requestSchemas";

// ======================================
// RESTAURANT VALIDATION
// ======================================

import {
  createOwnerRestaurantSchema,
  updateOwnerRestaurantSchema,
} from "../validators/restaurantSchemas";

// ======================================
// MENU VALIDATION
// ======================================

import {
  createMenuItemSchema,
  updateMenuItemSchema,
} from "../validators/menuSchemas";

// ======================================
// ORDER VALIDATION
// ======================================

import {
  updateOwnerOrderStatusSchema,
} from "../validators/orderSchemas";

// ======================================
// DELIVERY VALIDATION
// ======================================

import {
  assignDeliveryPartnerSchema,
} from "../validators/deliverySchemas";

// ======================================
// RESTAURANT CONTROLLERS
// ======================================

import {
  getMyRestaurants,
  getMyRestaurantById,
  updateMyRestaurant,
  createOwnerRestaurant,
} from "../controllers/ownerRestaurantController";

// ======================================
// MENU CONTROLLERS
// ======================================

import {
  getOwnerMenu,
  createOwnerMenuItem,
  updateOwnerMenuItem,
  deleteOwnerMenuItem,
} from "../controllers/ownerMenuController";

// ======================================
// ORDER CONTROLLERS
// ======================================

import {
  getOwnerOrders,
  getOwnerOrderStats,
  getOwnerOrderById,
  updateOwnerOrderStatus,
} from "../controllers/ownerOrderController";

// ======================================
// ANALYTICS CONTROLLER
// ======================================

import {
  getOwnerAnalytics,
} from "../controllers/ownerAnalyticsController";

// ======================================
// DELIVERY ASSIGNMENT CONTROLLERS
// ======================================

import {
  getDeliveryPartners,
  assignDeliveryPartner,
} from "../controllers/deliveryAssignmentController";

const router = Router();

// ======================================
// GLOBAL OWNER PROTECTION
// ======================================

router.use(
  protect,
  restaurantOwnerOnly,
);

// ======================================
// OWNER RESTAURANT ROUTES
// ======================================

router.get(
  "/restaurants",

  getMyRestaurants,
);

router.post(
  "/restaurants",

  requireTrustedOrigin,

  validateRequest({
    body: createOwnerRestaurantSchema,
  }),

  createOwnerRestaurant,
);

router.get<{ restaurantId: string }>(
  "/restaurants/:restaurantId",

  validateRequest({
    params: restaurantIdParamsSchema,
  }),

  getMyRestaurantById,
);

router.patch<{ restaurantId: string }>(
  "/restaurants/:restaurantId",

  requireTrustedOrigin,

  validateRequest({
    params: restaurantIdParamsSchema,
    body: updateOwnerRestaurantSchema,
  }),

  updateMyRestaurant,
);

// ======================================
// OWNER MENU ROUTES
// ======================================

router.get<{ restaurantId: string }>(
  "/restaurants/:restaurantId/menu",

  validateRequest({
    params: restaurantIdParamsSchema,
  }),

  getOwnerMenu,
);

router.post<{ restaurantId: string }>(
  "/restaurants/:restaurantId/menu",

  requireTrustedOrigin,

  validateRequest({
    params: restaurantIdParamsSchema,
    body: createMenuItemSchema,
  }),

  createOwnerMenuItem,
);

router.patch<{
  restaurantId: string;
  itemId: string;
}>(
  "/restaurants/:restaurantId/menu/:itemId",

  requireTrustedOrigin,

  validateRequest({
    params: ownerMenuParamsSchema,
    body: updateMenuItemSchema,
  }),

  updateOwnerMenuItem,
);

router.delete<{
  restaurantId: string;
  itemId: string;
}>(
  "/restaurants/:restaurantId/menu/:itemId",

  requireTrustedOrigin,

  validateRequest({
    params: ownerMenuParamsSchema,
  }),

  deleteOwnerMenuItem,
);

// ======================================
// OWNER ORDER MANAGEMENT
// ======================================

router.get(
  "/orders",

  getOwnerOrders,
);

router.get(
  "/orders/stats",

  getOwnerOrderStats,
);

router.get<{ orderId: string }>(
  "/orders/:orderId",

  validateRequest({
    params: orderIdParamsSchema,
  }),

  getOwnerOrderById,
);

// ======================================
// UPDATE OWNER ORDER STATUS
// ======================================

router.patch<{ orderId: string }>(
  "/orders/:orderId/status",

  requireTrustedOrigin,

  validateRequest({
    params: orderIdParamsSchema,
    body: updateOwnerOrderStatusSchema,
  }),

  updateOwnerOrderStatus,
);

// ======================================
// DELIVERY PARTNER MANAGEMENT
// ======================================

router.get(
  "/delivery-partners",

  getDeliveryPartners,
);

router.patch<{ orderId: string }>(
  "/orders/:orderId/assign",

  requireTrustedOrigin,

  validateRequest({
    params: orderIdParamsSchema,
    body: assignDeliveryPartnerSchema,
  }),

  assignDeliveryPartner,
);

// ======================================
// OWNER ANALYTICS
// ======================================

router.get(
  "/analytics",

  validateRequest({
    query: emptyQuerySchema,
  }),

  getOwnerAnalytics,
);

export default router;
