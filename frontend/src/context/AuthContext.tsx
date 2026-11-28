"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
  useMemo,
  type ReactNode,
} from "react";

import {
  getCurrentUser,
  type AuthUser,
} from "@/services/authService";

interface AuthContextType {
  user: AuthUser | null;
  authLoading: boolean;
  refreshUser: () => Promise<void>;
  clearUser: () => void;
}

const AuthContext =
  createContext<AuthContextType | undefined>(
    undefined,
  );

export function AuthProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [user, setUser] =
    useState<AuthUser | null>(null);

  const [authLoading, setAuthLoading] =
    useState(true);

  // Track authentication request versions.
  const requestTracker = useRef({
    version: 0,
  });

  // ====================================
  // FETCH AUTHENTICATED USER
  // ====================================

  const fetchAuthenticatedUser = useCallback(
    async (): Promise<void> => {
      const tracker = requestTracker.current;
      const version = ++tracker.version;

      try {
        const currentUser =
          await getCurrentUser();

        if (version !== tracker.version) {
          return;
        }

        setUser(currentUser ?? null);
      } catch {
        if (version === tracker.version) {
          setUser(null);
        }
      } finally {
        if (version === tracker.version) {
          setAuthLoading(false);
        }
      }
    },
    [],
  );

  // ====================================
  // INITIAL AUTHENTICATION CHECK
  // ====================================

  useEffect(() => {
  const tracker = requestTracker.current;
  const version = ++tracker.version;

  let active = true;

  getCurrentUser()
    .then((currentUser) => {
      if (
        active &&
        version === tracker.version
      ) {
        setUser(currentUser ?? null);
      }
    })
    .catch(() => {
      if (
        active &&
        version === tracker.version
      ) {
        setUser(null);
      }
    })
    .finally(() => {
      if (
        active &&
        version === tracker.version
      ) {
        setAuthLoading(false);
      }
    });

  return () => {
    active = false;
    tracker.version++;
  };
}, []);

  // ====================================
  // MANUAL AUTHENTICATION REFRESH
  // ====================================

  const refreshUser = useCallback(
    async (): Promise<void> => {
      setAuthLoading(true);

      await fetchAuthenticatedUser();
    },
    [fetchAuthenticatedUser],
  );

  // ====================================
  // CLEAR AUTHENTICATED USER
  // ====================================

  const clearUser = useCallback(() => {
    requestTracker.current.version++;

    setUser(null);
    setAuthLoading(false);
  }, []);

  // ====================================
  // MEMOIZED CONTEXT VALUE
  // ====================================

  const contextValue = useMemo(
    () => ({
      user,
      authLoading,
      refreshUser,
      clearUser,
    }),
    [
      user,
      authLoading,
      refreshUser,
      clearUser,
    ],
  );

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error(
      "useAuth must be used inside AuthProvider",
    );
  }

  return context;
}
