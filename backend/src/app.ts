import menuRoutes from "./routes/menuRoutes";
import express from "express";
import cors from "cors";
import restaurantRoutes from "./routes/restaurantRoutes";
import orderRoutes from "./routes/orderRoutes";
import cookieParser from "cookie-parser";
import authRoutes from "./routes/authRoutes";
import adminRoutes from "./routes/adminRoutes";
import profileRoutes from "./routes/profileRoutes";
import addressRoutes from "./routes/addressRoutes";
import analyticsRoutes from "./routes/analyticsRoutes";
import reviewRoutes from "./routes/reviewRoutes";
import favoriteRoutes from "./routes/favoriteRoutes";
import deliveryRoutes from "./routes/deliveryRoutes";
import paymentRoutes from "./routes/paymentRoutes";

import {
  handleRazorpayWebhook,
} from "./controllers/paymentWebhookController";

import ownerRestaurantRoutes from "./routes/ownerRestaurantRoutes";
import notificationRoutes from "./routes/notificationRoutes";

// Step 36: Image upload routes
import uploadRoutes from "./routes/uploadRoutes";

const app = express();

app.use(
  cors({
    origin:
      process.env.FRONTEND_URL ||
      "http://localhost:3000",

    credentials: true,
  }),
);

// Razorpay webhook must remain before express.json()
app.post(
  "/api/payments/webhook",
  express.raw({
    type: "application/json",
  }),
  handleRazorpayWebhook,
);

app.use(express.json());
app.use(cookieParser());

// Home route
app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message:
      "FoodNest Backend API is running successfully",
  });
});

// Health route
app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    status: "healthy",
  });
});

// Restaurant and menu APIs
app.use("/api/restaurants", restaurantRoutes);
app.use("/api/menu", menuRoutes);

// Restaurant-specific menu endpoints
app.use("/api", menuRoutes);

// Orders and authentication
app.use("/api/orders", orderRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);

// Customer profile and saved addresses
app.use("/api/profile", profileRoutes);
app.use("/api/addresses", addressRoutes);

// Analytics
app.use("/api/analytics", analyticsRoutes);

// Reviews
app.use("/api/reviews", reviewRoutes);

// Favorites
app.use("/api/favorites", favoriteRoutes);

// Delivery partner
app.use("/api/delivery", deliveryRoutes);

// Razorpay payments
app.use("/api/payments", paymentRoutes);

// Restaurant owner dashboard
app.use("/api/owner", ownerRestaurantRoutes);

// Notifications
app.use("/api/notifications", notificationRoutes);

// Step 36: Image uploads
app.use("/api/uploads", uploadRoutes);

export default app;
