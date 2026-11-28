
import "../setup/env";

import {
  createServer,
  type Server as HttpServer,
} from "node:http";

import mongoose from "mongoose";

import {
  connectTestDB,
  disconnectTestDB,
} from "../setup/database";

// ======================================
// E2E CONFIGURATION
// ======================================

const PORT = 5100;

process.env.NODE_ENV = "test";
process.env.PORT = String(PORT);

process.env.FRONTEND_URL =
  "http://localhost:3100";

process.env.FOOD_TAX_RATE = "0";

process.env.IMAGE_CLEANUP_ENABLED =
  "false";

process.env.IMAGE_CLEANUP_DRY_RUN =
  "true";

// ======================================
// SERVER STATE
// ======================================

let httpServer: HttpServer | undefined;

let closeSocketServer:
  | (() => Promise<void>)
  | undefined;

let shuttingDown = false;

// ======================================
// GRACEFUL SHUTDOWN
// ======================================

async function shutdown(
  exitCode = 0,
): Promise<void> {
  if (shuttingDown) return;

  shuttingDown = true;

  console.log(
    "Shutting down FoodNest E2E server...",
  );

  try {
    if (closeSocketServer) {
      await closeSocketServer();
    }

    if (httpServer?.listening) {
      httpServer.closeAllConnections();

      await new Promise<void>(
        (resolve, reject) => {
          httpServer!.close((error) => {
            if (error) {
              reject(error);
              return;
            }

            resolve();
          });
        },
      );
    }
  } catch (error) {
    console.error(
      "E2E server shutdown failed:",
      error,
    );

    exitCode = 1;
  } finally {
    try {
      await disconnectTestDB();
    } catch (error) {
      console.error(
        "E2E database cleanup failed:",
        error,
      );

      exitCode = 1;
    }

    process.exit(exitCode);
  }
}

process.once("SIGINT", () => {
  void shutdown();
});

process.once("SIGTERM", () => {
  void shutdown();
});

// ======================================
// START E2E SERVER
// ======================================

async function startE2EServer():
  Promise<void> {
  try {
    await connectTestDB();

    if (
      process.env.NODE_ENV !== "test" ||
      mongoose.connection.name !==
        "foodnest_test" ||
      mongoose.connection.readyState !== 1
    ) {
      throw new Error(
        "Unsafe E2E database configuration",
      );
    }

    const { default: app } =
      await import("../../src/app");

    const { validateJwtConfig } =
      await import(
        "../../src/config/jwtConfig"
      );

    const { validateCookieConfig } =
      await import(
        "../../src/config/cookieConfig"
      );

    const { validateCorsConfig } =
      await import(
        "../../src/config/corsConfig"
      );

    const { configureCloudinary } =
      await import(
        "../../src/config/cloudinary"
      );

    const {
      initializeSocket,
      getIO,
    } = await import(
      "../../src/socket/socketServer"
    );

    const { seedE2EUsers } =
      await import("./seed");

    // Validate security configuration.

    validateJwtConfig();
    validateCookieConfig();
    validateCorsConfig();

    configureCloudinary();

    // Initialize database indexes.

    await Promise.all(
      Object.values(mongoose.models).map(
        (model) => model.init(),
      ),
    );

    // Seed authentication test accounts.

    await seedE2EUsers();

    // Initialize HTTP and Socket.IO.

    httpServer = createServer(app);

    initializeSocket(httpServer);

    const io = getIO();

    closeSocketServer = async () => {
      await new Promise<void>((resolve) => {
        io.close(() => resolve());
      });
    };

    // Start the isolated backend.

    await new Promise<void>(
      (resolve, reject) => {
        httpServer!.once("error", reject);

        httpServer!.listen(
          PORT,
          "127.0.0.1",
          () => {
            httpServer!.removeListener(
              "error",
              reject,
            );

            resolve();
          },
        );
      },
    );

    console.log(
      "======================================",
    );

    console.log(
      "FoodNest E2E Backend Started",
    );

    console.log(
      `Backend: http://localhost:${PORT}`,
    );

    console.log(
      "Frontend: http://localhost:3100",
    );

    console.log(
      `Database: ${mongoose.connection.name}`,
    );

    console.log(
      "Authentication seed: Completed",
    );

    console.log("Socket.IO: Enabled");

    console.log("Image Cleanup: Disabled");

    console.log(
      "======================================",
    );
  } catch (error) {
    console.error(
      "Unable to start E2E backend:",
      error,
    );

    await shutdown(1);
  }
}

void startE2EServer();
