"use client";

import {
  createContext,
  useContext,
  useCallback,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import { useAuth } from "@/context/AuthContext";

// ======================================
// CART TYPES
// ======================================

export interface CartItem {
  _id: string;
  name: string;
  price: number;
  quantity: number;
  image?: string;
  restaurantId?: string;
}

interface CartContextType {
  cart: CartItem[];

  addToCart: (
    item: Omit<CartItem, "quantity">,
  ) => void;

  removeFromCart: (id: string) => void;

  increaseQuantity: (id: string) => void;

  decreaseQuantity: (id: string) => void;

  clearCart: () => void;

  totalItems: number;

  totalPrice: number;

  loaded: boolean;
}

const CartContext =
  createContext<CartContextType | undefined>(
    undefined,
  );

const EMPTY_CART: CartItem[] = [];

const CART_EVENT = "foodnest:cart-changed";

interface CartSnapshot {
  raw: string | null;
  items: CartItem[];
}

const cartCache =
  new Map<string, CartSnapshot>();

// ======================================
// READ CART FROM LOCAL STORAGE
// ======================================

function readCart(key: string): CartItem[] {
  try {
    const raw = localStorage.getItem(key);

    const cached = cartCache.get(key);

    if (cached && cached.raw === raw) {
      return cached.items;
    }

    const parsed: unknown = raw
      ? JSON.parse(raw)
      : [];

    const items: CartItem[] =
      Array.isArray(parsed)
        ? parsed.filter(
            (item): item is CartItem =>
              typeof item === "object" &&
              item !== null &&
              typeof item._id === "string" &&
              typeof item.name === "string" &&
              typeof item.price === "number" &&
              Number.isFinite(item.price) &&
              item.price >= 0 &&
              Number.isInteger(item.quantity) &&
              item.quantity > 0,
          )
        : EMPTY_CART;

    cartCache.set(key, {
      raw,
      items,
    });

    return items;
  } catch {
    return EMPTY_CART;
  }
}

// ======================================
// WRITE CART TO LOCAL STORAGE
// ======================================

function writeCart(
  key: string,
  items: CartItem[],
): void {
  try {
    const raw = JSON.stringify(items);

    localStorage.setItem(key, raw);

    cartCache.set(key, {
      raw,
      items,
    });

    window.dispatchEvent(
      new CustomEvent(CART_EVENT, {
        detail: key,
      }),
    );
  } catch (error) {
    console.error(
      "Failed to save cart:",
      error,
    );
  }
}

// ======================================
// SERVER SNAPSHOT
// ======================================

function getServerSnapshot(): null {
  return null;
}

// ======================================
// CART PROVIDER
// ======================================

export function CartProvider({
  children,
}: {
  children: ReactNode;
}) {
  const { user, authLoading } = useAuth();

  const storageKey = authLoading
    ? null
    : user
      ? `foodnest_cart_${user._id}`
      : "foodnest_guest_cart";

  // ====================================
  // SUBSCRIBE TO CART CHANGES
  // ====================================

  const subscribe = useCallback(
    (callback: () => void) => {
      if (!storageKey) {
        return () => {};
      }

      function handleStorage(
        event: StorageEvent,
      ) {
        if (
          event.key === storageKey ||
          event.key === null
        ) {
          callback();
        }
      }

      function handleCartChange(
        event: Event,
      ) {
        const customEvent =
          event as CustomEvent<string>;

        if (
          customEvent.detail === storageKey
        ) {
          callback();
        }
      }

      window.addEventListener(
        "storage",
        handleStorage,
      );

      window.addEventListener(
        CART_EVENT,
        handleCartChange,
      );

      return () => {
        window.removeEventListener(
          "storage",
          handleStorage,
        );

        window.removeEventListener(
          CART_EVENT,
          handleCartChange,
        );
      };
    },
    [storageKey],
  );

  // ====================================
  // GET CURRENT CART SNAPSHOT
  // ====================================

  const getSnapshot = useCallback(() => {
    if (!storageKey) {
      return null;
    }

    return readCart(storageKey);
  }, [storageKey]);

  const snapshot = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  const loaded =
    storageKey !== null &&
    snapshot !== null;

  const cart = snapshot ?? EMPTY_CART;

  // ====================================
  // UPDATE CART
  // ====================================

  const updateCart = useCallback(
    (
      updater: (
        current: CartItem[],
      ) => CartItem[],
    ) => {
      if (!storageKey || !loaded) {
        return;
      }

      const current =
        readCart(storageKey);

      const updated = updater(current);

      writeCart(storageKey, updated);
    },
    [storageKey, loaded],
  );

  // ====================================
  // ADD TO CART
  // ====================================

  const addToCart = useCallback(
    (item: Omit<CartItem, "quantity">) => {
      updateCart((current) => {
        const existing = current.find(
          (cartItem) =>
            cartItem._id === item._id,
        );

        if (existing) {
          return current.map((cartItem) =>
            cartItem._id === item._id
              ? {
                  ...cartItem,
                  quantity:
                    cartItem.quantity + 1,
                }
              : cartItem,
          );
        }

        return [
          ...current,
          {
            ...item,
            quantity: 1,
          },
        ];
      });
    },
    [updateCart],
  );

  // ====================================
  // REMOVE FROM CART
  // ====================================

  const removeFromCart = useCallback(
    (id: string) => {
      updateCart((current) =>
        current.filter(
          (item) => item._id !== id,
        ),
      );
    },
    [updateCart],
  );

  // ====================================
  // INCREASE QUANTITY
  // ====================================

  const increaseQuantity = useCallback(
    (id: string) => {
      updateCart((current) =>
        current.map((item) =>
          item._id === id
            ? {
                ...item,
                quantity: item.quantity + 1,
              }
            : item,
        ),
      );
    },
    [updateCart],
  );

  // ====================================
  // DECREASE QUANTITY
  // ====================================

  const decreaseQuantity = useCallback(
    (id: string) => {
      updateCart((current) =>
        current
          .map((item) =>
            item._id === id
              ? {
                  ...item,
                  quantity: item.quantity - 1,
                }
              : item,
          )
          .filter(
            (item) => item.quantity > 0,
          ),
      );
    },
    [updateCart],
  );

  // ====================================
  // CLEAR CART
  // ====================================

  const clearCart = useCallback(() => {
    updateCart(() => []);
  }, [updateCart]);

  // ====================================
  // CART TOTALS
  // ====================================

  const totalItems = useMemo(
    () =>
      cart.reduce(
        (total, item) =>
          total + item.quantity,
        0,
      ),
    [cart],
  );

  const totalPrice = useMemo(
    () =>
      cart.reduce(
        (total, item) =>
          total +
          item.price * item.quantity,
        0,
      ),
    [cart],
  );

  // ====================================
  // MEMOIZED CONTEXT VALUE
  // ====================================

  const contextValue = useMemo(
    () => ({
      cart,
      addToCart,
      removeFromCart,
      increaseQuantity,
      decreaseQuantity,
      clearCart,
      totalItems,
      totalPrice,
      loaded,
    }),
    [
      cart,
      addToCart,
      removeFromCart,
      increaseQuantity,
      decreaseQuantity,
      clearCart,
      totalItems,
      totalPrice,
      loaded,
    ],
  );

  return (
    <CartContext.Provider value={contextValue}>
      {children}
    </CartContext.Provider>
  );
}

// ======================================
// CART HOOK
// ======================================

export function useCart() {
  const context = useContext(CartContext);

  if (!context) {
    throw new Error(
      "useCart must be used inside CartProvider",
    );
  }

  return context;
}
