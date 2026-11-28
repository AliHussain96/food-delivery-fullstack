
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
} from "@testing-library/react";

import type { ReactNode } from "react";

import {
  CartProvider,
  useCart,
  type CartItem,
} from "@/context/CartContext";

import {
  useAuth,
} from "@/context/AuthContext";

import type {
  AuthUser,
} from "@/services/authService";

// ======================================
// MOCK AUTH CONTEXT
// ======================================

vi.mock("@/context/AuthContext", () => ({
  useAuth: vi.fn(),
}));

const useAuthMock =
  vi.mocked(useAuth);

const customer: AuthUser = {
  _id: "507f1f77bcf86cd799439011",
  name: "Test Customer",
  email: "customer@example.com",
  role: "customer",
};

const otherCustomer: AuthUser = {
  ...customer,
  _id: "507f1f77bcf86cd799439012",
  email: "other@example.com",
};

const GUEST_KEY =
  "foodnest_guest_cart";

const CUSTOMER_KEY =
  `foodnest_cart_${customer._id}`;

const OTHER_CUSTOMER_KEY =
  `foodnest_cart_${otherCustomer._id}`;

const firstItem = {
  _id: "menu-item-1",
  name: "Paneer Tikka",
  price: 200,
  image: "https://example.com/paneer.jpg",
  restaurantId: "restaurant-1",
};

const secondItem = {
  _id: "menu-item-2",
  name: "Dal Makhani",
  price: 150,
  restaurantId: "restaurant-1",
};

const refreshUser = vi.fn(
  async () => {},
);

const clearUser = vi.fn();

function setAuth(
  user: AuthUser | null,
  authLoading = false,
) {
  useAuthMock.mockReturnValue({
    user,
    authLoading,
    refreshUser,
    clearUser,
  });
}

function wrapper({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <CartProvider>
      {children}
    </CartProvider>
  );
}

function renderCart() {
  return renderHook(
    () => useCart(),
    { wrapper },
  );
}

function saveCart(
  key: string,
  items: CartItem[],
) {
  localStorage.setItem(
    key,
    JSON.stringify(items),
  );
}

beforeEach(() => {
  localStorage.clear();

  useAuthMock.mockReset();

  setAuth(null);
});

// ======================================
// INITIAL CART STATE
// ======================================

describe("Initial cart state", () => {
  it("should initialize an empty guest cart", () => {
    const { result } = renderCart();

    expect(result.current.cart)
      .toEqual([]);

    expect(result.current.totalItems)
      .toBe(0);

    expect(result.current.totalPrice)
      .toBe(0);

    expect(result.current.loaded)
      .toBe(true);
  });

  it("should wait for authentication before loading the cart", () => {
    setAuth(null, true);

    const { result } = renderCart();

    expect(result.current.loaded)
      .toBe(false);

    expect(result.current.cart)
      .toEqual([]);
  });

  it("should load the existing guest cart", () => {
    saveCart(GUEST_KEY, [
      {
        ...firstItem,
        quantity: 2,
      },
    ]);

    const { result } = renderCart();

    expect(result.current.cart)
      .toHaveLength(1);

    expect(result.current.totalItems)
      .toBe(2);

    expect(result.current.totalPrice)
      .toBe(400);
  });

  it("should load the authenticated user's cart", () => {
    setAuth(customer);

    saveCart(CUSTOMER_KEY, [
      {
        ...secondItem,
        quantity: 3,
      },
    ]);

    const { result } = renderCart();

    expect(result.current.cart)
      .toEqual([
        {
          ...secondItem,
          quantity: 3,
        },
      ]);
  });

  it("should prevent cart updates during authentication loading", () => {
    setAuth(null, true);

    const { result } = renderCart();

    act(() => {
      result.current.addToCart(firstItem);
    });

    expect(result.current.cart)
      .toEqual([]);

    expect(
      localStorage.getItem(GUEST_KEY),
    ).toBeNull();
  });
});

// ======================================
// ADD TO CART
// ======================================

describe("Add to cart", () => {
  it("should add a new item with quantity one", () => {
    const { result } = renderCart();

    act(() => {
      result.current.addToCart(firstItem);
    });

    expect(result.current.cart)
      .toEqual([
        {
          ...firstItem,
          quantity: 1,
        },
      ]);
  });

  it("should increase quantity for duplicate items", () => {
    const { result } = renderCart();

    act(() => {
      result.current.addToCart(firstItem);
      result.current.addToCart(firstItem);
    });

    expect(result.current.cart)
      .toHaveLength(1);

    expect(
      result.current.cart[0].quantity,
    ).toBe(2);
  });

  it("should support multiple different items", () => {
    const { result } = renderCart();

    act(() => {
      result.current.addToCart(firstItem);
      result.current.addToCart(secondItem);
    });

    expect(result.current.cart)
      .toHaveLength(2);

    expect(result.current.totalItems)
      .toBe(2);
  });

  it("should preserve item metadata", () => {
    const { result } = renderCart();

    act(() => {
      result.current.addToCart(firstItem);
    });

    expect(result.current.cart[0])
      .toMatchObject({
        name: firstItem.name,
        image: firstItem.image,
        restaurantId:
          firstItem.restaurantId,
      });
  });

  it("should preserve the existing item price when increasing quantity", () => {
    const { result } = renderCart();

    act(() => {
      result.current.addToCart(firstItem);

      result.current.addToCart({
        ...firstItem,
        price: 250,
      });
    });

    expect(result.current.cart[0].price)
      .toBe(200);

    expect(result.current.totalPrice)
      .toBe(400);
  });
});

// ======================================
// QUANTITY MANAGEMENT
// ======================================

describe("Cart quantity management", () => {
  it("should increase item quantity", () => {
    const { result } = renderCart();

    act(() => {
      result.current.addToCart(firstItem);

      result.current.increaseQuantity(
        firstItem._id,
      );
    });

    expect(result.current.cart[0].quantity)
      .toBe(2);
  });

  it("should decrease item quantity", () => {
    const { result } = renderCart();

    act(() => {
      result.current.addToCart(firstItem);
      result.current.addToCart(firstItem);

      result.current.decreaseQuantity(
        firstItem._id,
      );
    });

    expect(result.current.cart[0].quantity)
      .toBe(1);
  });

  it("should remove an item when quantity reaches zero", () => {
    const { result } = renderCart();

    act(() => {
      result.current.addToCart(firstItem);

      result.current.decreaseQuantity(
        firstItem._id,
      );
    });

    expect(result.current.cart)
      .toEqual([]);

    expect(result.current.totalItems)
      .toBe(0);
  });

  it("should not create negative quantities", () => {
    const { result } = renderCart();

    act(() => {
      result.current.addToCart(firstItem);

      result.current.decreaseQuantity(
        firstItem._id,
      );

      result.current.decreaseQuantity(
        firstItem._id,
      );
    });

    expect(result.current.cart)
      .toEqual([]);
  });

  it("should ignore unknown item IDs", () => {
    const { result } = renderCart();

    act(() => {
      result.current.addToCart(firstItem);

      result.current.increaseQuantity(
        "unknown-id",
      );

      result.current.decreaseQuantity(
        "unknown-id",
      );
    });

    expect(result.current.cart[0].quantity)
      .toBe(1);
  });

  it("should only update the selected item", () => {
    const { result } = renderCart();

    act(() => {
      result.current.addToCart(firstItem);
      result.current.addToCart(secondItem);

      result.current.increaseQuantity(
        firstItem._id,
      );
    });

    expect(result.current.cart[0].quantity)
      .toBe(2);

    expect(result.current.cart[1].quantity)
      .toBe(1);
  });
});

// ======================================
// REMOVE AND CLEAR CART
// ======================================

describe("Remove and clear cart", () => {
  it("should remove a selected item", () => {
    const { result } = renderCart();

    act(() => {
      result.current.addToCart(firstItem);
      result.current.addToCart(secondItem);

      result.current.removeFromCart(
        firstItem._id,
      );
    });

    expect(result.current.cart)
      .toEqual([
        {
          ...secondItem,
          quantity: 1,
        },
      ]);
  });

  it("should ignore unknown removal IDs", () => {
    const { result } = renderCart();

    act(() => {
      result.current.addToCart(firstItem);

      result.current.removeFromCart(
        "unknown-id",
      );
    });

    expect(result.current.cart)
      .toHaveLength(1);
  });

  it("should clear the entire cart", () => {
    const { result } = renderCart();

    act(() => {
      result.current.addToCart(firstItem);
      result.current.addToCart(secondItem);

      result.current.clearCart();
    });

    expect(result.current.cart)
      .toEqual([]);

    expect(result.current.totalItems)
      .toBe(0);

    expect(result.current.totalPrice)
      .toBe(0);
  });

  it("should safely clear an empty cart", () => {
    const { result } = renderCart();

    act(() => {
      result.current.clearCart();
    });

    expect(result.current.cart)
      .toEqual([]);
  });
});

// ======================================
// CART TOTALS
// ======================================

describe("Cart totals", () => {
  it("should calculate total item quantities", () => {
    const { result } = renderCart();

    act(() => {
      result.current.addToCart(firstItem);
      result.current.addToCart(firstItem);
      result.current.addToCart(secondItem);
    });

    expect(result.current.totalItems)
      .toBe(3);
  });

  it("should calculate the total cart price", () => {
    const { result } = renderCart();

    act(() => {
      result.current.addToCart(firstItem);
      result.current.addToCart(firstItem);
      result.current.addToCart(secondItem);
    });

    expect(result.current.totalPrice)
      .toBe(550);
  });

  it("should recalculate totals after quantity decreases", () => {
    const { result } = renderCart();

    act(() => {
      result.current.addToCart(firstItem);
      result.current.addToCart(firstItem);
      result.current.addToCart(secondItem);

      result.current.decreaseQuantity(
        firstItem._id,
      );
    });

    expect(result.current.totalItems)
      .toBe(2);

    expect(result.current.totalPrice)
      .toBe(350);
  });

  it("should support zero-price items", () => {
    const { result } = renderCart();

    act(() => {
      result.current.addToCart({
        ...firstItem,
        price: 0,
      });
    });

    expect(result.current.totalItems)
      .toBe(1);

    expect(result.current.totalPrice)
      .toBe(0);
  });

  it("should support decimal prices", () => {
    const { result } = renderCart();

    act(() => {
      result.current.addToCart({
        ...firstItem,
        price: 99.99,
      });

      result.current.increaseQuantity(
        firstItem._id,
      );
    });

    expect(result.current.totalPrice)
      .toBeCloseTo(199.98, 2);
  });
});

// ======================================
// LOCAL STORAGE PERSISTENCE
// ======================================

describe("Cart persistence", () => {
  it("should save guest cart changes", () => {
    const { result } = renderCart();

    act(() => {
      result.current.addToCart(firstItem);
    });

    const saved = JSON.parse(
      localStorage.getItem(GUEST_KEY)!,
    );

    expect(saved).toEqual([
      {
        ...firstItem,
        quantity: 1,
      },
    ]);
  });

  it("should save authenticated cart changes", () => {
    setAuth(customer);

    const { result } = renderCart();

    act(() => {
      result.current.addToCart(firstItem);
    });

    expect(
      localStorage.getItem(CUSTOMER_KEY),
    ).not.toBeNull();

    expect(
      localStorage.getItem(GUEST_KEY),
    ).toBeNull();
  });

  it("should restore cart after remounting", () => {
    const first = renderCart();

    act(() => {
      first.result.current.addToCart(
        firstItem,
      );
    });

    first.unmount();

    const second = renderCart();

    expect(second.result.current.cart)
      .toEqual([
        {
          ...firstItem,
          quantity: 1,
        },
      ]);
  });

  it("should persist an empty cart after clearing", () => {
    const { result } = renderCart();

    act(() => {
      result.current.addToCart(firstItem);
      result.current.clearCart();
    });

    expect(
      localStorage.getItem(GUEST_KEY),
    ).toBe("[]");
  });
});

// ======================================
// USER CART ISOLATION
// ======================================

describe("Cart user isolation", () => {
  it("should isolate guest and authenticated carts", () => {
    saveCart(GUEST_KEY, [
      {
        ...firstItem,
        quantity: 1,
      },
    ]);

    saveCart(CUSTOMER_KEY, [
      {
        ...secondItem,
        quantity: 2,
      },
    ]);

    const { result, rerender } =
      renderCart();

    expect(result.current.cart[0]._id)
      .toBe(firstItem._id);

    setAuth(customer);

    rerender();

    expect(result.current.cart[0]._id)
      .toBe(secondItem._id);

    expect(result.current.totalItems)
      .toBe(2);
  });

  it("should isolate carts belonging to different users", () => {
    saveCart(CUSTOMER_KEY, [
      {
        ...firstItem,
        quantity: 1,
      },
    ]);

    saveCart(OTHER_CUSTOMER_KEY, [
      {
        ...secondItem,
        quantity: 3,
      },
    ]);

    setAuth(customer);

    const { result, rerender } =
      renderCart();

    expect(result.current.cart[0]._id)
      .toBe(firstItem._id);

    setAuth(otherCustomer);

    rerender();

    expect(result.current.cart[0]._id)
      .toBe(secondItem._id);

    expect(result.current.totalItems)
      .toBe(3);
  });

  it("should restore the guest cart after logout", () => {
    saveCart(GUEST_KEY, [
      {
        ...firstItem,
        quantity: 1,
      },
    ]);

    saveCart(CUSTOMER_KEY, [
      {
        ...secondItem,
        quantity: 1,
      },
    ]);

    setAuth(customer);

    const { result, rerender } =
      renderCart();

    setAuth(null);

    rerender();

    expect(result.current.cart[0]._id)
      .toBe(firstItem._id);
  });

  it("should not clear another user's cart", () => {
    saveCart(OTHER_CUSTOMER_KEY, [
      {
        ...secondItem,
        quantity: 2,
      },
    ]);

    setAuth(customer);

    const { result } = renderCart();

    act(() => {
      result.current.clearCart();
    });

    const saved = JSON.parse(
      localStorage.getItem(
        OTHER_CUSTOMER_KEY,
      )!,
    );

    expect(saved).toHaveLength(1);

    expect(saved[0].quantity)
      .toBe(2);
  });
});

// ======================================
// CROSS-TAB SYNCHRONIZATION
// ======================================

describe("Cart synchronization", () => {
  it("should synchronize storage events", () => {
    const { result } = renderCart();

    act(() => {
      saveCart(GUEST_KEY, [
        {
          ...firstItem,
          quantity: 3,
        },
      ]);

      window.dispatchEvent(
        new StorageEvent("storage", {
          key: GUEST_KEY,
        }),
      );
    });

    expect(result.current.totalItems)
      .toBe(3);
  });

  it("should synchronize same-tab cart changes", () => {
    const first = renderCart();
    const second = renderCart();

    act(() => {
      first.result.current.addToCart(
        firstItem,
      );
    });

    expect(second.result.current.cart)
      .toEqual([
        {
          ...firstItem,
          quantity: 1,
        },
      ]);
  });

  it("should ignore unrelated storage events", () => {
    const { result } = renderCart();

    const originalCart =
      result.current.cart;

    act(() => {
      localStorage.setItem(
        "unrelated-key",
        "test",
      );

      window.dispatchEvent(
        new StorageEvent("storage", {
          key: "unrelated-key",
        }),
      );
    });

    expect(result.current.cart)
      .toBe(originalCart);
  });

  it("should handle localStorage clear events", () => {
    saveCart(GUEST_KEY, [
      {
        ...firstItem,
        quantity: 2,
      },
    ]);

    const { result } = renderCart();

    act(() => {
      localStorage.clear();

      window.dispatchEvent(
        new StorageEvent("storage", {
          key: null,
        }),
      );
    });

    expect(result.current.cart)
      .toEqual([]);
  });
});

// ======================================
// STORED CART VALIDATION
// ======================================

describe("Stored cart validation", () => {
  it("should handle malformed JSON", () => {
    localStorage.setItem(
      GUEST_KEY,
      "invalid-json",
    );

    const { result } = renderCart();

    expect(result.current.cart)
      .toEqual([]);
  });

  it.each([
    null,
    {},
    "invalid",
    123,
  ])(
    "should reject non-array stored cart data: %j",
    (data) => {
      localStorage.setItem(
        GUEST_KEY,
        JSON.stringify(data),
      );

      const { result } = renderCart();

      expect(result.current.cart)
        .toEqual([]);
    },
  );

  it.each([
    { quantity: 0 },
    { quantity: -1 },
    { quantity: 1.5 },
    { quantity: "2" },
    { price: -100 },
    { price: "200" },
    { price: null },
    { _id: null },
    { name: null },
  ])(
    "should filter invalid cart items: %j",
    (overrides) => {
      localStorage.setItem(
        GUEST_KEY,
        JSON.stringify([
          {
            ...firstItem,
            quantity: 1,
            ...overrides,
          },
        ]),
      );

      const { result } = renderCart();

      expect(result.current.cart)
        .toEqual([]);
    },
  );

  it("should preserve valid items while filtering invalid items", () => {
    localStorage.setItem(
      GUEST_KEY,
      JSON.stringify([
        {
          ...firstItem,
          quantity: 2,
        },
        null,
        {
          ...secondItem,
          quantity: -1,
        },
      ]),
    );

    const { result } = renderCart();

    expect(result.current.cart)
      .toHaveLength(1);

    expect(result.current.totalPrice)
      .toBe(400);
  });
});

// ======================================
// STORAGE FAILURE HANDLING
// ======================================

describe("Cart storage failure handling", () => {
  it("should handle localStorage read failures", () => {
    vi.spyOn(
      Storage.prototype,
      "getItem",
    ).mockImplementation(() => {
      throw new Error("Storage unavailable");
    });

    const { result } = renderCart();

    expect(result.current.cart)
      .toEqual([]);
  });

  it("should safely handle localStorage write failures", () => {
    const { result } = renderCart();

    const logger = vi.spyOn(
      console,
      "error",
    ).mockImplementation(() => {});

    vi.spyOn(
      Storage.prototype,
      "setItem",
    ).mockImplementation(() => {
      throw new Error("Storage full");
    });

    expect(() => {
      act(() => {
        result.current.addToCart(
          firstItem,
        );
      });
    }).not.toThrow();

    expect(result.current.cart)
      .toEqual([]);

    expect(logger).toHaveBeenCalled();
  });
});

// ======================================
// CONTEXT SAFETY
// ======================================

describe("Cart context safety", () => {
  it("should require CartProvider", () => {
    expect(() =>
      renderHook(() => useCart()),
    ).toThrow(
      "useCart must be used inside CartProvider",
    );
  });

  it("should preserve the cart snapshot across rerenders", () => {
    const { result, rerender } =
      renderCart();

    const originalCart =
      result.current.cart;

    rerender();

    expect(result.current.cart)
      .toBe(originalCart);
  });
});
