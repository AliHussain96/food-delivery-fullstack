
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

import MenuItemCard from "@/components/MenuItemCard";

import { useCart } from "@/context/CartContext";

import type { MenuItem } from "@/types/menu";

vi.mock("@/context/CartContext", () => ({
  useCart: vi.fn(),
}));

vi.mock("@/components/OptimizedImage", () => ({
  default: ({
    src,
    alt,
    sizes,
  }: {
    src: string;
    alt: string;
    sizes: string;
  }) => (
    <img
      src={src}
      alt={alt}
      sizes={sizes}
    />
  ),
}));

const useCartMock = vi.mocked(useCart);

const addToCart = vi.fn();

const item = {
  _id: "507f1f77bcf86cd799439011",
  restaurantId: "507f1f77bcf86cd799439012",
  name: "Dal Makhani",
  description: "Creamy black lentils",
  price: 150,
  image: "https://example.com/dal.jpg",
  category: "Main Course",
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
    totalItems: 0,
    totalPrice: 0,
    loaded: true,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mockCart();
});

describe("MenuItemCard", () => {
  it("should display the menu item name", () => {
    render(<MenuItemCard item={item} />);

    expect(
      screen.getByRole("heading", {
        name: item.name,
      }),
    ).toBeInTheDocument();
  });

  it("should display the description", () => {
    render(<MenuItemCard item={item} />);

    expect(
      screen.getByText(item.description),
    ).toBeInTheDocument();
  });

  it("should display the menu item price", () => {
    render(<MenuItemCard item={item} />);

    expect(
      screen.getByText("₹150"),
    ).toBeInTheDocument();
  });

  it("should render the correct image", () => {
    render(<MenuItemCard item={item} />);

    expect(
      screen.getByRole("img", {
        name: item.name,
      }),
    ).toHaveAttribute("src", item.image);
  });

  it("should provide the correct image size", () => {
    render(<MenuItemCard item={item} />);

    expect(
      screen.getByRole("img"),
    ).toHaveAttribute("sizes", "112px");
  });

  it("should display an enabled Add to Cart button", () => {
    render(<MenuItemCard item={item} />);

    expect(
      screen.getByRole("button", {
        name: "Add to Cart",
      }),
    ).toBeEnabled();
  });

  it("should add the correct menu item", async () => {
    const user = userEvent.setup();

    render(<MenuItemCard item={item} />);

    await user.click(
      screen.getByRole("button", {
        name: "Add to Cart",
      }),
    );

    expect(addToCart)
      .toHaveBeenCalledExactlyOnceWith(item);
  });

  it("should display the existing quantity", () => {
    mockCart([
      {
        _id: item._id,
        name: item.name,
        price: item.price,
        quantity: 4,
      },
    ]);

    render(<MenuItemCard item={item} />);

    expect(
      screen.getByRole("button", {
        name: "Add More (4 in cart)",
      }),
    ).toBeInTheDocument();
  });

  it("should support adding more items", async () => {
    mockCart([
      {
        _id: item._id,
        name: item.name,
        price: item.price,
        quantity: 2,
      },
    ]);

    const user = userEvent.setup();

    render(<MenuItemCard item={item} />);

    await user.click(
      screen.getByRole("button", {
        name: "Add More (2 in cart)",
      }),
    );

    expect(addToCart)
      .toHaveBeenCalledExactlyOnceWith(item);
  });

  it("should disable unavailable items", () => {
    render(
      <MenuItemCard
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

  it("should prevent unavailable items from being added", async () => {
    const user = userEvent.setup();

    render(
      <MenuItemCard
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
        _id: "other-item",
        name: "Burger",
        price: 100,
        quantity: 5,
      },
    ]);

    render(<MenuItemCard item={item} />);

    expect(
      screen.getByRole("button", {
        name: "Add to Cart",
      }),
    ).toBeInTheDocument();
  });

  it("should update when cart quantity changes", () => {
    const { rerender } = render(
      <MenuItemCard item={item} />,
    );

    mockCart([
      {
        _id: item._id,
        name: item.name,
        price: item.price,
        quantity: 6,
      },
    ]);

    rerender(<MenuItemCard item={item} />);

    expect(
      screen.getByRole("button", {
        name: "Add More (6 in cart)",
      }),
    ).toBeInTheDocument();
  });

  it("should prioritize unavailable status", () => {
    mockCart([
      {
        _id: item._id,
        name: item.name,
        price: item.price,
        quantity: 2,
      },
    ]);

    render(
      <MenuItemCard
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
