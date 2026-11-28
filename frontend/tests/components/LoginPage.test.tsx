
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import LoginPage from "@/app/login/page";

const mocks = vi.hoisted(() => ({
  loginUser: vi.fn(),
  refreshUser: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: mocks.replace,
    refresh: mocks.refresh,
  }),
}));

vi.mock("@/services/authService", () => ({
  loginUser: mocks.loginUser,
}));

vi.mock("@/context/AuthContext", () => ({
  useAuth: () => ({
    refreshUser: mocks.refreshUser,
  }),
}));

beforeEach(() => {
  vi.resetAllMocks();

  mocks.loginUser.mockResolvedValue({
    _id: "customer-1",
    name: "Test Customer",
    email: "customer@example.com",
    role: "customer",
  });

  mocks.refreshUser.mockResolvedValue(undefined);
});

async function fillForm(
  email = "customer@example.com",
  password = "FoodNest@Test123",
) {
  const user = userEvent.setup();

  await user.type(
    screen.getByLabelText("Email Address"),
    email,
  );

  await user.type(
    screen.getByLabelText("Password"),
    password,
  );

  return user;
}

describe("LoginPage rendering", () => {
  it("renders the login heading", () => {
    render(<LoginPage />);

    expect(
      screen.getByRole("heading", {
        name: "Welcome Back!",
      }),
    ).toBeInTheDocument();
  });

  it("renders the email and password fields", () => {
    render(<LoginPage />);

    expect(screen.getByLabelText("Email Address"))
      .toHaveAttribute("type", "email");

    expect(screen.getByLabelText("Password"))
      .toHaveAttribute("type", "password");
  });

  it("requires both fields", () => {
    render(<LoginPage />);

    expect(screen.getByLabelText("Email Address"))
      .toBeRequired();

    expect(screen.getByLabelText("Password"))
      .toBeRequired();
  });

  it("provides a registration link", () => {
    render(<LoginPage />);

    expect(screen.getByRole("link", { name: "Register" }))
      .toHaveAttribute("href", "/register");
  });

  it("does not display an initial error", () => {
    render(<LoginPage />);

    expect(screen.queryByRole("alert"))
      .not.toBeInTheDocument();
  });
});

describe("LoginPage validation", () => {
  it("prevents empty form submission", async () => {
    render(<LoginPage />);

    await userEvent.setup().click(
      screen.getByRole("button", { name: "Login" }),
    );

    expect(mocks.loginUser).not.toHaveBeenCalled();
  });

  it("prevents invalid email submission", async () => {
    render(<LoginPage />);

    const user = await fillForm("invalid-email");

    expect(screen.getByLabelText("Email Address"))
      .toBeInvalid();

    await user.click(
      screen.getByRole("button", { name: "Login" }),
    );

    expect(mocks.loginUser).not.toHaveBeenCalled();
  });

  it("prevents submission without a password", async () => {
    render(<LoginPage />);

    const user = userEvent.setup();

    await user.type(
      screen.getByLabelText("Email Address"),
      "customer@example.com",
    );

    await user.click(
      screen.getByRole("button", { name: "Login" }),
    );

    expect(mocks.loginUser).not.toHaveBeenCalled();
  });
});

describe("LoginPage authentication", () => {
  it("submits the correct credentials", async () => {
    render(<LoginPage />);

    const user = await fillForm();

    await user.click(
      screen.getByRole("button", { name: "Login" }),
    );

    expect(mocks.loginUser).toHaveBeenCalledExactlyOnceWith(
      "customer@example.com",
      "FoodNest@Test123",
    );
  });

  it("preserves password whitespace", async () => {
    render(<LoginPage />);

    const user = await fillForm(
      "customer@example.com",
      " Password123 ",
    );

    await user.click(
      screen.getByRole("button", { name: "Login" }),
    );

    expect(mocks.loginUser).toHaveBeenCalledWith(
      "customer@example.com",
      " Password123 ",
    );
  });

  it("refreshes authentication after login", async () => {
    render(<LoginPage />);

    const user = await fillForm();

    await user.click(
      screen.getByRole("button", { name: "Login" }),
    );

    await waitFor(() => {
      expect(mocks.refreshUser).toHaveBeenCalledTimes(1);
    });
  });

  it("redirects to the homepage after login", async () => {
    render(<LoginPage />);

    const user = await fillForm();

    await user.click(
      screen.getByRole("button", { name: "Login" }),
    );

    await waitFor(() => {
      expect(mocks.replace).toHaveBeenCalledWith("/");
      expect(mocks.refresh).toHaveBeenCalledTimes(1);
    });
  });

  it("displays authentication errors", async () => {
    mocks.loginUser.mockRejectedValueOnce(
      new Error("Invalid email or password"),
    );

    render(<LoginPage />);

    const user = await fillForm();

    await user.click(
      screen.getByRole("button", { name: "Login" }),
    );

    expect(await screen.findByRole("alert"))
      .toHaveTextContent("Invalid email or password");

    expect(mocks.replace).not.toHaveBeenCalled();
    expect(mocks.refreshUser).not.toHaveBeenCalled();
  });

  it("handles unknown authentication errors", async () => {
    mocks.loginUser.mockRejectedValueOnce("Unknown error");

    render(<LoginPage />);

    const user = await fillForm();

    await user.click(
      screen.getByRole("button", { name: "Login" }),
    );

    expect(await screen.findByRole("alert"))
      .toHaveTextContent("Login failed. Please try again.");
  });

  it("handles authentication refresh failure", async () => {
    mocks.refreshUser.mockRejectedValueOnce(
      new Error("Session refresh failed"),
    );

    render(<LoginPage />);

    const user = await fillForm();

    await user.click(
      screen.getByRole("button", { name: "Login" }),
    );

    expect(await screen.findByRole("alert"))
      .toHaveTextContent("Session refresh failed");

    expect(mocks.replace).not.toHaveBeenCalled();
  });

  it("allows retry after login failure", async () => {
    mocks.loginUser.mockRejectedValueOnce(
      new Error("Login failed"),
    );

    render(<LoginPage />);

    const user = await fillForm();

    await user.click(
      screen.getByRole("button", { name: "Login" }),
    );

    await screen.findByRole("alert");

    await user.click(
      screen.getByRole("button", { name: "Login" }),
    );

    await waitFor(() => {
      expect(mocks.loginUser).toHaveBeenCalledTimes(2);
      expect(mocks.replace).toHaveBeenCalledWith("/");
      expect(screen.queryByRole("alert"))
        .not.toBeInTheDocument();
    });
  });
});

describe("LoginPage loading state", () => {
  it("prevents duplicate submissions while logging in", async () => {
    let resolveLogin!: () => void;

    mocks.loginUser.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        resolveLogin = resolve;
      }),
    );

    render(<LoginPage />);

    const user = await fillForm();

    await user.click(
      screen.getByRole("button", { name: "Login" }),
    );

    const loadingButton = screen.getByRole("button", {
      name: "Logging In...",
    });

    expect(loadingButton).toBeDisabled();

    await user.click(loadingButton);

    expect(mocks.loginUser).toHaveBeenCalledTimes(1);

    resolveLogin();

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Login" }))
        .toBeEnabled();
    });
  });
});
