
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  act,
  render,
  screen,
  waitFor,
  fireEvent,
} from "@testing-library/react";

import userEvent from "@testing-library/user-event";

import CheckoutPage from "@/app/checkout/page";

const mocks = vi.hoisted(() => ({
  router: {
    replace: vi.fn(),
    push: vi.fn(),
    refresh: vi.fn(),
  },
  useCart: vi.fn(),
  clearCart: vi.fn(),
  getCurrentUser: vi.fn(),
  getAddresses: vi.fn(),
  getRestaurants: vi.fn(),
  checkDeliveryAvailability: vi.fn(),
  getOrderPricePreview: vi.fn(),
  placeOrder: vi.fn(),
  startRazorpayPayment: vi.fn(),
  openRazorpayCheckout: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => mocks.router,
}));

vi.mock("@/context/CartContext", () => ({
  useCart: mocks.useCart,
}));

vi.mock("@/services/authService", () => ({
  getCurrentUser: mocks.getCurrentUser,
}));

vi.mock("@/services/addressService", () => ({
  getAddresses: mocks.getAddresses,
}));

vi.mock("@/services/restaurantService", () => ({
  getRestaurants: mocks.getRestaurants,
}));

vi.mock("@/services/deliveryService", () => ({
  checkDeliveryAvailability: mocks.checkDeliveryAvailability,
}));

vi.mock("@/services/pricingService", () => ({
  getOrderPricePreview: mocks.getOrderPricePreview,
}));

vi.mock("@/services/orderService", () => ({
  placeOrder: mocks.placeOrder,
}));

vi.mock("@/services/paymentService", () => ({
  startRazorpayPayment: mocks.startRazorpayPayment,
  openRazorpayCheckout: mocks.openRazorpayCheckout,
}));

const restaurantId = "507f1f77bcf86cd799439011";
const menuItemId = "507f1f77bcf86cd799439012";
const addressId = "507f1f77bcf86cd799439013";
const orderId = "507f1f77bcf86cd799439014";

const customer = {
  _id: "507f1f77bcf86cd799439015",
  name: "Test Customer",
  email: "customer@example.com",
  role: "customer",
};

const cartItem = {
  _id: menuItemId,
  restaurantId,
  name: "Paneer Tikka",
  price: 200,
  quantity: 2,
  image: "https://example.com/paneer.jpg",
};

const cart = [cartItem];

const homeAddress = {
  _id: addressId,
  userId: customer._id,
  label: "Home",
  fullName: "Saved Customer",
  phone: "9876543210",
  addressLine: "123 Test Street",
  area: "Hiran Magri",
  city: "Udaipur",
  state: "Rajasthan",
  pincode: "313001",
  isDefault: true,
};

const officeAddress = {
  ...homeAddress,
  _id: "507f1f77bcf86cd799439016",
  label: "Office",
  addressLine: "456 Office Street",
  area: "Surajpole",
  isDefault: false,
};

const restaurants = [
  {
    _id: restaurantId,
    name: "Test Restaurant",
    city: "Udaipur",
    deliveryAreas: ["Hiran Magri", "Surajpole"],
  },
  {
    _id: "507f1f77bcf86cd799439017",
    name: "Another Restaurant",
    city: "Jaipur",
    deliveryAreas: ["Malviya Nagar"],
  },
];

const pricing = {
  subtotal: 400,
  deliveryFee: 25,
  taxAmount: 20,
  totalAmount: 445,
};

const payment = {
  orderId,
  razorpayOrderId: "order_Test123",
  amount: 44500,
  currency: "INR",
  keyId: "rzp_test_placeholder",
};

function mockCart(
  items = cart,
  loaded = true,
) {
  mocks.useCart.mockReturnValue({
    cart: items,
    loaded,
    totalItems: items.reduce(
      (total, item) => total + item.quantity,
      0,
    ),
    clearCart: mocks.clearCart,
  });
}

beforeEach(() => {
  vi.resetAllMocks();

  vi.spyOn(console, "error").mockImplementation(() => {});

  vi.stubEnv(
    "NEXT_PUBLIC_API_URL",
    "http://localhost:5000",
  );

  mockCart();

  mocks.getCurrentUser.mockResolvedValue(customer);

  mocks.getAddresses.mockResolvedValue([
    homeAddress,
    officeAddress,
  ]);

  mocks.getRestaurants.mockResolvedValue(restaurants);

  mocks.checkDeliveryAvailability.mockResolvedValue({
    available: true,
    message: "Delivery is available.",
  });

  mocks.getOrderPricePreview.mockResolvedValue(pricing);

  mocks.placeOrder.mockResolvedValue({
    _id: orderId,
  });

  mocks.startRazorpayPayment.mockResolvedValue(payment);

  mocks.openRazorpayCheckout.mockResolvedValue(undefined);

  // Prevent accidental real network requests.
  vi.stubGlobal(
    "fetch",
    vi.fn().mockRejectedValue(
      new Error("Unexpected network request"),
    ),
  );
});

async function renderCheckout() {
  const result = render(<CheckoutPage />);

  await screen.findByRole("heading", {
    name: /^Checkout$/,
  });

  return result;
}

function placeOrderButton() {
  return screen.getByRole("button", {
    name: /^Place Order$/,
  });
}

async function waitUntilReady() {
  await waitFor(() => {
    expect(placeOrderButton()).toBeEnabled();
  });
}

async function fillManualAddress() {
  const user = userEvent.setup();

  const manualRadio = screen.queryByRole("radio", {
    name: "Enter Manually",
  });

  if (manualRadio) {
    await user.click(manualRadio);
  }

  await user.clear(screen.getByLabelText("Full Name"));

  await user.type(
    screen.getByLabelText("Full Name"),
    "Manual Customer",
  );

  await user.type(
    screen.getByLabelText("Mobile Number"),
    "9876543210",
  );

  await user.type(
    screen.getByLabelText("Delivery Address"),
    "789 Manual Street",
  );

  await screen.findByRole("option", {
    name: "Udaipur",
  });

  await user.selectOptions(
    screen.getByLabelText("Delivery City"),
    "Udaipur",
  );

  await user.selectOptions(
    screen.getByLabelText("Delivery Area"),
    "Hiran Magri",
  );

  return user;
}

function mockOnlineOrder() {
  const fetchMock = vi.fn().mockResolvedValue(
    new Response(
      JSON.stringify({
        success: true,
        data: { _id: orderId },
      }),
      {
        status: 201,
        headers: {
          "Content-Type": "application/json",
        },
      },
    ),
  );

  vi.stubGlobal("fetch", fetchMock);

  return fetchMock;
}

async function selectOnlinePayment() {
  const user = userEvent.setup();

  await user.click(
    screen.getByRole("radio", {
      name: /Pay Online/,
    }),
  );

  const button = screen.getByRole("button", {
    name: "Proceed to Pay",
  });

  await waitFor(() => {
    expect(button).toBeEnabled();
  });

  return { user, button };
}

// ======================================
// AUTHENTICATION
// ======================================

describe("CheckoutPage authentication", () => {
  it("displays the initial loading state", () => {
    mocks.getCurrentUser.mockReturnValue(
      new Promise(() => {}),
    );

    render(<CheckoutPage />);

    expect(screen.getByText("Preparing your checkout..."))
      .toBeInTheDocument();
  });

  it("waits for the cart to load", async () => {
    mockCart(cart, false);

    render(<CheckoutPage />);

    await waitFor(() => {
      expect(mocks.getAddresses).toHaveBeenCalled();
    });

    expect(screen.getByText("Preparing your checkout..."))
      .toBeInTheDocument();
  });

  it("redirects unauthenticated users to login", async () => {
    mocks.getCurrentUser.mockResolvedValueOnce(null);

    render(<CheckoutPage />);

    expect(await screen.findByRole("heading", {
      name: "Login Required",
    })).toBeInTheDocument();

    expect(mocks.router.replace).toHaveBeenCalledWith("/login");
    expect(mocks.getAddresses).not.toHaveBeenCalled();
  });

  it("provides a login link for guests", async () => {
    mocks.getCurrentUser.mockResolvedValueOnce(null);

    render(<CheckoutPage />);

    expect(await screen.findByRole("link", {
      name: "Go to Login",
    })).toHaveAttribute("href", "/login");
  });

  it("handles authentication check failure", async () => {
    mocks.getCurrentUser.mockRejectedValueOnce(
      new Error("Network error"),
    );

    render(<CheckoutPage />);

    expect(await screen.findByRole("alert"))
      .toHaveTextContent(
        "Unable to verify your login. Please try again.",
      );

    expect(mocks.placeOrder).not.toHaveBeenCalled();
  });
});

// ======================================
// CART VALIDATION
// ======================================

describe("CheckoutPage cart validation", () => {
  it("displays the empty cart page", async () => {
    mockCart([]);

    render(<CheckoutPage />);

    expect(await screen.findByRole("heading", {
      name: "Your cart is empty",
    })).toBeInTheDocument();

    expect(screen.getByRole("link", {
      name: "Explore Restaurants",
    })).toHaveAttribute("href", "/restaurants");
  });

  it("displays cart items and quantities", async () => {
    await renderCheckout();

    expect(screen.getByText("Paneer Tikka × 2"))
      .toBeInTheDocument();
  });

  it("rejects cart items without restaurant IDs", async () => {
    mockCart([
      {
        ...cartItem,
        restaurantId: "",
      },
    ]);

    await renderCheckout();

    expect(screen.getByRole("alert"))
      .toHaveTextContent("missing their restaurant ID");

    expect(placeOrderButton()).toBeDisabled();
    expect(mocks.checkDeliveryAvailability)
      .not.toHaveBeenCalled();
  });

  it("rejects items from multiple restaurants", async () => {
    mockCart([
      cartItem,
      {
        ...cartItem,
        _id: "another-item",
        restaurantId: "another-restaurant",
      },
    ]);

    await renderCheckout();

    expect(screen.getByRole("alert"))
      .toHaveTextContent(
        "Please order from one restaurant at a time.",
      );

    expect(placeOrderButton()).toBeDisabled();
  });

  it.each([0, -1, 1.5, 101])(
    "rejects invalid cart quantity %s",
    async (quantity) => {
      mockCart([{ ...cartItem, quantity }]);

      await renderCheckout();
      await waitUntilReady();

      await userEvent.setup().click(placeOrderButton());

      expect(await screen.findByRole("alert"))
        .toHaveTextContent(
          "Please check your cart item quantities.",
        );

      expect(mocks.placeOrder).not.toHaveBeenCalled();
    },
  );
});

// ======================================
// SAVED ADDRESSES
// ======================================

describe("CheckoutPage saved addresses", () => {
  it("loads saved addresses automatically", async () => {
    await renderCheckout();

    expect(mocks.getAddresses).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Home")).toBeInTheDocument();
    expect(screen.getByText("Office")).toBeInTheDocument();
  });

  it("selects the default address", async () => {
    await renderCheckout();

    expect(screen.getByRole("radio", { name: /Home/ }))
      .toBeChecked();
  });

  it("selects the first address when no default exists", async () => {
    mocks.getAddresses.mockResolvedValueOnce([
      { ...homeAddress, isDefault: false },
      officeAddress,
    ]);

    await renderCheckout();

    expect(screen.getByRole("radio", { name: /Home/ }))
      .toBeChecked();
  });

  it("checks delivery using the selected address ID", async () => {
    await renderCheckout();

    await waitFor(() => {
      expect(mocks.checkDeliveryAvailability)
        .toHaveBeenCalledWith(
          restaurantId,
          { addressId },
          expect.any(AbortSignal),
        );
    });
  });

  it("rechecks delivery when the selected address changes", async () => {
    await renderCheckout();
    await waitUntilReady();

    await userEvent.setup().click(
      screen.getByRole("radio", { name: /Office/ }),
    );

    await waitFor(() => {
      expect(mocks.checkDeliveryAvailability)
        .toHaveBeenLastCalledWith(
          restaurantId,
          { addressId: officeAddress._id },
          expect.any(AbortSignal),
        );
    });
  });

  it("rejects saved addresses without delivery areas", async () => {
    mocks.getAddresses.mockResolvedValueOnce([
      { ...homeAddress, area: "" },
    ]);

    await renderCheckout();

    expect(screen.getByRole("alert"))
      .toHaveTextContent("Delivery area missing");

    expect(placeOrderButton()).toBeDisabled();
    expect(mocks.getOrderPricePreview)
      .not.toHaveBeenCalled();
  });

  it("supports manual entry when no saved addresses exist", async () => {
    mocks.getAddresses.mockResolvedValueOnce([]);

    await renderCheckout();

    expect(screen.getByLabelText("Full Name"))
      .toHaveValue(customer.name);

    expect(screen.getByLabelText("Mobile Number"))
      .toBeInTheDocument();

    expect(placeOrderButton()).toBeDisabled();
  });

  it("supports manual entry after saved address loading fails", async () => {
    mocks.getAddresses.mockRejectedValueOnce(
      new Error("Address request failed"),
    );

    await renderCheckout();

    expect(screen.getByRole("alert"))
      .toHaveTextContent(
        "Saved addresses could not be loaded: Address request failed",
      );

    expect(screen.getByLabelText("Delivery Address"))
      .toBeInTheDocument();
  });
});

// ======================================
// MANUAL ADDRESS
// ======================================

describe("CheckoutPage manual address", () => {
  it("supports switching to manual address entry", async () => {
    await renderCheckout();

    await userEvent.setup().click(
      screen.getByRole("radio", {
        name: "Enter Manually",
      }),
    );

    expect(screen.getByLabelText("Full Name"))
      .toHaveValue(customer.name);

    expect(screen.getByLabelText("Delivery City"))
      .toBeInTheDocument();
  });

  it("disables area selection until a city is selected", async () => {
    mocks.getAddresses.mockResolvedValueOnce([]);

    await renderCheckout();

    expect(screen.getByLabelText("Delivery Area"))
      .toBeDisabled();
  });

  it("loads available cities and areas", async () => {
    mocks.getAddresses.mockResolvedValueOnce([]);

    await renderCheckout();

    await screen.findByRole("option", { name: "Udaipur" });

    await userEvent.setup().selectOptions(
      screen.getByLabelText("Delivery City"),
      "Udaipur",
    );

    expect(screen.getByRole("option", { name: "Hiran Magri" }))
      .toBeInTheDocument();

    expect(screen.getByRole("option", { name: "Surajpole" }))
      .toBeInTheDocument();
  });

  it("resets the selected area when the city changes", async () => {
    await renderCheckout();

    const user = await fillManualAddress();

    await user.selectOptions(
      screen.getByLabelText("Delivery City"),
      "Jaipur",
    );

    expect(screen.getByLabelText("Delivery Area"))
      .toHaveValue("");

    expect(placeOrderButton()).toBeDisabled();
  });

  it("checks delivery using manual city and area", async () => {
    await renderCheckout();
    await fillManualAddress();

    await waitFor(() => {
      expect(mocks.checkDeliveryAvailability)
        .toHaveBeenLastCalledWith(
          restaurantId,
          {
            city: "Udaipur",
            area: "Hiran Magri",
          },
          expect.any(AbortSignal),
        );
    });
  });

  it("rejects invalid mobile numbers", async () => {
    await renderCheckout();

    const user = await fillManualAddress();

    await waitUntilReady();

    await user.clear(screen.getByLabelText("Mobile Number"));

    await user.type(
      screen.getByLabelText("Mobile Number"),
      "12345",
    );

    // Test the application validation independently
    // of the browser's pattern validation.
    fireEvent.submit(placeOrderButton().closest("form")!);

    expect(await screen.findByRole("alert"))
      .toHaveTextContent(
        "Please enter a valid 10-digit mobile number.",
      );

    expect(mocks.placeOrder).not.toHaveBeenCalled();
  });

  it("rejects whitespace-only customer names", async () => {
    await renderCheckout();

    const user = await fillManualAddress();

    await waitUntilReady();

    await user.clear(screen.getByLabelText("Full Name"));

    await user.type(
      screen.getByLabelText("Full Name"),
      "   ",
    );

    await user.click(placeOrderButton());

    expect(await screen.findByRole("alert"))
      .toHaveTextContent("Please enter your full name.");

    expect(mocks.placeOrder).not.toHaveBeenCalled();
  });
});

// ======================================
// DELIVERY AVAILABILITY
// ======================================

describe("CheckoutPage delivery availability", () => {
  it("displays delivery availability", async () => {
    await renderCheckout();

    expect(await screen.findByText(/Delivery is available/))
      .toBeInTheDocument();
  });

  it("prevents ordering when delivery is unavailable", async () => {
    mocks.checkDeliveryAvailability.mockResolvedValue({
      available: false,
      message: "Delivery is unavailable.",
    });

    await renderCheckout();

    expect(await screen.findByText(/Delivery is unavailable/))
      .toBeInTheDocument();

    expect(placeOrderButton()).toBeDisabled();
  });

  it("handles delivery check errors", async () => {
    mocks.checkDeliveryAvailability.mockRejectedValue(
      new Error("Delivery service failed"),
    );

    await renderCheckout();

    expect(await screen.findByText(/Delivery service failed/))
      .toBeInTheDocument();

    expect(placeOrderButton()).toBeDisabled();
  });

  it("prevents ordering while delivery is being checked", async () => {
    mocks.checkDeliveryAvailability.mockReturnValue(
      new Promise(() => {}),
    );

    await renderCheckout();

    expect(screen.getByText(/Checking delivery availability/))
      .toBeInTheDocument();

    expect(placeOrderButton()).toBeDisabled();
  });

  it("invalidates previous availability after address changes", async () => {
    await renderCheckout();
    await waitUntilReady();

    mocks.checkDeliveryAvailability.mockReturnValueOnce(
      new Promise(() => {}),
    );

    await userEvent.setup().click(
      screen.getByRole("radio", { name: /Office/ }),
    );

    expect(placeOrderButton()).toBeDisabled();
  });
});

// ======================================
// BACKEND PRICING
// ======================================

describe("CheckoutPage pricing", () => {
  it("requests pricing using item IDs and quantities", async () => {
    await renderCheckout();
    await waitUntilReady();

    expect(mocks.getOrderPricePreview)
      .toHaveBeenCalledWith(
        {
          items: [{ menuItemId, quantity: 2 }],
          addressId,
        },
        expect.any(AbortSignal),
      );
  });

  it("displays authoritative backend prices", async () => {
    await renderCheckout();
    await waitUntilReady();

    expect(screen.getByText("₹400.00")).toBeInTheDocument();
    expect(screen.getByText("₹25.00")).toBeInTheDocument();
    expect(screen.getByText("₹20.00")).toBeInTheDocument();
    expect(screen.getByText("₹445.00")).toBeInTheDocument();
  });

  it("displays free delivery when the delivery fee is zero", async () => {
    mocks.getOrderPricePreview.mockResolvedValue({
      ...pricing,
      deliveryFee: 0,
      totalAmount: 420,
    });

    await renderCheckout();
    await waitUntilReady();

    expect(screen.getByText("FREE")).toBeInTheDocument();
    expect(screen.getByText("₹420.00")).toBeInTheDocument();
  });

  it("prevents ordering while pricing is loading", async () => {
    mocks.getOrderPricePreview.mockReturnValue(
      new Promise(() => {}),
    );

    await renderCheckout();

    expect(placeOrderButton()).toBeDisabled();

    expect(
      screen.getByText("Calculating delivery fees and taxes..."),
    ).toBeInTheDocument();
  });

  it("handles pricing request failure", async () => {
    mocks.getOrderPricePreview.mockRejectedValue(
      new Error("Pricing service failed"),
    );

    await renderCheckout();

    expect(await screen.findByRole("alert"))
      .toHaveTextContent(
        "Pricing unavailable: Pricing service failed",
      );

    expect(placeOrderButton()).toBeDisabled();
  });

  it("requests updated pricing after an address change", async () => {
    await renderCheckout();
    await waitUntilReady();

    await userEvent.setup().click(
      screen.getByRole("radio", { name: /Office/ }),
    );

    await waitFor(() => {
      expect(mocks.getOrderPricePreview)
        .toHaveBeenLastCalledWith(
          {
            items: [{ menuItemId, quantity: 2 }],
            addressId: officeAddress._id,
          },
          expect.any(AbortSignal),
        );
    });
  });
});

// ======================================
// CASH ON DELIVERY
// ======================================

describe("CheckoutPage cash on delivery", () => {
  it("selects COD by default", async () => {
    await renderCheckout();

    expect(screen.getByRole("radio", {
      name: /Cash on Delivery/,
    })).toBeChecked();
  });

  it("places a COD order using the saved address", async () => {
    await renderCheckout();
    await waitUntilReady();

    await userEvent.setup().click(placeOrderButton());

    expect(mocks.placeOrder).toHaveBeenCalledExactlyOnceWith({
      customerName: homeAddress.fullName,
      phone: homeAddress.phone,
      address: "123 Test Street, Hiran Magri, Udaipur, Rajasthan, 313001",
      addressId,
      items: [{ menuItemId, quantity: 2 }],
    });
  });

  it("places a COD order using manual address details", async () => {
    await renderCheckout();

    const user = await fillManualAddress();

    await waitUntilReady();

    await user.click(placeOrderButton());

    expect(mocks.placeOrder).toHaveBeenCalledExactlyOnceWith({
      customerName: "Manual Customer",
      phone: "9876543210",
      address: "789 Manual Street",
      city: "Udaipur",
      area: "Hiran Magri",
      items: [{ menuItemId, quantity: 2 }],
    });
  });

  it("clears the cart after successful order placement", async () => {
    await renderCheckout();
    await waitUntilReady();

    await userEvent.setup().click(placeOrderButton());

    await waitFor(() => {
      expect(mocks.clearCart).toHaveBeenCalledTimes(1);
    });
  });

  it("redirects to the order success page", async () => {
    await renderCheckout();
    await waitUntilReady();

    await userEvent.setup().click(placeOrderButton());

    await waitFor(() => {
      expect(mocks.router.push).toHaveBeenCalledWith(
        `/order-success?orderId=${orderId}`,
      );
    });
  });

  it("preserves the cart when order placement fails", async () => {
    mocks.placeOrder.mockRejectedValueOnce(
      new Error("Order placement failed"),
    );

    await renderCheckout();
    await waitUntilReady();

    await userEvent.setup().click(placeOrderButton());

    expect(await screen.findByRole("alert"))
      .toHaveTextContent("Order placement failed");

    expect(mocks.clearCart).not.toHaveBeenCalled();
    expect(mocks.router.push).not.toHaveBeenCalled();
    expect(placeOrderButton()).toBeEnabled();
  });

  it("prevents duplicate orders while submitting", async () => {
    let resolveOrder!: (value: { _id: string }) => void;

    mocks.placeOrder.mockReturnValueOnce(
      new Promise<{ _id: string }>((resolve) => {
        resolveOrder = resolve;
      }),
    );

    await renderCheckout();
    await waitUntilReady();

    const user = userEvent.setup();

    await user.click(placeOrderButton());

    const loadingButton = screen.getByRole("button", {
      name: "Processing Order...",
    });

    expect(loadingButton).toBeDisabled();

    await user.click(loadingButton);

    expect(mocks.placeOrder).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveOrder({ _id: orderId });
    });

    expect(mocks.clearCart).toHaveBeenCalledTimes(1);
  });
});

// ======================================
// RAZORPAY PAYMENT
// ======================================

describe("CheckoutPage Razorpay payment", () => {
  it("supports selecting online payment", async () => {
    await renderCheckout();

    await selectOnlinePayment();

    expect(screen.getByRole("radio", {
      name: /Pay Online/,
    })).toBeChecked();

    expect(screen.getByRole("button", {
      name: "Proceed to Pay",
    })).toBeEnabled();
  });

  it("creates an online order with the Razorpay payment method", async () => {
    const fetchMock = mockOnlineOrder();

    await renderCheckout();

    const { user, button } = await selectOnlinePayment();

    await user.click(button);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:5000/api/orders",
      expect.objectContaining({
        method: "POST",
        credentials: "include",
      }),
    );

    const request = fetchMock.mock.calls[0][1];

    expect(JSON.parse(request.body)).toEqual(
      expect.objectContaining({
        paymentMethod: "RAZORPAY",
        addressId,
        items: [{ menuItemId, quantity: 2 }],
      }),
    );

    expect(mocks.placeOrder).not.toHaveBeenCalled();
  });

  it("starts Razorpay payment using the created order ID", async () => {
    mockOnlineOrder();

    await renderCheckout();

    const { user, button } = await selectOnlinePayment();

    await user.click(button);

    await waitFor(() => {
      expect(mocks.startRazorpayPayment)
        .toHaveBeenCalledExactlyOnceWith(orderId);
    });
  });

  it("opens Razorpay checkout", async () => {
    mockOnlineOrder();

    await renderCheckout();

    const { user, button } = await selectOnlinePayment();

    await user.click(button);

    await waitFor(() => {
      expect(mocks.openRazorpayCheckout)
        .toHaveBeenCalledWith(
          payment,
          expect.any(Object),
          expect.any(Function),
          expect.any(Function),
        );
    });
  });

  it("preserves the cart before payment verification", async () => {
    mockOnlineOrder();

    await renderCheckout();

    const { user, button } = await selectOnlinePayment();

    await user.click(button);

    expect(await screen.findByText(
      "Online order awaiting payment confirmation",
    )).toBeInTheDocument();

    expect(mocks.clearCart).not.toHaveBeenCalled();
    expect(mocks.router.push).not.toHaveBeenCalled();
  });

  it("clears the cart after successful payment verification", async () => {
    mockOnlineOrder();

    await renderCheckout();

    const { user, button } = await selectOnlinePayment();

    await user.click(button);

    await waitFor(() => {
      expect(mocks.openRazorpayCheckout)
        .toHaveBeenCalledTimes(1);
    });

    const onVerified =
      mocks.openRazorpayCheckout.mock.calls[0][2];

    await act(async () => {
      await onVerified(orderId);
    });

    expect(mocks.clearCart).toHaveBeenCalledTimes(1);

    expect(mocks.router.push).toHaveBeenCalledWith(
      `/order-success?orderId=${orderId}`,
    );
  });

  it("prevents creating another order while payment is pending", async () => {
    mockOnlineOrder();

    await renderCheckout();

    const { user, button } = await selectOnlinePayment();

    await user.click(button);

    await screen.findByText(
      "Online order awaiting payment confirmation",
    );

    await waitFor(() => {
      expect(screen.getByRole("button", {
        name: "Proceed to Pay",
      })).toBeDisabled();
    });
  });

  it("resumes payment without creating another order", async () => {
    const fetchMock = mockOnlineOrder();

    await renderCheckout();

    const { user, button } = await selectOnlinePayment();

    await user.click(button);

    const resumeButton = await screen.findByRole("button", {
      name: "Resume Payment",
    });

    await waitFor(() => {
      expect(resumeButton).toBeEnabled();
    });

    await user.click(resumeButton);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(mocks.startRazorpayPayment).toHaveBeenCalledTimes(1);
    expect(mocks.openRazorpayCheckout).toHaveBeenCalledTimes(2);
  });

  it("supports retrying a failed payment", async () => {
    mockOnlineOrder();

    await renderCheckout();

    const { user, button } = await selectOnlinePayment();

    await user.click(button);

    await waitFor(() => {
      expect(mocks.openRazorpayCheckout)
        .toHaveBeenCalledTimes(1);
    });

    const onIssue =
      mocks.openRazorpayCheckout.mock.calls[0][3];

    act(() => {
      onIssue("Payment failed", false);
    });

    expect(screen.getByRole("alert"))
      .toHaveTextContent("Payment failed");

    expect(screen.getByRole("button", {
      name: "Resume Payment",
    })).toBeInTheDocument();

    expect(mocks.clearCart).not.toHaveBeenCalled();
  });

  it("hides payment retry when payment status is uncertain", async () => {
    mockOnlineOrder();

    await renderCheckout();

    const { user, button } = await selectOnlinePayment();

    await user.click(button);

    await waitFor(() => {
      expect(mocks.openRazorpayCheckout)
        .toHaveBeenCalledTimes(1);
    });

    const onIssue =
      mocks.openRazorpayCheckout.mock.calls[0][3];

    act(() => {
      onIssue("Payment may have succeeded", true);
    });

    expect(screen.getByRole("alert"))
      .toHaveTextContent("Payment may have succeeded");

    expect(screen.queryByRole("button", {
      name: "Resume Payment",
    })).not.toBeInTheDocument();

    expect(screen.getByRole("link", {
      name: "Check Order Status",
    })).toHaveAttribute("href", `/orders/${orderId}`);

    expect(mocks.clearCart).not.toHaveBeenCalled();
  });

  it("handles online order creation failure", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            success: false,
            message: "Online order creation failed",
          }),
          { status: 400 },
        ),
      ),
    );

    await renderCheckout();

    const { user, button } = await selectOnlinePayment();

    await user.click(button);

    expect(await screen.findByRole("alert"))
      .toHaveTextContent("Online order creation failed");

    expect(mocks.startRazorpayPayment).not.toHaveBeenCalled();
    expect(mocks.clearCart).not.toHaveBeenCalled();
  });

  it("handles Razorpay initialization failure", async () => {
    mockOnlineOrder();

    mocks.startRazorpayPayment.mockRejectedValueOnce(
      new Error("Payment initialization failed"),
    );

    await renderCheckout();

    const { user, button } = await selectOnlinePayment();

    await user.click(button);

    expect(await screen.findByRole("alert"))
      .toHaveTextContent("Payment initialization failed");

    expect(mocks.openRazorpayCheckout).not.toHaveBeenCalled();
    expect(mocks.clearCart).not.toHaveBeenCalled();
  });
});
