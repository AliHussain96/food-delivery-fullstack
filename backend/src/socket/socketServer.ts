import { Server as HTTPServer } from "http";
import { Server, Socket } from "socket.io";
import { parseCookie } from "cookie";
import jwt, { JwtPayload } from "jsonwebtoken";
import mongoose from "mongoose";

import User, { type UserRole } from "../models/User";

interface SocketUser {
  userId: string;
  role: UserRole;
  expiresAt: number;
}

let io: Server | null = null;

// Generate a private room for each user
export function getUserRoom(userId: string): string {
  return `user:${userId}`;
}

// Initialize Socket.IO
export function initializeSocket(
  httpServer: HTTPServer,
): Server {
  if (io) {
    return io;
  }

  const frontendURL =
    process.env.FRONTEND_URL ||
    "http://localhost:3000";

  io = new Server(httpServer, {
    cors: {
      origin: frontendURL,
      credentials: true,
      methods: ["GET", "POST"],
    },

    // Validate origin for socket connections
    allowRequest: (req, callback) => {
      const origin = req.headers.origin;

      callback(null, origin === frontendURL);
    },
  });

  // Socket authentication middleware
  io.use(async (socket, next) => {
    try {
      const cookieHeader =
        socket.handshake.headers.cookie;

      if (!cookieHeader) {
        return next(
          new Error("Authentication required"),
        );
      }

      const cookies = parseCookie(cookieHeader);

      const token = cookies.foodnest_token;

      if (!token) {
        return next(
          new Error("Authentication token missing"),
        );
      }

      const secret = process.env.JWT_SECRET;

      if (!secret) {
        return next(
          new Error("Authentication unavailable"),
        );
      }

      const decoded = jwt.verify(
        token,
        secret,
      ) as JwtPayload;

      if (
        typeof decoded.userId !== "string" ||
        !mongoose.isValidObjectId(decoded.userId) ||
        typeof decoded.exp !== "number"
      ) {
        return next(
          new Error("Invalid authentication token"),
        );
      }

      const user = await User.findById(
        decoded.userId,
      ).select("_id role");

      if (!user) {
        return next(
          new Error("User not found"),
        );
      }

      const socketUser: SocketUser = {
        userId: String(user._id),
        role: user.role,
        expiresAt: decoded.exp * 1000,
      };

      socket.data.user = socketUser;

      next();
    } catch (error) {
      console.error(
        "Socket authentication error:",
        error instanceof Error
          ? error.message
          : "Unknown error",
      );

      next(
        new Error("Invalid or expired session"),
      );
    }
  });

  // Handle authenticated connections
  io.on("connection", (socket: Socket) => {
    const user = socket.data.user as SocketUser;

    const room = getUserRoom(user.userId);

    // Join the authenticated user's private room
    socket.join(room);

    console.log(
      `Socket connected: ${socket.id}`,
    );

    console.log(
      `User: ${user.userId} | Role: ${user.role}`,
    );

    // Disconnect when JWT expires
    const expiryTimer = setTimeout(() => {
      socket.disconnect(true);
    }, Math.max(0, user.expiresAt - Date.now()));

    socket.emit("socket:connected", {
      success: true,
      userId: user.userId,
      role: user.role,
      message: "Real-time connection established",
    });

    socket.on("disconnect", (reason) => {
      clearTimeout(expiryTimer);

      console.log(
        `Socket disconnected: ${socket.id}`,
        reason,
      );
    });
  });

  console.log("Socket.IO initialized successfully");

  return io;
}

// Access the initialized Socket.IO instance
export function getIO(): Server {
  if (!io) {
    throw new Error(
      "Socket.IO has not been initialized",
    );
  }

  return io;
}

// Send an event to a specific authenticated user
export function emitToUser(
  userId: string,
  event: string,
  data: unknown,
): void {
  getIO()
    .to(getUserRoom(userId))
    .emit(event, data);
}

// Disconnect all socket connections of a user
export function disconnectUser(
  userId: string,
): void {
  if (!io) return;

  io.in(getUserRoom(userId))
    .disconnectSockets(true);
}