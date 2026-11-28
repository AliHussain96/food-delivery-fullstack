import type { Server as HTTPServer } from "http";

import { Server, type Socket } from "socket.io";

import { parseCookie } from "cookie";

import User, { type UserRole } from "../models/User";

import logger from "../config/logger";

import { AUTH_COOKIE_NAME } from "../config/cookieConfig";

import {
  getAllowedOrigins,
  isTrustedOrigin,
} from "../config/corsConfig";

import { verifyAuthToken } from "../utils/jwtUtils";

// ======================================
// SECURITY CONFIGURATION
// ======================================

const CONNECTION_WINDOW_MS = 60_000;

const MAX_CONNECTION_ATTEMPTS = 60;

const MAX_CONNECTIONS_PER_USER = 5;

const MAX_TRACKED_IPS = 10_000;

const MAX_PAYLOAD_SIZE = 64 * 1024;

// ======================================
// TYPES
// ======================================

interface SocketUser {
  userId: string;
  role: UserRole;
  expiresAt: number;
}

interface ConnectionAttempt {
  count: number;
  expiresAt: number;
}

interface SocketError extends Error {
  data?: {
    code: string;
  };
}

// ======================================
// SOCKET STATE
// ======================================

let io: Server | null = null;

const connectionAttempts = new Map<
  string,
  ConnectionAttempt
>();

const userConnections = new Map<
  string,
  Set<string>
>();

// ======================================
// SOCKET ERROR HELPER
// ======================================

function createSocketError(
  message: string,
  code: string,
): SocketError {
  const error: SocketError = new Error(message);

  error.data = { code };

  return error;
}

// ======================================
// CONNECTION RATE LIMITING
// ======================================

function allowConnectionAttempt(
  ip: string,
): boolean {
  const now = Date.now();

  const existing = connectionAttempts.get(ip);

  if (existing && existing.expiresAt > now) {
    if (existing.count >= MAX_CONNECTION_ATTEMPTS) {
      return false;
    }

    existing.count += 1;

    return true;
  }

  if (
    !existing &&
    connectionAttempts.size >= MAX_TRACKED_IPS
  ) {
    return false;
  }

  connectionAttempts.set(ip, {
    count: 1,
    expiresAt: now + CONNECTION_WINDOW_MS,
  });

  return true;
}

// ======================================
// REMOVE EXPIRED RATE LIMIT ENTRIES
// ======================================

function cleanupConnectionAttempts(): void {
  const now = Date.now();

  for (const [ip, entry] of connectionAttempts) {
    if (entry.expiresAt <= now) {
      connectionAttempts.delete(ip);
    }
  }
}

// ======================================
// PRIVATE USER ROOM
// ======================================

export function getUserRoom(
  userId: string,
): string {
  return `user:${userId}`;
}

// ======================================
// REGISTER USER CONNECTION
// ======================================

function registerUserConnection(
  userId: string,
  socketId: string,
): boolean {
  let connections = userConnections.get(userId);

  if (!connections) {
    connections = new Set<string>();

    userConnections.set(userId, connections);
  }

  if (connections.size >= MAX_CONNECTIONS_PER_USER) {
    return false;
  }

  connections.add(socketId);

  return true;
}

// ======================================
// REMOVE USER CONNECTION
// ======================================

function removeUserConnection(
  userId: string,
  socketId: string,
): void {
  const connections = userConnections.get(userId);

  if (!connections) return;

  connections.delete(socketId);

  if (connections.size === 0) {
    userConnections.delete(userId);
  }
}

// ======================================
// INITIALIZE SOCKET.IO
// ======================================

export function initializeSocket(
  httpServer: HTTPServer,
): Server {
  if (io) {
    return io;
  }

  const socketServer = new Server(httpServer, {
    cors: {
      origin: getAllowedOrigins(),

      credentials: true,

      methods: ["GET", "POST"],
    },

    // Limit incoming message size.

    maxHttpBufferSize: MAX_PAYLOAD_SIZE,

    // Heartbeat configuration.

    pingInterval: 25_000,

    pingTimeout: 20_000,

    connectTimeout: 10_000,

    // Avoid unnecessary compression overhead.

    perMessageDeflate: false,

    // Preserve WebSocket and polling support.

    transports: ["polling", "websocket"],

    // Validate origin and connection frequency.

    allowRequest: (req, callback) => {
      if (!isTrustedOrigin(req.headers.origin)) {
        callback("Untrusted origin", false);

        return;
      }

      const ip =
        req.socket.remoteAddress || "unknown";

      if (!allowConnectionAttempt(ip)) {
        callback("Too many connection attempts", false);

        return;
      }

      callback(null, true);
    },
  });

  io = socketServer;

  // ====================================
  // PERIODIC RATE LIMIT CLEANUP
  // ====================================

  const cleanupTimer = setInterval(
    cleanupConnectionAttempts,
    CONNECTION_WINDOW_MS,
  );

  cleanupTimer.unref();

  httpServer.once("close", () => {
    clearInterval(cleanupTimer);

    connectionAttempts.clear();

    userConnections.clear();

    if (io === socketServer) {
      io = null;
    }
  });

  // ====================================
  // SOCKET AUTHENTICATION
  // ====================================

  socketServer.use(async (socket, next) => {
    try {
      const cookieHeader =
        socket.handshake.headers.cookie;

      if (!cookieHeader) {
        return next(
          createSocketError(
            "Authentication required",
            "AUTH_REQUIRED",
          ),
        );
      }

      const cookies = parseCookie(cookieHeader);

      const token = cookies[AUTH_COOKIE_NAME];

      if (!token || typeof token !== "string") {
        return next(
          createSocketError(
            "Authentication required",
            "AUTH_REQUIRED",
          ),
        );
      }

      // Verify JWT.

      const decoded = verifyAuthToken(token);

      // Retrieve only required user fields.

      const user = await User.findById(
        decoded.userId,
      )
        .select("_id role")
        .lean();

      if (!user) {
        return next(
          createSocketError(
            "Invalid or expired session",
            "INVALID_SESSION",
          ),
        );
      }

      const expiresAt = decoded.exp * 1000;

      if (expiresAt <= Date.now()) {
        return next(
          createSocketError(
            "Invalid or expired session",
            "SESSION_EXPIRED",
          ),
        );
      }

      const socketUser: SocketUser = {
        userId: String(user._id),

        role: user.role,

        expiresAt,
      };

      socket.data.user = socketUser;

      // Early concurrent connection check.

      const connections = userConnections.get(
        socketUser.userId,
      );

      if (
        connections &&
        connections.size >= MAX_CONNECTIONS_PER_USER
      ) {
        return next(
          createSocketError(
            "Maximum active connections reached",
            "CONNECTION_LIMIT",
          ),
        );
      }

      next();
    } catch {
      next(
        createSocketError(
          "Invalid or expired session",
          "INVALID_SESSION",
        ),
      );
    }
  });

  // ====================================
  // AUTHENTICATED CONNECTIONS
  // ====================================

  socketServer.on("connection", (socket: Socket) => {
    const user = socket.data.user as SocketUser;

    const remainingTime =
      user.expiresAt - Date.now();

    if (remainingTime <= 0) {
      socket.disconnect(true);

      return;
    }

    // Enforce the connection limit again to
    // handle simultaneous authentication requests.

    if (
      !registerUserConnection(
        user.userId,
        socket.id,
      )
    ) {
      socket.disconnect(true);

      return;
    }

    // ==================================
    // SESSION EXPIRATION
    // ==================================

    const expiryTimer = setTimeout(() => {
      socket.disconnect(true);
    }, remainingTime);

    expiryTimer.unref();

    // ==================================
    // CONNECTION CLEANUP
    // ==================================

    socket.once("disconnect", (reason) => {
      clearTimeout(expiryTimer);

      removeUserConnection(
        user.userId,
        socket.id,
      );

      logger.debug(
        {
          reason,
          role: user.role,
        },
        "Socket disconnected",
      );
    });

    // ==================================
    // INCOMING EVENT SECURITY
    // ==================================

    // FoodNest currently uses Socket.IO
    // for server-to-client notifications.
    //
    // Business mutations are handled by
    // authenticated REST APIs.

    socket.use((_packet, next) => {
      if (user.expiresAt <= Date.now()) {
        socket.disconnect(true);

        return next(
          new Error("Session expired"),
        );
      }

      // Reject unauthorized client events.

      next(
        new Error("Client events are not supported"),
      );

      socket.disconnect(true);
    });

    // Handle rejected incoming events.

    socket.on("error", () => {
      socket.disconnect(true);
    });

    // ==================================
    // JOIN PRIVATE ROOM
    // ==================================

    socket.join(getUserRoom(user.userId));

    // ==================================
    // CONNECTION CONFIRMATION
    // ==================================

    socket.emit("socket:connected", {
      success: true,

      userId: user.userId,

      role: user.role,

      message: "Real-time connection established",
    });

    logger.debug(
      {
        role: user.role,
      },
      "Authenticated socket connected",
    );
  });

  logger.info(
    {
      maxConnectionsPerUser: MAX_CONNECTIONS_PER_USER,

      maxConnectionAttempts: MAX_CONNECTION_ATTEMPTS,

      connectionWindowMs: CONNECTION_WINDOW_MS,

      maxPayloadSize: MAX_PAYLOAD_SIZE,
    },
    "Socket.IO security initialized",
  );

  return socketServer;
}

// ======================================
// ACCESS SOCKET.IO INSTANCE
// ======================================

export function getIO(): Server {
  if (!io) {
    throw new Error(
      "Socket.IO has not been initialized",
    );
  }

  return io;
}

// ======================================
// SEND PRIVATE USER EVENT
// ======================================

export function emitToUser(
  userId: string,
  event: string,
  data: unknown,
): void {
  getIO()
    .to(getUserRoom(userId))
    .emit(event, data);
}

// ======================================
// DISCONNECT USER SOCKETS
// ======================================

export function disconnectUser(
  userId: string,
): void {
  if (!io) return;

  io.in(
    getUserRoom(userId),
  ).disconnectSockets(true);
}
