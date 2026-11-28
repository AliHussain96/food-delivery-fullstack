
import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  render,
  screen,
  within,
} from "@testing-library/react";

import userEvent from "@testing-library/user-event";

import type {
  ComponentProps,
} from "react";

import Navbar from "@/components/Navbar";

import { useAuth } from "@/context/AuthContext";

import { usePathname } from "next/navigation";

import type {
  AuthUser,
} from "@/services/authService";

vi.mock("next/link", () => ({
  default: ({
    children,
    ...props
  }: ComponentProps<"a">) => (
    <a {...props}>{children}</a>
  ),
}));

vi.mock("next/navigation", () => ({
  usePathname: vi.fn(),
}));

vi.mock("@/context/AuthContext", () => ({
  useAuth: vi.fn(),
}));

vi.mock("@/components/AuthNav", () => ({
  default: () => (
    <div data-testid="auth-nav">
      Authentication Navigation
    </div>
  ),
}));

vi.mock("@/components/LocationSelector", () => ({
  default: () => (
    <button type="button">
      Select Location
    </button>
  ),
}));

vi.mock(
  "@/components/notifications/NotificationBell",
  () => ({
    default: () => (
      <button type="button">
        Notifications
      </button>
    ),
  }),
);

const useAuthMock = vi.mocked(useAuth);

const usePathnameMock = vi.mocked(usePathname);

const customer = {
  _id: "507f1f77bcf86cd799439011",
  name: "Test Customer",
  email: "customer@example.com",
  role: "customer",
} as AuthUser;

function mockAuth(
  user: AuthUser | null = null,
) {
  useAuthMock.mockReturnValue({
    user,
    authLoading: false,
    refreshUser: vi.fn(async () => {}),
    clearUser: vi.fn(),
  });
}

function openMenuButton() {
  return screen.getByRole("button", {
    name: "Open navigation menu",
  });
}

function getMobileMenu() {
  const menu = document.getElementById(
    "mobile-navigation",
  );

  expect(menu).not.toBeNull();

  return within(menu!);
}

beforeEach(() => {
  vi.clearAllMocks();

  mockAuth();

  usePathnameMock.mockReturnValue("/");
});

// ======================================
// BASIC NAVIGATION
// ======================================

describe("Navbar navigation", () => {
  it("should render the navigation header", () => {
    render(<Navbar />);

    expect(
      screen.getByRole("banner"),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("navigation"),
    ).toBeInTheDocument();
  });

  it("should link the FoodNest logo to home", () => {
    render(<Navbar />);

    expect(
      screen.getByRole("link", {
        name: /FoodNest/i,
      }),
    ).toHaveAttribute("href", "/");
  });

  it.each([
    ["Home", "/"],
    ["Restaurants", "/restaurants"],
    ["Favorites", "/favorites"],
    ["Cart", "/cart"],
    ["Orders", "/orders"],
  ])(
    "should render the %s navigation link",
    (name, href) => {
      render(<Navbar />);

      expect(
        screen.getByRole("link", {
          name: new RegExp(name, "i"),
        }),
      ).toHaveAttribute("href", href);
    },
  );

  it("should render the location selector", () => {
    render(<Navbar />);

    expect(
      screen.getByRole("button", {
        name: "Select Location",
      }),
    ).toBeInTheDocument();
  });

  it("should render authentication navigation", () => {
    render(<Navbar />);

    expect(
      screen.getByTestId("auth-nav"),
    ).toBeInTheDocument();
  });
});

// ======================================
// ACTIVE NAVIGATION
// ======================================

describe("Navbar active routes", () => {
  it.each([
    ["/", "Home"],
    ["/restaurants", "Restaurants"],
    ["/restaurants/123", "Restaurants"],
    ["/favorites", "Favorites"],
    ["/cart", "Cart"],
    ["/orders", "Orders"],
    ["/orders/123", "Orders"],
  ])(
    "should highlight the correct link for %s",
    (pathname, name) => {
      usePathnameMock.mockReturnValue(pathname);

      render(<Navbar />);

      expect(
        screen.getByRole("link", {
          name: new RegExp(name, "i"),
        }),
      ).toHaveAttribute(
        "aria-current",
        "page",
      );
    },
  );

  it("should not highlight home on nested routes", () => {
    usePathnameMock.mockReturnValue(
      "/restaurants/123",
    );

    render(<Navbar />);

    expect(
      screen.getByRole("link", {
        name: /Home/i,
      }),
    ).not.toHaveAttribute("aria-current");
  });

  it("should not match unrelated route prefixes", () => {
    usePathnameMock.mockReturnValue(
      "/restaurants-other",
    );

    render(<Navbar />);

    expect(
      screen.getByRole("link", {
        name: /Restaurants/i,
      }),
    ).not.toHaveAttribute("aria-current");
  });

  it("should update active navigation when pathname changes", () => {
    const { rerender } = render(<Navbar />);

    usePathnameMock.mockReturnValue("/cart");

    rerender(<Navbar />);

    expect(
      screen.getByRole("link", {
        name: /Cart/i,
      }),
    ).toHaveAttribute(
      "aria-current",
      "page",
    );

    expect(
      screen.getByRole("link", {
        name: /Home/i,
      }),
    ).not.toHaveAttribute("aria-current");
  });
});

// ======================================
// ROLE-BASED NAVIGATION
// ======================================

describe("Navbar role-based navigation", () => {
  it("should hide notifications for guests", () => {
    render(<Navbar />);

    expect(
      screen.queryByRole("button", {
        name: "Notifications",
      }),
    ).not.toBeInTheDocument();
  });

  it("should display notifications for authenticated users", () => {
    mockAuth(customer);

    render(<Navbar />);

    expect(
      screen.getByRole("button", {
        name: "Notifications",
      }),
    ).toBeInTheDocument();
  });

  it("should display the restaurant owner dashboard", () => {
    mockAuth({
      ...customer,
      role: "restaurant_owner",
    });

    render(<Navbar />);

    expect(
      screen.getByRole("link", {
        name: /Dashboard/i,
      }),
    ).toHaveAttribute(
      "href",
      "/owner/dashboard",
    );
  });

  it("should display the delivery partner dashboard", () => {
    mockAuth({
      ...customer,
      role: "delivery_partner",
    });

    render(<Navbar />);

    expect(
      screen.getByRole("link", {
        name: /Delivery Dashboard/i,
      }),
    ).toHaveAttribute(
      "href",
      "/delivery/dashboard",
    );
  });

  it.each([
    "customer",
    "admin",
  ] as const)(
    "should hide owner and delivery dashboards for %s",
    (role) => {
      mockAuth({
        ...customer,
        role,
      });

      render(<Navbar />);

      expect(
        screen.queryByRole("link", {
          name: /Dashboard/i,
        }),
      ).not.toBeInTheDocument();
    },
  );

  it("should hide the delivery dashboard for owners", () => {
    mockAuth({
      ...customer,
      role: "restaurant_owner",
    });

    render(<Navbar />);

    expect(
      screen.queryByRole("link", {
        name: /Delivery Dashboard/i,
      }),
    ).not.toBeInTheDocument();
  });
});

// ======================================
// MOBILE NAVIGATION
// ======================================

describe("Navbar mobile navigation", () => {
  it("should initially close the mobile menu", () => {
    render(<Navbar />);

    expect(openMenuButton()).toHaveAttribute(
      "aria-expanded",
      "false",
    );

    expect(
      document.getElementById("mobile-navigation"),
    ).toBeNull();
  });

  it("should open the mobile navigation menu", async () => {
    const user = userEvent.setup();

    render(<Navbar />);

    await user.click(openMenuButton());

    expect(
      screen.getByRole("button", {
        name: "Close navigation menu",
      }),
    ).toHaveAttribute(
      "aria-expanded",
      "true",
    );

    expect(
      document.getElementById("mobile-navigation"),
    ).toBeInTheDocument();
  });

  it("should close the mobile navigation menu", async () => {
    const user = userEvent.setup();

    render(<Navbar />);

    await user.click(openMenuButton());

    await user.click(
      screen.getByRole("button", {
        name: "Close navigation menu",
      }),
    );

    expect(
      document.getElementById("mobile-navigation"),
    ).toBeNull();
  });

  it("should provide accessible menu controls", () => {
    render(<Navbar />);

    expect(openMenuButton()).toHaveAttribute(
      "aria-controls",
      "mobile-navigation",
    );
  });

  it("should render all mobile navigation links", async () => {
    const user = userEvent.setup();

    render(<Navbar />);

    await user.click(openMenuButton());

    const menu = getMobileMenu();

    for (const name of [
      "Home",
      "Restaurants",
      "Favorites",
      "Cart",
      "Orders",
    ]) {
      expect(
        menu.getByRole("link", {
          name: new RegExp(name, "i"),
        }),
      ).toBeInTheDocument();
    }
  });

  it("should close the menu after selecting a navigation link", async () => {
    const user = userEvent.setup();

    render(<Navbar />);

    await user.click(openMenuButton());

    await user.click(
      getMobileMenu().getByRole("link", {
        name: /Restaurants/i,
      }),
    );

    expect(
      document.getElementById("mobile-navigation"),
    ).toBeNull();
  });

  it("should close the menu when clicking the logo", async () => {
    const user = userEvent.setup();

    render(<Navbar />);

    await user.click(openMenuButton());

    await user.click(
      screen.getByRole("link", {
        name: /FoodNest/i,
      }),
    );

    expect(
      document.getElementById("mobile-navigation"),
    ).toBeNull();
  });

  it("should render mobile authentication navigation", async () => {
    const user = userEvent.setup();

    render(<Navbar />);

    await user.click(openMenuButton());

    expect(
      getMobileMenu().getByTestId("auth-nav"),
    ).toBeInTheDocument();
  });

  it("should render and close the mobile owner dashboard link", async () => {
    mockAuth({
      ...customer,
      role: "restaurant_owner",
    });

    const user = userEvent.setup();

    render(<Navbar />);

    await user.click(openMenuButton());

    const link = getMobileMenu().getByRole(
      "link",
      {
        name: /Owner Dashboard/i,
      },
    );

    expect(link).toHaveAttribute(
      "href",
      "/owner/dashboard",
    );

    await user.click(link);

    expect(
      document.getElementById("mobile-navigation"),
    ).toBeNull();
  });

  it("should render and close the mobile delivery dashboard link", async () => {
    mockAuth({
      ...customer,
      role: "delivery_partner",
    });

    const user = userEvent.setup();

    render(<Navbar />);

    await user.click(openMenuButton());

    const link = getMobileMenu().getByRole(
      "link",
      {
        name: /Delivery Dashboard/i,
      },
    );

    expect(link).toHaveAttribute(
      "href",
      "/delivery/dashboard",
    );

    await user.click(link);

    expect(
      document.getElementById("mobile-navigation"),
    ).toBeNull();
  });
});
