
import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  act,
  render,
  screen,
  waitFor,
} from "@testing-library/react";

import userEvent from "@testing-library/user-event";

import type {
  ComponentProps,
} from "react";

import AuthNav from "@/components/AuthNav";

import { useAuth } from "@/context/AuthContext";

import {
  logoutUser,
  type AuthUser,
} from "@/services/authService";

const { replace, refresh } = vi.hoisted(() => ({
  replace: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace,
    refresh,
  }),
}));

vi.mock("next/link", () => ({
  default: ({
    children,
    ...props
  }: ComponentProps<"a">) => (
    <a {...props}>{children}</a>
  ),
}));

vi.mock("@/context/AuthContext", () => ({
  useAuth: vi.fn(),
}));

vi.mock("@/services/authService", () => ({
  logoutUser: vi.fn(),
}));

const useAuthMock = vi.mocked(useAuth);

const logoutMock = vi.mocked(logoutUser);

const clearUser = vi.fn();

const customer = {
  _id: "507f1f77bcf86cd799439011",
  name: "Test Customer",
  email: "customer@example.com",
  role: "customer",
} as AuthUser;

function mockAuth(
  user: AuthUser | null,
  authLoading = false,
) {
  useAuthMock.mockReturnValue({
    user,
    authLoading,
    clearUser,
    refreshUser: vi.fn(async () => {}),
  });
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

function logoutButton() {
  return screen.getByRole("button", {
    name: "Logout",
  });
}

beforeEach(() => {
  vi.resetAllMocks();

  mockAuth(customer);

  logoutMock.mockImplementation(
    async () =>
      undefined as Awaited<
        ReturnType<typeof logoutUser>
      >,
  );

  vi.spyOn(console, "error")
    .mockImplementation(() => {});
});

// ======================================
// AUTHENTICATION STATES
// ======================================

describe("AuthNav authentication states", () => {
  it("should display authentication loading state", () => {
    mockAuth(null, true);

    render(<AuthNav />);

    expect(
      screen.getByText("Checking session..."),
    ).toBeInTheDocument();
  });

  it("should hide guest links during authentication loading", () => {
    mockAuth(null, true);

    render(<AuthNav />);

    expect(
      screen.queryByRole("link", {
        name: "Login",
      }),
    ).not.toBeInTheDocument();

    expect(
      screen.queryByRole("link", {
        name: "Register",
      }),
    ).not.toBeInTheDocument();
  });

  it("should display the guest login link", () => {
    mockAuth(null);

    render(<AuthNav />);

    expect(
      screen.getByRole("link", {
        name: "Login",
      }),
    ).toHaveAttribute("href", "/login");
  });

  it("should display the guest registration link", () => {
    mockAuth(null);

    render(<AuthNav />);

    expect(
      screen.getByRole("link", {
        name: "Register",
      }),
    ).toHaveAttribute("href", "/register");
  });

  it("should hide logout for guests", () => {
    mockAuth(null);

    render(<AuthNav />);

    expect(
      screen.queryByRole("button", {
        name: "Logout",
      }),
    ).not.toBeInTheDocument();
  });

  it("should greet the authenticated user", () => {
    render(<AuthNav />);

    expect(
      screen.getByText("Hi, Test Customer"),
    ).toBeInTheDocument();
  });

  it("should display an enabled logout button", () => {
    render(<AuthNav />);

    expect(logoutButton()).toBeEnabled();
  });

  it("should hide guest links for authenticated users", () => {
    render(<AuthNav />);

    expect(
      screen.queryByRole("link", {
        name: "Login",
      }),
    ).not.toBeInTheDocument();

    expect(
      screen.queryByRole("link", {
        name: "Register",
      }),
    ).not.toBeInTheDocument();
  });

  it("should update navigation when authentication changes", () => {
    mockAuth(null);

    const { rerender } = render(<AuthNav />);

    mockAuth(customer);

    rerender(<AuthNav />);

    expect(logoutButton()).toBeEnabled();

    expect(
      screen.queryByRole("link", {
        name: "Login",
      }),
    ).not.toBeInTheDocument();
  });
});

// ======================================
// ROLE-BASED ACCESS
// ======================================

describe("AuthNav role-based navigation", () => {
  it("should display the admin dashboard link", () => {
    mockAuth({
      ...customer,
      role: "admin",
    });

    render(<AuthNav />);

    expect(
      screen.getByRole("link", {
        name: "Admin Dashboard",
      }),
    ).toHaveAttribute("href", "/admin");
  });

  it.each([
    "customer",
    "restaurant_owner",
    "delivery_partner",
  ] as const)(
    "should hide admin navigation for %s",
    (role) => {
      mockAuth({
        ...customer,
        role,
      });

      render(<AuthNav />);

      expect(
        screen.queryByRole("link", {
          name: "Admin Dashboard",
        }),
      ).not.toBeInTheDocument();
    },
  );
});

// ======================================
// LOGOUT
// ======================================

describe("AuthNav logout", () => {
  it("should call the logout service", async () => {
    const user = userEvent.setup();

    render(<AuthNav />);

    await user.click(logoutButton());

    expect(logoutMock).toHaveBeenCalledTimes(1);
  });

  it("should clear authentication after successful logout", async () => {
    const user = userEvent.setup();

    render(<AuthNav />);

    await user.click(logoutButton());

    await waitFor(() => {
      expect(clearUser).toHaveBeenCalledTimes(1);
    });
  });

  it("should redirect to the login page", async () => {
    const user = userEvent.setup();

    render(<AuthNav />);

    await user.click(logoutButton());

    expect(replace)
      .toHaveBeenCalledExactlyOnceWith("/login");
  });

  it("should refresh the router after logout", async () => {
    const user = userEvent.setup();

    render(<AuthNav />);

    await user.click(logoutButton());

    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("should wait for backend logout before clearing authentication", async () => {
    type LogoutResult = Awaited<
      ReturnType<typeof logoutUser>
    >;

    const request = deferred<LogoutResult>();

    logoutMock.mockReturnValueOnce(
      request.promise,
    );

    const user = userEvent.setup();

    render(<AuthNav />);

    await user.click(logoutButton());

    expect(clearUser).not.toHaveBeenCalled();

    expect(replace).not.toHaveBeenCalled();

    expect(refresh).not.toHaveBeenCalled();

    await act(async () => {
      request.resolve(
        undefined as LogoutResult,
      );
    });

    expect(clearUser).toHaveBeenCalledTimes(1);

    expect(replace).toHaveBeenCalledWith(
      "/login",
    );

    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("should disable logout while the request is pending", async () => {
    type LogoutResult = Awaited<
      ReturnType<typeof logoutUser>
    >;

    const request = deferred<LogoutResult>();

    logoutMock.mockReturnValueOnce(
      request.promise,
    );

    const user = userEvent.setup();

    render(<AuthNav />);

    await user.click(logoutButton());

    expect(
      screen.getByRole("button", {
        name: "Logging out...",
      }),
    ).toBeDisabled();

    await act(async () => {
      request.resolve(
        undefined as LogoutResult,
      );
    });

    expect(logoutButton()).toBeEnabled();
  });

  it("should prevent duplicate logout requests", async () => {
    type LogoutResult = Awaited<
      ReturnType<typeof logoutUser>
    >;

    const request = deferred<LogoutResult>();

    logoutMock.mockReturnValueOnce(
      request.promise,
    );

    const user = userEvent.setup();

    render(<AuthNav />);

    await user.click(logoutButton());

    await user.click(
      screen.getByRole("button", {
        name: "Logging out...",
      }),
    );

    expect(logoutMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      request.resolve(
        undefined as LogoutResult,
      );
    });
  });
});

// ======================================
// ERROR HANDLING
// ======================================

describe("AuthNav logout errors", () => {
  beforeEach(() => {
    logoutMock.mockRejectedValueOnce(
      new Error("Network error"),
    );
  });

  it("should display an accessible logout error", async () => {
    const user = userEvent.setup();

    render(<AuthNav />);

    await user.click(logoutButton());

    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent(
      "Unable to logout. Please try again.",
    );
  });

  it("should preserve authentication after logout failure", async () => {
    const user = userEvent.setup();

    render(<AuthNav />);

    await user.click(logoutButton());

    expect(clearUser).not.toHaveBeenCalled();

    expect(
      screen.getByText("Hi, Test Customer"),
    ).toBeInTheDocument();
  });

  it("should not redirect after logout failure", async () => {
    const user = userEvent.setup();

    render(<AuthNav />);

    await user.click(logoutButton());

    expect(replace).not.toHaveBeenCalled();

    expect(refresh).not.toHaveBeenCalled();
  });

  it("should re-enable logout after failure", async () => {
    const user = userEvent.setup();

    render(<AuthNav />);

    await user.click(logoutButton());

    expect(logoutButton()).toBeEnabled();
  });

  it("should allow retrying logout successfully", async () => {
    const user = userEvent.setup();

    render(<AuthNav />);

    await user.click(logoutButton());

    expect(
      screen.getByRole("alert"),
    ).toBeInTheDocument();

    await user.click(logoutButton());

    expect(logoutMock).toHaveBeenCalledTimes(2);

    expect(
      screen.queryByRole("alert"),
    ).not.toBeInTheDocument();

    expect(clearUser).toHaveBeenCalledTimes(1);

    expect(replace).toHaveBeenCalledWith(
      "/login",
    );
  });
});
