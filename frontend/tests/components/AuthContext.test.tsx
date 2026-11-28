
import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  act,
  renderHook,
  waitFor,
} from "@testing-library/react";

import type { ReactNode } from "react";

import {
  AuthProvider,
  useAuth,
} from "@/context/AuthContext";

import {
  getCurrentUser,
  type AuthUser,
} from "@/services/authService";

// ======================================
// MOCK AUTHENTICATION SERVICE
// ======================================

vi.mock("@/services/authService", () => ({
  getCurrentUser: vi.fn(),
}));

const getCurrentUserMock =
  vi.mocked(getCurrentUser);

const customer: AuthUser = {
  _id: "507f1f77bcf86cd799439011",
  name: "Test Customer",
  email: "customer@example.com",
  role: "customer",
};

const admin: AuthUser = {
  _id: "507f1f77bcf86cd799439012",
  name: "Test Admin",
  email: "admin@example.com",
  role: "admin",
};

// ======================================
// TEST HELPERS
// ======================================

function wrapper({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <AuthProvider>
      {children}
    </AuthProvider>
  );
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;

  const promise = new Promise<T>(
    (res, rej) => {
      resolve = res;
      reject = rej;
    },
  );

  return {
    promise,
    resolve,
    reject,
  };
}

beforeEach(() => {
  getCurrentUserMock.mockReset();

  getCurrentUserMock.mockResolvedValue(
    null,
  );
});

// ======================================
// INITIAL AUTHENTICATION
// ======================================

describe("Initial authentication", () => {
  it("should initially enable loading state", async () => {
    const request =
      deferred<AuthUser | null>();

    getCurrentUserMock.mockReturnValueOnce(
      request.promise,
    );

    const { result } = renderHook(
      () => useAuth(),
      { wrapper },
    );

    expect(result.current.authLoading)
      .toBe(true);

    expect(result.current.user)
      .toBeNull();

    await act(async () => {
      request.resolve(null);
    });

    expect(result.current.authLoading)
      .toBe(false);
  });

  it("should fetch the authenticated user on mount", async () => {
    getCurrentUserMock.mockResolvedValueOnce(
      customer,
    );

    const { result } = renderHook(
      () => useAuth(),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.authLoading)
        .toBe(false);
    });

    expect(getCurrentUserMock)
      .toHaveBeenCalledTimes(1);

    expect(result.current.user)
      .toEqual(customer);
  });

  it("should support unauthenticated users", async () => {
    const { result } = renderHook(
      () => useAuth(),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.authLoading)
        .toBe(false);
    });

    expect(result.current.user)
      .toBeNull();
  });

  it("should handle authentication request failures", async () => {
    getCurrentUserMock.mockRejectedValueOnce(
      new Error("Network unavailable"),
    );

    const { result } = renderHook(
      () => useAuth(),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.authLoading)
        .toBe(false);
    });

    expect(result.current.user)
      .toBeNull();
  });

  it.each([
    "customer",
    "restaurant_owner",
    "delivery_partner",
    "admin",
  ] as const)(
    "should support the %s role",
    async (role) => {
      getCurrentUserMock.mockResolvedValueOnce({
        ...customer,
        role,
      });

      const { result } = renderHook(
        () => useAuth(),
        { wrapper },
      );

      await waitFor(() => {
        expect(result.current.user?.role)
          .toBe(role);
      });

      expect(result.current.authLoading)
        .toBe(false);
    },
  );
});

// ======================================
// AUTHENTICATION REFRESH
// ======================================

describe("Authentication refresh", () => {
  it("should refresh the authenticated user", async () => {
    const { result } = renderHook(
      () => useAuth(),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.authLoading)
        .toBe(false);
    });

    getCurrentUserMock.mockResolvedValueOnce(
      customer,
    );

    await act(async () => {
      await result.current.refreshUser();
    });

    expect(result.current.user)
      .toEqual(customer);

    expect(getCurrentUserMock)
      .toHaveBeenCalledTimes(2);
  });

  it("should enable loading during refresh", async () => {
    const { result } = renderHook(
      () => useAuth(),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.authLoading)
        .toBe(false);
    });

    const request =
      deferred<AuthUser | null>();

    getCurrentUserMock.mockReturnValueOnce(
      request.promise,
    );

    let refresh!: Promise<void>;

    act(() => {
      refresh =
        result.current.refreshUser();
    });

    expect(result.current.authLoading)
      .toBe(true);

    await act(async () => {
      request.resolve(customer);
      await refresh;
    });

    expect(result.current.authLoading)
      .toBe(false);

    expect(result.current.user)
      .toEqual(customer);
  });

  it("should update changed user information", async () => {
    getCurrentUserMock.mockResolvedValueOnce(
      customer,
    );

    const { result } = renderHook(
      () => useAuth(),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.user)
        .toEqual(customer);
    });

    const updatedUser = {
      ...customer,
      name: "Updated Customer",
    };

    getCurrentUserMock.mockResolvedValueOnce(
      updatedUser,
    );

    await act(async () => {
      await result.current.refreshUser();
    });

    expect(result.current.user)
      .toEqual(updatedUser);
  });

  it("should clear the user when the session expires", async () => {
    getCurrentUserMock.mockResolvedValueOnce(
      customer,
    );

    const { result } = renderHook(
      () => useAuth(),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.user)
        .toEqual(customer);
    });

    getCurrentUserMock.mockResolvedValueOnce(
      null,
    );

    await act(async () => {
      await result.current.refreshUser();
    });

    expect(result.current.user)
      .toBeNull();

    expect(result.current.authLoading)
      .toBe(false);
  });

  it("should clear the user when refresh fails", async () => {
    getCurrentUserMock.mockResolvedValueOnce(
      customer,
    );

    const { result } = renderHook(
      () => useAuth(),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.user)
        .toEqual(customer);
    });

    getCurrentUserMock.mockRejectedValueOnce(
      new Error("Refresh failed"),
    );

    await act(async () => {
      await result.current.refreshUser();
    });

    expect(result.current.user)
      .toBeNull();

    expect(result.current.authLoading)
      .toBe(false);
  });
});

// ======================================
// CLEAR AUTHENTICATION
// ======================================

describe("Clear authentication", () => {
  it("should clear authenticated user state", async () => {
    getCurrentUserMock.mockResolvedValueOnce(
      customer,
    );

    const { result } = renderHook(
      () => useAuth(),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.user)
        .toEqual(customer);
    });

    act(() => {
      result.current.clearUser();
    });

    expect(result.current.user)
      .toBeNull();

    expect(result.current.authLoading)
      .toBe(false);
  });

  it("should safely clear an unauthenticated user", async () => {
    const { result } = renderHook(
      () => useAuth(),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.authLoading)
        .toBe(false);
    });

    act(() => {
      result.current.clearUser();
    });

    expect(result.current.user)
      .toBeNull();
  });

  it("should not make an API request when clearing state", async () => {
    const { result } = renderHook(
      () => useAuth(),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.authLoading)
        .toBe(false);
    });

    act(() => {
      result.current.clearUser();
    });

    expect(getCurrentUserMock)
      .toHaveBeenCalledTimes(1);
  });
});

// ======================================
// AUTHENTICATION RACE CONDITIONS
// ======================================

describe("Authentication race conditions", () => {
  it("should ignore an initial response after clearing the user", async () => {
    const request =
      deferred<AuthUser | null>();

    getCurrentUserMock.mockReturnValueOnce(
      request.promise,
    );

    const { result } = renderHook(
      () => useAuth(),
      { wrapper },
    );

    act(() => {
      result.current.clearUser();
    });

    await act(async () => {
      request.resolve(customer);
    });

    expect(result.current.user)
      .toBeNull();

    expect(result.current.authLoading)
      .toBe(false);
  });

  it("should ignore stale refresh responses", async () => {
    const { result } = renderHook(
      () => useAuth(),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.authLoading)
        .toBe(false);
    });

    const first =
      deferred<AuthUser | null>();

    const second =
      deferred<AuthUser | null>();

    getCurrentUserMock
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);

    let firstRefresh!: Promise<void>;
    let secondRefresh!: Promise<void>;

    act(() => {
      firstRefresh =
        result.current.refreshUser();

      secondRefresh =
        result.current.refreshUser();
    });

    await act(async () => {
      second.resolve(admin);
      await secondRefresh;
    });

    await act(async () => {
      first.resolve(customer);
      await firstRefresh;
    });

    expect(result.current.user)
      .toEqual(admin);

    expect(result.current.authLoading)
      .toBe(false);
  });

  it("should ignore stale refresh failures", async () => {
    const { result } = renderHook(
      () => useAuth(),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.authLoading)
        .toBe(false);
    });

    const first =
      deferred<AuthUser | null>();

    getCurrentUserMock
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce(admin);

    let firstRefresh!: Promise<void>;

    act(() => {
      firstRefresh =
        result.current.refreshUser();
    });

    await act(async () => {
      await result.current.refreshUser();
    });

    await act(async () => {
      first.reject(
        new Error("Stale request failed"),
      );

      await firstRefresh;
    });

    expect(result.current.user)
      .toEqual(admin);
  });

  it("should not restore a cleared user from an ongoing refresh", async () => {
    const { result } = renderHook(
      () => useAuth(),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.authLoading)
        .toBe(false);
    });

    const request =
      deferred<AuthUser | null>();

    getCurrentUserMock.mockReturnValueOnce(
      request.promise,
    );

    let refresh!: Promise<void>;

    act(() => {
      refresh =
        result.current.refreshUser();
    });

    act(() => {
      result.current.clearUser();
    });

    await act(async () => {
      request.resolve(customer);
      await refresh;
    });

    expect(result.current.user)
      .toBeNull();

    expect(result.current.authLoading)
      .toBe(false);
  });

  it("should not finish loading when an older request completes", async () => {
    const { result } = renderHook(
      () => useAuth(),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.authLoading)
        .toBe(false);
    });

    const first =
      deferred<AuthUser | null>();

    const second =
      deferred<AuthUser | null>();

    getCurrentUserMock
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);

    let firstRefresh!: Promise<void>;
    let secondRefresh!: Promise<void>;

    act(() => {
      firstRefresh =
        result.current.refreshUser();

      secondRefresh =
        result.current.refreshUser();
    });

    await act(async () => {
      first.resolve(customer);
      await firstRefresh;
    });

    expect(result.current.authLoading)
      .toBe(true);

    await act(async () => {
      second.resolve(admin);
      await secondRefresh;
    });

    expect(result.current.authLoading)
      .toBe(false);

    expect(result.current.user)
      .toEqual(admin);
  });
});

// ======================================
// CONTEXT SAFETY
// ======================================

describe("Authentication context safety", () => {
  it("should require AuthProvider", () => {
    expect(() =>
      renderHook(() => useAuth()),
    ).toThrow(
      "useAuth must be used inside AuthProvider",
    );
  });

  it("should preserve callback references", async () => {
    const { result, rerender } =
      renderHook(
        () => useAuth(),
        { wrapper },
      );

    await waitFor(() => {
      expect(result.current.authLoading)
        .toBe(false);
    });

    const refresh =
      result.current.refreshUser;

    const clear =
      result.current.clearUser;

    rerender();

    expect(result.current.refreshUser)
      .toBe(refresh);

    expect(result.current.clearUser)
      .toBe(clear);
  });
});
