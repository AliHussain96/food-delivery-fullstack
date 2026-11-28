
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import RegisterPage from "@/app/register/page";

const mocks = vi.hoisted(() => ({
  registerUser: vi.fn(),
  replace: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: mocks.replace,
  }),
}));

vi.mock("@/services/authService", () => ({
  registerUser: mocks.registerUser,
}));

beforeEach(() => {
  vi.resetAllMocks();

  mocks.registerUser.mockResolvedValue({
    _id: "customer-1",
    name: "Test Customer",
    email: "customer@example.com",
    role: "customer",
  });

  vi.spyOn(console, "error").mockImplementation(() => {});
});

async function fillForm(
  name = "Test Customer",
  email = "customer@example.com",
  password = "FoodNest@Test123",
) {
  const user = userEvent.setup();

  await user.type(screen.getByLabelText("Full Name"), name);
  await user.type(screen.getByLabelText("Email Address"), email);
  await user.type(screen.getByLabelText("Password"), password);

  return user;
}

function registerButton() {
  return screen.getByRole("button", { name: "Register" });
}

describe("RegisterPage rendering", () => {
  it("renders the registration heading", () => {
    render(<RegisterPage />);

    expect(screen.getByRole("heading", {
      name: "Create Account",
    })).toBeInTheDocument();
  });

  it.each(["Full Name", "Email Address", "Password"])(
    "requires the %s field",
    (name) => {
      render(<RegisterPage />);

      expect(screen.getByLabelText(name)).toBeRequired();
    },
  );

  it("requires a minimum password length of eight", () => {
    render(<RegisterPage />);

    expect(screen.getByLabelText("Password"))
      .toHaveAttribute("minlength", "8");
  });

  it("provides a login link", () => {
    render(<RegisterPage />);

    expect(screen.getByRole("link", { name: "Login" }))
      .toHaveAttribute("href", "/login");
  });
});

describe("RegisterPage validation", () => {
  it("prevents empty form submission", async () => {
    render(<RegisterPage />);

    await userEvent.setup().click(registerButton());

    expect(mocks.registerUser).not.toHaveBeenCalled();
  });

  it("rejects whitespace-only names", async () => {
    render(<RegisterPage />);

    const user = await fillForm("   ");

    await user.click(registerButton());

    expect(await screen.findByRole("alert"))
      .toHaveTextContent(
        "Please enter valid details and a password of at least 8 characters.",
      );

    expect(mocks.registerUser).not.toHaveBeenCalled();
  });

  it("rejects invalid email addresses", async () => {
    render(<RegisterPage />);

    const user = await fillForm("Test Customer", "invalid-email");

    await user.click(registerButton());

    expect(screen.getByLabelText("Email Address")).toBeInvalid();
    expect(mocks.registerUser).not.toHaveBeenCalled();
  });

  it("rejects short passwords in the submit handler", async () => {
    render(<RegisterPage />);

    await fillForm(
      "Test Customer",
      "customer@example.com",
      "1234567",
    );

    // Direct submission tests application validation
    // independently of browser minlength validation.
    const form = registerButton().closest("form");

    expect(form).not.toBeNull();

    fireEvent.submit(form!);

    expect(await screen.findByRole("alert"))
      .toHaveTextContent("password of at least 8 characters");

    expect(mocks.registerUser).not.toHaveBeenCalled();
  });
});

describe("RegisterPage submission", () => {
  it("submits valid registration details", async () => {
    render(<RegisterPage />);

    const user = await fillForm();

    await user.click(registerButton());

    expect(mocks.registerUser).toHaveBeenCalledExactlyOnceWith(
      "Test Customer",
      "customer@example.com",
      "FoodNest@Test123",
    );
  });

  it("trims names and normalizes email addresses", async () => {
    render(<RegisterPage />);

    const user = await fillForm(
      "  Test Customer  ",
      "CUSTOMER@EXAMPLE.COM",
    );

    await user.click(registerButton());

    expect(mocks.registerUser).toHaveBeenCalledWith(
      "Test Customer",
      "customer@example.com",
      "FoodNest@Test123",
    );
  });

  it("accepts a password containing exactly eight characters", async () => {
    render(<RegisterPage />);

    const user = await fillForm(
      "Test Customer",
      "customer@example.com",
      "Test@123",
    );

    await user.click(registerButton());

    expect(mocks.registerUser).toHaveBeenCalledWith(
      "Test Customer",
      "customer@example.com",
      "Test@123",
    );
  });

  it("redirects to login after registration", async () => {
    render(<RegisterPage />);

    const user = await fillForm();

    await user.click(registerButton());

    await waitFor(() => {
      expect(mocks.replace).toHaveBeenCalledExactlyOnceWith("/login");
    });
  });

  it("displays backend registration errors", async () => {
    mocks.registerUser.mockRejectedValueOnce(
      new Error("Email already exists"),
    );

    render(<RegisterPage />);

    const user = await fillForm();

    await user.click(registerButton());

    expect(await screen.findByRole("alert"))
      .toHaveTextContent("Email already exists");

    expect(mocks.replace).not.toHaveBeenCalled();
  });

  it("handles unknown registration errors", async () => {
    mocks.registerUser.mockRejectedValueOnce("Unknown error");

    render(<RegisterPage />);

    const user = await fillForm();

    await user.click(registerButton());

    expect(await screen.findByRole("alert"))
      .toHaveTextContent("Registration failed. Please try again.");
  });

  it("allows retry after registration failure", async () => {
    mocks.registerUser.mockRejectedValueOnce(
      new Error("Registration failed"),
    );

    render(<RegisterPage />);

    const user = await fillForm();

    await user.click(registerButton());

    await screen.findByRole("alert");

    await user.click(registerButton());

    await waitFor(() => {
      expect(mocks.registerUser).toHaveBeenCalledTimes(2);
      expect(mocks.replace).toHaveBeenCalledWith("/login");
      expect(screen.queryByRole("alert"))
        .not.toBeInTheDocument();
    });
  });

  it("prevents duplicate registration while loading", async () => {
    let resolveRegistration!: () => void;

    mocks.registerUser.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        resolveRegistration = resolve;
      }),
    );

    render(<RegisterPage />);

    const user = await fillForm();

    await user.click(registerButton());

    const loadingButton = screen.getByRole("button", {
      name: "Creating Account...",
    });

    expect(loadingButton).toBeDisabled();

    await user.click(loadingButton);

    expect(mocks.registerUser).toHaveBeenCalledTimes(1);

    resolveRegistration();

    await waitFor(() => {
      expect(registerButton()).toBeEnabled();
    });
  });
});
