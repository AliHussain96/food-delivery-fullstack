
"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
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

const AuthContext = createContext<AuthContextType | undefined>(
  undefined
);

export function AuthProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const refreshUser = useCallback(async () => {
  console.log("Authentication started");

  try {
    console.log("Calling getCurrentUser API");

    const currentUser = await getCurrentUser();

    console.log("Authentication response received", {
      isLoggedIn: Boolean(currentUser),
      role: currentUser?.role,
    });

    setUser(currentUser ?? null);
  } catch (error) {
    console.error("Authentication error:", error);

    setUser(null);
  } finally {
    console.log("Authentication completed");

    setAuthLoading(false);
  }
}, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const clearUser = () => {
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        authLoading,
        refreshUser,
        clearUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }

  return context;
}
