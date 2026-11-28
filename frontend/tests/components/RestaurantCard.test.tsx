
import {
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  render,
  screen,
} from "@testing-library/react";

import userEvent from "@testing-library/user-event";

import type { ReactNode } from "react";

import RestaurantCard from "@/components/RestaurantCard";

import type { Restaurant } from "@/types/restaurant";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: ReactNode;
    className?: string;
    "aria-label"?: string;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("@/components/OptimizedImage", () => ({
  default: ({
    src,
    alt,
  }: {
    src: string;
    alt: string;
  }) => <img src={src} alt={alt} />,
}));

vi.mock("@/components/FavoriteButton", () => ({
  default: ({
    restaurantId,
    onRemoved,
  }: {
    restaurantId: string;
    onRemoved?: (id: string) => void;
  }) => (
    <button
      type="button"
      data-restaurant-id={restaurantId}
      onClick={() => onRemoved?.(restaurantId)}
    >
      Favorite
    </button>
  ),
}));

const restaurant: Restaurant = {
  _id: "507f1f77bcf86cd799439011",
  name: "Pizza Palace",
  cuisine: "Italian, Pizza",
  rating: 4.5,
  totalReviews: 120,
  deliveryTime: "25-30 min",
  image: "https://example.com/pizza.jpg",
  description: "Fresh and delicious pizzas",
  startingPrice: 199,
  availableMenuItems: 12,
};

describe("RestaurantCard", () => {
  it("should render a restaurant article", () => {
    render(
      <RestaurantCard restaurant={restaurant} />,
    );

    expect(
      screen.getByRole("article"),
    ).toBeInTheDocument();
  });

  it("should display the restaurant name", () => {
    render(
      <RestaurantCard restaurant={restaurant} />,
    );

    expect(
      screen.getByRole("heading", {
        name: restaurant.name,
      }),
    ).toBeInTheDocument();
  });

  it("should display the cuisine", () => {
    render(
      <RestaurantCard restaurant={restaurant} />,
    );

    expect(
      screen.getByText(restaurant.cuisine),
    ).toBeInTheDocument();
  });

  it("should display the description", () => {
    render(
      <RestaurantCard restaurant={restaurant} />,
    );

    expect(
      screen.getByText(restaurant.description),
    ).toBeInTheDocument();
  });

  it("should display a fallback description", () => {
    render(
      <RestaurantCard
        restaurant={{
          ...restaurant,
          description: "",
        }}
      />,
    );

    expect(
      screen.getByText(
        "Discover delicious food and explore the menu.",
      ),
    ).toBeInTheDocument();
  });

  it("should display the restaurant image", () => {
    render(
      <RestaurantCard restaurant={restaurant} />,
    );

    expect(
      screen.getByRole("img", {
        name: restaurant.name,
      }),
    ).toHaveAttribute(
      "src",
      restaurant.image,
    );
  });

  it("should display the rating", () => {
    render(
      <RestaurantCard restaurant={restaurant} />,
    );

    expect(
      screen.getByText("⭐ 4.5"),
    ).toBeInTheDocument();
  });

  it("should display the total review count", () => {
    render(
      <RestaurantCard restaurant={restaurant} />,
    );

    expect(
      screen.getByText("(120 reviews)"),
    ).toBeInTheDocument();
  });

  it("should default missing rating and reviews to zero", () => {
    render(
      <RestaurantCard
        restaurant={{
          ...restaurant,
          rating: undefined,
          totalReviews: undefined,
        } as unknown as Restaurant}
      />,
    );

    expect(
      screen.getByText("⭐ 0"),
    ).toBeInTheDocument();

    expect(
      screen.getByText("(0 reviews)"),
    ).toBeInTheDocument();
  });

  it("should display the delivery time", () => {
    render(
      <RestaurantCard restaurant={restaurant} />,
    );

    expect(
      screen.getByText(restaurant.deliveryTime),
    ).toBeInTheDocument();
  });

  it("should link the restaurant image to its details page", () => {
    render(
      <RestaurantCard restaurant={restaurant} />,
    );

    expect(
      screen.getByRole("link", {
        name: `View ${restaurant.name}`,
      }),
    ).toHaveAttribute(
      "href",
      `/restaurants/${restaurant._id}`,
    );
  });

  it("should link the restaurant name to its details page", () => {
    render(
      <RestaurantCard restaurant={restaurant} />,
    );

    expect(
      screen.getByRole("link", {
        name: restaurant.name,
      }),
    ).toHaveAttribute(
      "href",
      `/restaurants/${restaurant._id}`,
    );
  });

  it("should provide an explore menu link", () => {
    render(
      <RestaurantCard restaurant={restaurant} />,
    );

    expect(
      screen.getByRole("link", {
        name: `Explore ${restaurant.name} menu`,
      }),
    ).toHaveAttribute(
      "href",
      `/restaurants/${restaurant._id}`,
    );
  });

  it("should display the starting price", () => {
    render(
      <RestaurantCard restaurant={restaurant} />,
    );

    expect(
      screen.getByText("Starting from"),
    ).toBeInTheDocument();

    expect(
      screen.getByText("₹199"),
    ).toBeInTheDocument();
  });

  it("should format decimal starting prices", () => {
    render(
      <RestaurantCard
        restaurant={{
          ...restaurant,
          startingPrice: 149.5,
        }}
      />,
    );

    expect(
      screen.getByText("₹149.5"),
    ).toBeInTheDocument();
  });

  it("should format large prices using Indian grouping", () => {
    render(
      <RestaurantCard
        restaurant={{
          ...restaurant,
          startingPrice: 123456,
        }}
      />,
    );

    expect(
      screen.getByText("₹1,23,456"),
    ).toBeInTheDocument();
  });

  it("should support a zero starting price", () => {
    render(
      <RestaurantCard
        restaurant={{
          ...restaurant,
          startingPrice: 0,
        }}
      />,
    );

    expect(
      screen.getByText("₹0"),
    ).toBeInTheDocument();
  });

  it.each([
    undefined,
    NaN,
    Infinity,
    -Infinity,
  ])(
    "should hide invalid starting price: %s",
    (startingPrice) => {
      render(
        <RestaurantCard
          restaurant={{
            ...restaurant,
            startingPrice,
          } as Restaurant}
        />,
      );

      expect(
        screen.queryByText("Starting from"),
      ).not.toBeInTheDocument();
    },
  );

  it("should display multiple available menu items", () => {
    render(
      <RestaurantCard restaurant={restaurant} />,
    );

    expect(
      screen.getByText("12 items available"),
    ).toBeInTheDocument();
  });

  it("should use singular text for one menu item", () => {
    render(
      <RestaurantCard
        restaurant={{
          ...restaurant,
          availableMenuItems: 1,
        }}
      />,
    );

    expect(
      screen.getByText("1 item available"),
    ).toBeInTheDocument();
  });

  it("should display a message when no menu items are available", () => {
    render(
      <RestaurantCard
        restaurant={{
          ...restaurant,
          availableMenuItems: 0,
        }}
      />,
    );

    expect(
      screen.getByText(
        "No menu items currently available",
      ),
    ).toBeInTheDocument();
  });

  it("should hide unavailable menu statistics", () => {
    render(
      <RestaurantCard
        restaurant={{
          ...restaurant,
          startingPrice: undefined,
          availableMenuItems: undefined,
        } as Restaurant}
      />,
    );

    expect(
      screen.queryByText("Starting from"),
    ).not.toBeInTheDocument();

    expect(
      screen.queryByText(/items? available/i),
    ).not.toBeInTheDocument();
  });

  it("should pass the restaurant ID to FavoriteButton", () => {
    render(
      <RestaurantCard restaurant={restaurant} />,
    );

    expect(
      screen.getByRole("button", {
        name: "Favorite",
      }),
    ).toHaveAttribute(
      "data-restaurant-id",
      restaurant._id,
    );
  });

  it("should forward the favorite removal callback", async () => {
    const user = userEvent.setup();

    const onFavoriteRemoved = vi.fn();

    render(
      <RestaurantCard
        restaurant={restaurant}
        onFavoriteRemoved={onFavoriteRemoved}
      />,
    );

    await user.click(
      screen.getByRole("button", {
        name: "Favorite",
      }),
    );

    expect(onFavoriteRemoved)
      .toHaveBeenCalledExactlyOnceWith(
        restaurant._id,
      );
  });
});
