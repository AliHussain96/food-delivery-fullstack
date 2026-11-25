"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

import {
  io,
  type Socket,
} from "socket.io-client";

import { useAuth } from "@/context/AuthContext";

interface SocketContextType {
  socket: Socket | null;
  isConnected: boolean;
  socketError: string | null;
}

const SocketContext =
  createContext<SocketContextType | undefined>(
    undefined,
  );

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:5000"
).replace(/\/$/, "");

export function SocketProvider({
  children,
}: {
  children: ReactNode;
}) {
  const { user, authLoading } = useAuth();

  const userId = user?._id;
  const userRole = user?.role;

  const [socket, setSocket] =
    useState<Socket | null>(null);

  const [isConnected, setIsConnected] =
    useState(false);

  const [socketError, setSocketError] =
    useState<string | null>(null);

  useEffect(() => {
    // Wait until authentication is completed
    if (authLoading) {
      return;
    }

    // Do not connect unauthenticated users
    if (!userId) {
      setSocket(null);
      setIsConnected(false);
      setSocketError(null);

      return;
    }

    // Create socket connection
    const socketInstance = io(API_URL, {
      withCredentials: true,

      autoConnect: false,

      reconnection: true,

      reconnectionAttempts: 10,

      reconnectionDelay: 1000,

      reconnectionDelayMax: 5000,

      timeout: 10000,
    });

    setSocket(socketInstance);
    setSocketError(null);

    // Connection successful
    socketInstance.on("connect", () => {
      setIsConnected(true);
      setSocketError(null);

      console.log(
        "Socket connected:",
        socketInstance.id,
      );
    });

    // Server authentication confirmation
    socketInstance.on(
      "socket:connected",
      (data) => {
        console.log(
          "Socket authentication successful:",
          data,
        );
      },
    );

    // Handle disconnection
    socketInstance.on(
      "disconnect",
      (reason) => {
        setIsConnected(false);

        console.log(
          "Socket disconnected:",
          reason,
        );
      },
    );

    // Handle connection errors
    socketInstance.on(
      "connect_error",
      (error) => {
        setIsConnected(false);

        setSocketError(error.message);

        console.error(
          "Socket connection error:",
          error.message,
        );
      },
    );

    // Connect after event listeners are registered
    socketInstance.connect();

    // Cleanup when user changes or logs out
    return () => {
      socketInstance.removeAllListeners();

      socketInstance.disconnect();

      setSocket(null);
      setIsConnected(false);
    };
  }, [userId, userRole, authLoading]);

  return (
    <SocketContext.Provider
      value={{
        socket,
        isConnected,
        socketError,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
}

// Custom hook
export function useSocket() {
  const context = useContext(SocketContext);

  if (!context) {
    throw new Error(
      "useSocket must be used inside SocketProvider",
    );
  }

  return context;
}