import "dotenv/config";

import { createServer } from "http";

import app from "./app";
import connectDB from "./config/db";

import {
  initializeSocket,
} from "./socket/socketServer";

const PORT = Number(process.env.PORT) || 5000;

async function startServer(): Promise<void> {
  try {
    // Connect to MongoDB first
    await connectDB();

    // Create HTTP server using Express
    const httpServer = createServer(app);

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
