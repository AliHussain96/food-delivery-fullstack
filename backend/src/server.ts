import "dotenv/config";

import { createServer } from "http";

import app from "./app";

import connectDB from "./config/db";

import logger from "./config/logger";

import {
  configureCloudinary,
} from "./config/cloudinary";

// ======================================
// SECURITY CONFIGURATION
// ======================================

import {
  validateJwtConfig,
} from "./config/jwtConfig";

import {
  validateCookieConfig,
} from "./config/cookieConfig";

import {
  validateCorsConfig,
  getAllowedOrigins,
} from "./config/corsConfig";

// ======================================
// SOCKET.IO
// ======================================

import {
  initializeSocket,
} from "./socket/socketServer";

// ======================================
// BACKGROUND JOBS
// ======================================

import {
  startImageCleanupScheduler,
} from "./jobs/imageCleanupScheduler";

const PORT =
  Number(process.env.PORT) || 5000;

// ======================================
// SERVER STARTUP ERROR HANDLER
// ======================================

function handleStartupError(error: unknown): void {
  logger.fatal(
    {
      errorName:
        error instanceof Error
          ? error.name
          : "UnknownError",

      errorCode:
        typeof error === "object" &&
        error !== null &&
        "code" in error
          ? error.code
          : undefined,
    },
    "Unable to start FoodNest server",
  );

  process.exitCode = 1;
  process.exit(1);
}

// ======================================
// START FOODNEST SERVER
// ======================================

async function startServer(): Promise<void> {
  try {
    // Validate security configuration

    validateJwtConfig();

    validateCookieConfig();

    validateCorsConfig();

    logger.info("JWT configuration validated");

    logger.info(
      "Authentication cookie configuration validated",
    );

    logger.info("CORS configuration validated");

    logger.info(
      {
        origins: getAllowedOrigins(),
      },
      "Trusted frontend origins",
    );

    // Initialize Cloudinary

    configureCloudinary();

    logger.info(
      "Cloudinary configuration initialized",
    );

    // Connect to MongoDB

    await connectDB();

    logger.info("MongoDB connection initialized");

    // Create HTTP server

    const httpServer = createServer(app);

    // Initialize Socket.IO

    initializeSocket(httpServer);

    // Handle HTTP server errors

    httpServer.on("error", handleStartupError);

    // Start HTTP server

    httpServer.listen(PORT, () => {
      logger.info(
        {
          port: PORT,
          environment:
            process.env.NODE_ENV || "development",
        },
        "FoodNest server started successfully",
      );

      logger.info(
        "Real-time communication is enabled",
      );

      logger.info("Image upload APIs are enabled");

      logger.info(
        "Global CSRF protection is enabled",
      );

      logger.info(
        "Centralized error handling is enabled",
      );

      logger.info(
        "HTTP request logging is enabled",
      );

      // Start image cleanup scheduler

      try {
        startImageCleanupScheduler();

        logger.info(
          "Image cleanup scheduler initialized",
        );
      } catch (error) {
        handleStartupError(error);
      }
    });
  } catch (error) {
    handleStartupError(error);
  }
}

void startServer();
