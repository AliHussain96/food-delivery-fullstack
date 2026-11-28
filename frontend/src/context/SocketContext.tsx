"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import {
  io,
  type Socket,
} from "socket.io-client";

import { useAuth } from "@/context/AuthContext";

// ======================================
// SOCKET CONTEXT TYPES
// ======================================

interface SocketContextType {
  socket: Socket | null;

  isConnected: boolean;

  socketError: string | null;
}

interface SocketConnectionError extends Error {
  data?: {
    code?: string;
  };
}

// ======================================
// CONTEXT
// ======================================

const SocketContext =
  createContext<SocketContextType | undefined>(
    undefined,
  );

// ======================================
// CONFIGURATION
// ======================================

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:5000"
).replace(/\/+$/, "");

const EMPTY_SNAPSHOT: SocketContextType = {
  socket: null,

  isConnected: false,

  socketError: null,
};

// ======================================
// SOCKET EXTERNAL STORE
// ======================================

function createSocketStore(identity: string) {
  let snapshot = EMPTY_SNAPSHOT;

  const listeners = new Set<() => void>();

  return {
    identity,

    getSnapshot() {
      return snapshot;
    },

    getServerSnapshot() {
      return EMPTY_SNAPSHOT;
    },

    subscribe(listener: () => void) {
      listeners.add(listener);

      return () => {
        listeners.delete(listener);
      };
    },

    update(value: SocketContextType) {
      // Prevent unnecessary React renders.

      if (
        snapshot.socket === value.socket &&
        snapshot.isConnected === value.isConnected &&
        snapshot.socketError === value.socketError
      ) {
        return;
      }

      snapshot = value;

      listeners.forEach((listener) => {
        listener();
      });
    },
  };
}

// ======================================
// SOCKET PROVIDER
// ======================================

export function SocketProvider({
  children,
}: {
  children: ReactNode;
}) {
  const { user, authLoading } = useAuth();

  const userId = user?._id;

  const userRole = user?.role;

  // Isolate connections between accounts.

  const socketIdentity = JSON.stringify([
    userId ?? null,
    userRole ?? null,
    authLoading,
  ]);

  const store = useMemo(
    () => createSocketStore(socketIdentity),
    [socketIdentity],
  );

  const snapshot = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getServerSnapshot,
  );

  // ====================================
  // CONNECTION LIFECYCLE
  // ====================================

  useEffect(() => {
    if (authLoading || !userId) {
      return;
    }

    let active = true;

    let permanentlyDisconnected = false;

    const socketInstance = io(API_URL, {
      withCredentials: true,

      autoConnect: false,

      // Automatic reconnection.

      reconnection: true,

      reconnectionAttempts: 10,

      reconnectionDelay: 1000,

      reconnectionDelayMax: 10_000,

      randomizationFactor: 0.5,

      timeout: 10_000,

      // Preserve transport fallback.

      transports: ["polling", "websocket"],

      // Isolate this authenticated connection.

      forceNew: true,
    });

    store.update({
      socket: socketInstance,

      isConnected: false,

      socketError: null,
    });

    // ==================================
    // SUCCESSFUL CONNECTION
    // ==================================

    function handleConnect() {
      if (!active) return;

      permanentlyDisconnected = false;

      store.update({
        socket: socketInstance,

        isConnected: true,

        socketError: null,
      });

      if (
        process.env.NODE_ENV !== "production"
      ) {
        console.log("Socket connected");
      }
    }

    // ==================================
    // DISCONNECTION
    // ==================================

    function handleDisconnect(reason: string) {
      if (!active) return;

      if (reason === "io server disconnect") {
        // Do not reconnect automatically after
        // logout, session expiry or server rejection.

        permanentlyDisconnected = true;
      }

      store.update({
        socket: socketInstance,

        isConnected: false,

        socketError: permanentlyDisconnected
          ? "Real-time connection ended by server"
          : null,
      });

      if (
        process.env.NODE_ENV !== "production"
      ) {
        console.log(
          "Socket disconnected:",
          reason,
        );
      }
    }

    // ==================================
    // CONNECTION ERROR
    // ==================================

    function handleConnectError(
      error: SocketConnectionError,
    ) {
      if (!active) return;

      const code = error.data?.code;

      const terminalCodes = [
        "AUTH_REQUIRED",
        "INVALID_SESSION",
        "SESSION_EXPIRED",
        "CONNECTION_LIMIT",
      ];

      if (
        code &&
        terminalCodes.includes(code)
      ) {
        permanentlyDisconnected = true;

        socketInstance.disconnect();
      }

      store.update({
        socket: socketInstance,

        isConnected: false,

        socketError:
          error.message ||
          "Unable to establish real-time connection",
      });

      if (
        process.env.NODE_ENV !== "production"
      ) {
        console.error(
          "Socket connection error:",
          error.message,
        );
      }
    }

    // ==================================
    // RECONNECTION FAILURE
    // ==================================

    function handleReconnectFailed() {
      if (!active) return;

      store.update({
        socket: socketInstance,

        isConnected: false,

        socketError:
          "Real-time connection unavailable. Using fallback updates.",
      });
    }

    // ==================================
    // NETWORK RECOVERY
    // ==================================

    function handleOnline() {
      if (
        !active ||
        permanentlyDisconnected ||
        socketInstance.connected ||
        socketInstance.active
      ) {
        return;
      }

      socketInstance.connect();
    }

    // ==================================
    // REGISTER SOCKET LISTENERS
    // ==================================

    socketInstance.on(
      "connect",
      handleConnect,
    );

    socketInstance.on(
      "disconnect",
      handleDisconnect,
    );

    socketInstance.on(
      "connect_error",
      handleConnectError,
    );

    socketInstance.io.on(
      "reconnect_failed",
      handleReconnectFailed,
    );

    window.addEventListener(
      "online",
      handleOnline,
    );

    // ==================================
    // ESTABLISH CONNECTION
    // ==================================

    socketInstance.connect();

    // ==================================
    // CLEANUP
    // ==================================

    return () => {
      active = false;

      window.removeEventListener(
        "online",
        handleOnline,
      );

      socketInstance.off(
        "connect",
        handleConnect,
      );

      socketInstance.off(
        "disconnect",
        handleDisconnect,
      );

      socketInstance.off(
        "connect_error",
        handleConnectError,
      );

      socketInstance.io.off(
        "reconnect_failed",
        handleReconnectFailed,
      );

      socketInstance.disconnect();

      store.update(EMPTY_SNAPSHOT);
    };
  }, [
    userId,
    userRole,
    authLoading,
    store,
  ]);

  return (
    <SocketContext.Provider value={snapshot}>
      {children}
    </SocketContext.Provider>
  );
}

// ======================================
// SOCKET HOOK
// ======================================

export function useSocket() {
  const context = useContext(SocketContext);

  if (!context) {
    throw new Error(
      "useSocket must be used inside SocketProvider",
    );
  }

  return context;
}
