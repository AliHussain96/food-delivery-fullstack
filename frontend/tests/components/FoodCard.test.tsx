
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
} from "@testing-library/react";

import userEvent from "@testing-library/user-event";

import FoodCard from "@/components/FoodCard";

import { useCart } from "@/context/CartContext";

import type { MenuItem } from "@/types/menu";

vi.mock("@/context/CartContext", () => ({
  useCart: vi.fn(),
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

const useCartMock = vi.mocked(useCart);

const addToCart = vi.fn();

const item = {
  _id: "507f1f77bcf86cd799439011",
  restaurantId: "507f1f77bcf86cd799439012",
  name: "Paneer Tikka",
  description: "Delicious grilled paneer",
  price: 200,
  image: "https://example.com/paneer.jpg",
  category: "Starters",
  isAvailable: true,
} as MenuItem;

function mockCart(
  cart: ReturnType<typeof useCart>["cart"] = [],
) {
  useCartMock.mockReturnValue({
    cart,
    addToCart,
    removeFromCart: vi.fn(),
    increaseQuantity: vi.fn(),
    decreaseQuantity: vi.fn(),
    clearCart: vi.fn(),
    totalItems: cart.reduce(
      (total, item) => total + item.quantity,
      0,
    ),
    totalPrice: cart.reduce(
      (total, item) =>
        total + item.price * item.quantity,
      0,
    ),
    loaded: true,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mockCart();
});

describe("FoodCard", () => {
  it("should display the food name", () => {
    render(<FoodCard item={item} />);

    expect(
      screen.getByRole("heading", {
        name: item.name,
      }),
    ).toBeInTheDocument();
  });

  it("should display the description", () => {
    render(<FoodCard item={item} />);

    expect(
      screen.getByText(item.description),
    ).toBeInTheDocument();
  });

  it("should display the price in rupees", () => {
    render(<FoodCard item={item} />);

    expect(
      screen.getByText("₹200"),
    ).toBeInTheDocument();
  });

  it("should display the food image", () => {
    render(<FoodCard item={item} />);

    expect(
      screen.getByRole("img", {
        name: item.name,
      }),
    ).toHaveAttribute("src", item.image);
  });

  it("should display an enabled Add to Cart button", () => {
    render(<FoodCard item={item} />);

    expect(
      screen.getByRole("button", {
        name: "Add to Cart",
      }),
    ).toBeEnabled();
  });

  it("should add the selected item to the cart", async () => {
    const user = userEvent.setup();

    render(<FoodCard item={item} />);

    await user.click(
      screen.getByRole("button", {
        name: "Add to Cart",
      }),
    );

    expect(addToCart)
      .toHaveBeenCalledExactlyOnceWith(item);
  });

  it("should display the existing cart quantity", () => {
    mockCart([
      {
        _id: item._id,
        name: item.name,
        price: item.price,
        quantity: 3,
      },
    ]);

    render(<FoodCard item={item} />);

    expect(
      screen.getByRole("button", {
        name: "Add More (3 in cart)",
      }),
    ).toBeEnabled();
  });

  it("should allow adding more of an existing item", async () => {
    mockCart([
      {
        _id: item._id,
        name: item.name,
        price: item.price,
        quantity: 2,
      },
    ]);

    const user = userEvent.setup();

    render(<FoodCard item={item} />);

    await user.click(
      screen.getByRole("button", {
        name: "Add More (2 in cart)",
      }),
    );

    expect(addToCart)
      .toHaveBeenCalledExactlyOnceWith(item);
  });

  it("should disable unavailable food items", () => {
    render(
      <FoodCard
        item={{
          ...item,
          isAvailable: false,
        }}
      />,
    );

    expect(
      screen.getByRole("button", {
        name: "Unavailable",
      }),
    ).toBeDisabled();
  });

  it("should prevent adding unavailable items", async () => {
    const user = userEvent.setup();

    render(
      <FoodCard
        item={{
          ...item,
          isAvailable: false,
        }}
      />,
    );

    await user.click(
      screen.getByRole("button", {
        name: "Unavailable",
      }),
    );

    expect(addToCart).not.toHaveBeenCalled();
  });

  it("should ignore unrelated cart items", () => {
    mockCart([
      {
        _id: "different-item",
        name: "Pizza",
        price: 300,
        quantity: 4,
      },
    ]);

    render(<FoodCard item={item} />);

    expect(
      screen.getByRole("button", {
        name: "Add to Cart",
      }),
    ).toBeInTheDocument();
  });

  it("should update the displayed cart quantity", () => {
    const { rerender } = render(
      <FoodCard item={item} />,
    );

    mockCart([
      {
        _id: item._id,
        name: item.name,
        price: item.price,
        quantity: 5,
      },
    ]);

    rerender(<FoodCard item={item} />);

    expect(
      screen.getByRole("button", {
        name: "Add More (5 in cart)",
      }),
    ).toBeInTheDocument();
  });

  it("should prioritize unavailable status over cart quantity", () => {
    mockCart([
      {
        _id: item._id,
        name: item.name,
        price: item.price,
        quantity: 2,
      },
    ]);

    render(
      <FoodCard
        item={{
          ...item,
          isAvailable: false,
        }}
      />,
    );

    expect(
      screen.getByRole("button", {
        name: "Unavailable",
      }),
    ).toBeDisabled();
  });
});
