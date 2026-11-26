import "dotenv/config";

import {
  createServer,
} from "http";

import app from "./app";

import connectDB from "./config/db";

import {
  configureCloudinary,
} from "./config/cloudinary";

import {
  initializeSocket,
} from "./socket/socketServer";

import {
  startImageCleanupScheduler,
} from "./jobs/imageCleanupScheduler";

const PORT =
  Number(process.env.PORT) || 5000;

// ======================================
// START FOODNEST SERVER
// ======================================

async function startServer(): Promise<void> {
  try {
    // Initialize Cloudinary
    configureCloudinary();

    console.log(
      "Cloudinary configuration initialized",
    );

    // Connect to MongoDB
    await connectDB();

    // Create HTTP server
    const httpServer =
      createServer(app);

    // Initialize Socket.IO
    initializeSocket(httpServer);

    // Start HTTP and Socket.IO server
    httpServer.listen(PORT, () => {
      console.log(
        `FoodNest server running at http://localhost:${PORT}`,
      );

      console.log(
        "Real-time communication is enabled",
      );

      console.log(
        "Image upload APIs are enabled",
      );

      // Start image cleanup only after
      // MongoDB and HTTP server are ready.
      startImageCleanupScheduler();
    });
  } catch (error) {
    console.error(
      "Unable to start FoodNest server:",
      error,
    );

    process.exit(1);
  }
}

startServer();
