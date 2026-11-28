import {
  createServer,
  type Server as HTTPServer,
} from "node:http";

import type { Server } from "socket.io";

import {
  io as createClient,
  type Socket,
} from "socket.io-client";

import {
  initializeSocket,
} from "../../src/socket/socketServer";

import { TEST_ORIGIN } from "./authHelpers";

interface SocketOptions {
  cookie?: string;
  origin?: string | null;
  transport?: "websocket" | "polling";
}

interface SocketConnectionData {
  success: boolean;
  userId: string;
  role: string;
  message: string;
}

let httpServer: HTTPServer;
let socketServer: Server;
let serverUrl: string;

const clients = new Set<Socket>();

// ======================================
// START TEST SOCKET SERVER
// ======================================

export async function startTestSocketServer() {
  if (process.env.NODE_ENV !== "test") {
    throw new Error("Test environment required");
  }

  httpServer = createServer();

  socketServer = initializeSocket(httpServer);

  await new Promise<void>((resolve, reject) => {
    httpServer.once("error", reject);

    httpServer.listen(0, "127.0.0.1", () => {
      httpServer.off("error", reject);

      resolve();
    });
  });

  const address = httpServer.address();

  if (!address || typeof address === "string") {
    throw new Error("Invalid socket server address");
  }

  serverUrl = `http://127.0.0.1:${address.port}`;

  return {
    httpServer,
    socketServer,
    serverUrl,
  };
}

// ======================================
// CREATE SOCKET CLIENT
// ======================================

export function createTestSocket(
  options: SocketOptions = {},
): Socket {
  const headers: Record<string, string> = {};

  if (options.origin !== null) {
    headers.Origin = options.origin ?? TEST_ORIGIN;
  }

  if (options.cookie !== undefined) {
    headers.Cookie = options.cookie;
  }

  const socket = createClient(serverUrl, {
    autoConnect: false,

    forceNew: true,

    reconnection: false,

    timeout: 5000,

    transports: [
      options.transport ?? "websocket",
    ],

    extraHeaders: headers,
  });

  clients.add(socket);

  return socket;
}

// ======================================
// WAIT FOR SOCKET EVENT
// ======================================

export function waitForSocketEvent<T>(
  socket: Socket,
  event: string,
  timeout = 5000,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);

      reject(
        new Error(`Socket event timed out: ${event}`),
      );
    }, timeout);

    function handler(data: T) {
      clearTimeout(timer);

      resolve(data);
    }

    socket.once(event, handler);
  });
}

// ======================================
// CONNECT AUTHENTICATED SOCKET
// ======================================

export async function connectTestSocket(
  options: SocketOptions = {},
) {
  const socket = createTestSocket(options);

  const data =
    await new Promise<SocketConnectionData>(
      (resolve, reject) => {
        const timer = setTimeout(() => {
          cleanup();

          socket.disconnect();

          reject(
            new Error("Socket connection timed out"),
          );
        }, 5000);

        function cleanup() {
          clearTimeout(timer);

          socket.off("socket:connected", onConnected);
          socket.off("connect_error", onError);
        }

        function onConnected(
          data: SocketConnectionData,
        ) {
          cleanup();

          resolve(data);
        }

        function onError(error: Error) {
          cleanup();

          socket.disconnect();

          reject(error);
        }

        socket.once(
          "socket:connected",
          onConnected,
        );

        socket.once(
          "connect_error",
          onError,
        );

        socket.connect();
      },
    );

  return {
    socket,
    data,
  };
}

// ======================================
// EXPECT CONNECTION FAILURE
// ======================================

export async function getSocketConnectionError(
  options: SocketOptions = {},
) {
  const socket = createTestSocket(options);

  try {
    const errorPromise = waitForSocketEvent<
      Error & {
        data?: {
          code: string;
        };
      }
    >(
      socket,
      "connect_error",
    );

    socket.connect();

    return await errorPromise;
  } finally {
    socket.disconnect();
  }
}

// ======================================
// DISCONNECT TEST CLIENTS
// ======================================

export async function disconnectTestSockets() {
  for (const socket of clients) {
    socket.disconnect();
    socket.removeAllListeners();
  }

  clients.clear();

  if (socketServer) {
    socketServer.disconnectSockets(true);
  }
}

// ======================================
// STOP TEST SOCKET SERVER
// ======================================

export async function stopTestSocketServer() {
  await disconnectTestSockets();

  if (socketServer) {
    await socketServer.close();
  }
}
