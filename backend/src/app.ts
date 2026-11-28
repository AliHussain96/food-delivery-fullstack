import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";

// ======================================
// SECURITY CONFIGURATION
// ======================================

import { corsOptions } from "./config/corsConfig";

// ======================================
// SECURITY MIDDLEWARE
// ======================================

import { securityMiddleware } from "./middleware/securityMiddleware";
import { generalApiLimiter } from "./middleware/rateLimitMiddleware";
import { preventNoSqlInjection } from "./middleware/noSqlInjectionMiddleware";
import { csrfProtection } from "./middleware/csrfMiddleware";

// ======================================
// LOGGING AND ERROR MIDDLEWARE
// ======================================

import { requestLogger } from "./middleware/requestLogger";
import { errorHandler } from "./middleware/errorMiddleware";
import { notFoundHandler } from "./middleware/notFoundMiddleware";

// ======================================
// API ROUTES
// ======================================

import menuRoutes from "./routes/menuRoutes";
import restaurantRoutes from "./routes/restaurantRoutes";
import orderRoutes from "./routes/orderRoutes";
import authRoutes from "./routes/authRoutes";
import adminRoutes from "./routes/adminRoutes";
import profileRoutes from "./routes/profileRoutes";
import addressRoutes from "./routes/addressRoutes";
import analyticsRoutes from "./routes/analyticsRoutes";
import reviewRoutes from "./routes/reviewRoutes";
import favoriteRoutes from "./routes/favoriteRoutes";
import deliveryRoutes from "./routes/deliveryRoutes";
import paymentRoutes from "./routes/paymentRoutes";
import ownerRestaurantRoutes from "./routes/ownerRestaurantRoutes";
import notificationRoutes from "./routes/notificationRoutes";
import uploadRoutes from "./routes/uploadRoutes";

import {
  handleRazorpayWebhook,
} from "./controllers/paymentWebhookController";

import {
  compressionMiddleware,
} from "./middleware/compressionMiddleware";

// ======================================
// INITIALIZE EXPRESS APPLICATION
// ======================================

const app = express();

app.disable("x-powered-by");

// ======================================
// REQUEST LOGGING
// ======================================

app.use(requestLogger);

// ======================================
// HTTP SECURITY AND CORS
// ======================================

app.use(securityMiddleware);

app.use(cors(corsOptions));

app.use(compressionMiddleware);

// ======================================
// RAZORPAY WEBHOOK
// ======================================

// Preserve raw body for signature verification.
// Must remain before CSRF and JSON parsing.

app.post(
  "/api/payments/webhook",
  express.raw({
    type: "application/json",
    limit: "100kb",
  }),
  handleRazorpayWebhook,
);

// ======================================
// RATE LIMITING
// ======================================

app.use("/api", generalApiLimiter);

// ======================================
// CSRF PROTECTION
// ======================================

app.use("/api", csrfProtection);

// ======================================
// REQUEST BODY PARSING
// ======================================

app.use(
  express.json({
    limit: "100kb",
    strict: true,
  }),
);

app.use(cookieParser());

// ======================================
// NOSQL INJECTION PROTECTION
// ======================================

app.use("/api", preventNoSqlInjection);

// ======================================
// HOME ROUTE
// ======================================

app.get("/", (_req, res) => {
  res.status(200).json({
    success: true,
    message:
      "FoodNest Backend API is running successfully",
  });
});

// ======================================
// HEALTH CHECK
// ======================================

app.get("/api/health", (_req, res) => {
  res.status(200).json({
    success: true,
    status: "healthy",
  });
});

// ======================================
// API ROUTES
// ======================================

app.use("/api/restaurants", restaurantRoutes);

app.use("/api/menu", menuRoutes);

// Restaurant-specific menu endpoints
app.use("/api", menuRoutes);

app.use("/api/orders", orderRoutes);

app.use("/api/auth", authRoutes);

app.use("/api/admin", adminRoutes);

app.use("/api/profile", profileRoutes);

app.use("/api/addresses", addressRoutes);

app.use("/api/analytics", analyticsRoutes);

app.use("/api/reviews", reviewRoutes);

app.use("/api/favorites", favoriteRoutes);

app.use("/api/delivery", deliveryRoutes);

app.use("/api/payments", paymentRoutes);

app.use("/api/owner", ownerRestaurantRoutes);

app.use("/api/notifications", notificationRoutes);

app.use("/api/uploads", uploadRoutes);

// ======================================
// UNKNOWN ROUTE HANDLER
// ======================================

app.use(notFoundHandler);

// ======================================
// GLOBAL ERROR HANDLER
// ======================================

// Must remain after all routes and middleware.

app.use(errorHandler);

// ======================================
// EXPORT EXPRESS APPLICATION
// ======================================

export default app;
