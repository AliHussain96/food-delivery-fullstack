
import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  createFetchMock,
  createJsonResponse,
  createInvalidResponse,
  createNetworkError,
  createAbortError,
} from "../setup/apiHelpers";

import type {
  PlaceOrderInput,
} from "@/services/orderService";

let fetchMock: ReturnType<
  typeof createFetchMock
>;

let orderService: typeof import(
  "@/services/orderService"
);

const API_URL = "http://localhost:5000";

const orderId =
  "507f1f77bcf86cd799439011";

const menuItemId =
  "507f1f77bcf86cd799439012";

const orderPayload: PlaceOrderInput = {
  customerName: "Test Customer",
  phone: "9876543210",
  address: "123 Test Street",
  city: "Udaipur",
  area: "Hiran Magri",

  items: [
    {
      menuItemId,
      quantity: 1,
    },
  ],
};

const order = {
  _id: orderId,

  customerName: "Test Customer",

  phone: "9876543210",

  address: "123 Test Street",

  items: [
    {
      menuItemId,
      name: "Paneer Tikka",
      price: 200,
      quantity: 1,
    },
  ],

  subtotal: 200,

  deliveryFee: 25,

  taxAmount: 0,

  totalAmount: 225,

  paymentMethod: "COD",

  paymentStatus: "pending",

  status: "pending",
};

function orderResponse(status = 200) {
  return createJsonResponse(
    {
      success: true,
      data: order,
    },
    status,
  );
}

// ======================================
// TEST SETUP
// ======================================

beforeEach(async () => {
  vi.resetModules();

  vi.stubEnv(
    "NEXT_PUBLIC_API_URL",
    API_URL,
  );

  fetchMock = createFetchMock();

  orderService = await import(
    "@/services/orderService"
  );
});

// ======================================
// PLACE ORDER
// ======================================

describe("Place order service", () => {
  it("should place an order successfully", async () => {
    fetchMock.mockResolvedValueOnce(
      orderResponse(201),
    );

    await expect(
      orderService.placeOrder(
        orderPayload,
      ),
    ).resolves.toEqual(order);
  });

  it("should use the correct order endpoint", async () => {
    fetchMock.mockResolvedValueOnce(
      orderResponse(201),
    );

    await orderService.placeOrder(
      orderPayload,
    );

    expect(fetchMock)
      .toHaveBeenCalledWith(
        `${API_URL}/api/orders`,

        expect.objectContaining({
          method: "POST",

          credentials: "include",

          headers: {
            "Content-Type":
              "application/json",
          },

          body: JSON.stringify(
            orderPayload,
          ),
        }),
      );
  });

  it("should support manual delivery addresses", async () => {
    fetchMock.mockResolvedValueOnce(
      orderResponse(201),
    );

    await orderService.placeOrder(
      orderPayload,
    );

    const body = JSON.parse(
      String(
        fetchMock.mock.calls[0][1]?.body,
      ),
    );

    expect(body).toMatchObject({
      city: "Udaipur",
      area: "Hiran Magri",
      address: "123 Test Street",
    });
  });

  it("should support saved delivery addresses", async () => {
    const payload = {
      ...orderPayload,

      addressId:
        "507f1f77bcf86cd799439013",
    };

    fetchMock.mockResolvedValueOnce(
      orderResponse(201),
    );

    await orderService.placeOrder(payload);

    const body = JSON.parse(
      String(
        fetchMock.mock.calls[0][1]?.body,
      ),
    );

    expect(body.addressId)
      .toBe(payload.addressId);
  });

  it("should preserve item quantities", async () => {
    const payload = {
      ...orderPayload,

      items: [
        {
          menuItemId,
          quantity: 3,
        },
      ],
    };

    fetchMock.mockResolvedValueOnce(
      orderResponse(201),
    );

    await orderService.placeOrder(payload);

    const body = JSON.parse(
      String(
        fetchMock.mock.calls[0][1]?.body,
      ),
    );

    expect(body.items).toEqual(
      payload.items,
    );
  });

  it("should preserve multiple order items", async () => {
    const payload = {
      ...orderPayload,

      items: [
        {
          menuItemId,
          quantity: 2,
        },
        {
          menuItemId:
            "507f1f77bcf86cd799439014",
          quantity: 1,
        },
      ],
    };

    fetchMock.mockResolvedValueOnce(
      orderResponse(201),
    );

    await orderService.placeOrder(payload);

    const body = JSON.parse(
      String(
        fetchMock.mock.calls[0][1]?.body,
      ),
    );

    expect(body.items).toEqual(
      payload.items,
    );
  });

  it("should preserve backend validation errors", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse(
        {
          success: false,
          message: "Invalid order items",
        },
        400,
      ),
    );

    await expect(
      orderService.placeOrder(
        orderPayload,
      ),
    ).rejects.toThrow(
      "Invalid order items",
    );
  });

  it("should handle unavailable delivery locations", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse(
        {
          success: false,
          message: "Delivery unavailable",
        },
        400,
      ),
    );

    await expect(
      orderService.placeOrder(
        orderPayload,
      ),
    ).rejects.toThrow(
      "Delivery unavailable",
    );
  });
});

// ======================================
// GET ALL ORDERS
// ======================================

describe("Get all orders", () => {
  it("should retrieve customer orders", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse({
        success: true,
        data: [order],
      }),
    );

    await expect(
      orderService.getAllOrders(),
    ).resolves.toEqual([order]);
  });

  it("should send an authenticated GET request", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse({
        success: true,
        data: [order],
      }),
    );

    await orderService.getAllOrders();

    expect(fetchMock)
      .toHaveBeenCalledWith(
        `${API_URL}/api/orders`,

        expect.objectContaining({
          method: "GET",
          credentials: "include",
          cache: "no-store",
        }),
      );
  });

  it("should support empty order lists", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse({
        success: true,
        data: [],
      }),
    );

    await expect(
      orderService.getAllOrders(),
    ).resolves.toEqual([]);
  });

  it("should forward abort signals", async () => {
    const controller =
      new AbortController();

    fetchMock.mockResolvedValueOnce(
      createJsonResponse({
        success: true,
        data: [],
      }),
    );

    await orderService.getAllOrders(
      controller.signal,
    );

    expect(fetchMock)
      .toHaveBeenCalledWith(
        expect.any(String),

        expect.objectContaining({
          signal: controller.signal,
        }),
      );
  });

  it("should handle unauthenticated requests", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse(
        {
          success: false,
          message: "Authentication required",
        },
        401,
      ),
    );

    await expect(
      orderService.getAllOrders(),
    ).rejects.toThrow(
      "Authentication required",
    );
  });
});

// ======================================
// GET ORDER DETAILS
// ======================================

describe("Get order details", () => {
  it("should retrieve an order by ID", async () => {
    fetchMock.mockResolvedValueOnce(
      orderResponse(),
    );

    await expect(
      orderService.getOrderById(orderId),
    ).resolves.toEqual(order);
  });

  it("should use the correct order details endpoint", async () => {
    fetchMock.mockResolvedValueOnce(
      orderResponse(),
    );

    await orderService.getOrderById(orderId);

    expect(fetchMock)
      .toHaveBeenCalledWith(
        `${API_URL}/api/orders/${orderId}`,

        expect.objectContaining({
          method: "GET",
          credentials: "include",
          cache: "no-store",
        }),
      );
  });

  it("should encode order IDs", async () => {
    fetchMock.mockResolvedValueOnce(
      orderResponse(),
    );

    await orderService.getOrderById(
      "order/123",
    );

    expect(fetchMock)
      .toHaveBeenCalledWith(
        `${API_URL}/api/orders/order%2F123`,
        expect.any(Object),
      );
  });

  it("should handle nonexistent orders", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse(
        {
          success: false,
          message: "Order not found",
        },
        404,
      ),
    );

    await expect(
      orderService.getOrderById(orderId),
    ).rejects.toThrow(
      "Order not found",
    );
  });

  it("should handle forbidden orders", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse(
        {
          success: false,
          message: "Access denied",
        },
        403,
      ),
    );

    await expect(
      orderService.getOrderById(orderId),
    ).rejects.toThrow(
      "Access denied",
    );
  });

  it("should forward order details abort signals", async () => {
    const controller =
      new AbortController();

    fetchMock.mockResolvedValueOnce(
      orderResponse(),
    );

    await orderService.getOrderById(
      orderId,
      controller.signal,
    );

    expect(fetchMock)
      .toHaveBeenCalledWith(
        expect.any(String),

        expect.objectContaining({
          signal: controller.signal,
        }),
      );
  });
});

// ======================================
// RESPONSE VALIDATION
// ======================================

describe("Order response validation", () => {
  it("should reject missing response data", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse({
        success: true,
      }),
    );

    await expect(
      orderService.getAllOrders(),
    ).rejects.toThrow(
      "Request failed: 200",
    );
  });

  it("should reject unsuccessful responses", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse({
        success: false,
        data: [],
      }),
    );

    await expect(
      orderService.getAllOrders(),
    ).rejects.toThrow(
      "Request failed: 200",
    );
  });

  it("should reject malformed JSON", async () => {
    fetchMock.mockResolvedValueOnce(
      createInvalidResponse(502),
    );

    await expect(
      orderService.getAllOrders(),
    ).rejects.toThrow(
      "Invalid server response: 502",
    );
  });

  it.each([
    400,
    401,
    403,
    404,
    409,
    429,
    500,
    503,
  ])(
    "should provide a fallback error for HTTP %s",
    async (status) => {
      fetchMock.mockResolvedValueOnce(
        createJsonResponse(
          {
            success: false,
          },
          status,
        ),
      );

      await expect(
        orderService.getAllOrders(),
      ).rejects.toThrow(
        `Request failed: ${status}`,
      );
    },
  );
});

// ======================================
// NETWORK ERROR HANDLING
// ======================================

describe("Order network error handling", () => {
  it("should preserve order creation network errors", async () => {
    const error = createNetworkError();

    fetchMock.mockRejectedValueOnce(error);

    await expect(
      orderService.placeOrder(
        orderPayload,
      ),
    ).rejects.toBe(error);
  });

  it("should preserve fetch cancellation errors", async () => {
    const error = createAbortError();

    fetchMock.mockRejectedValueOnce(error);

    await expect(
      orderService.getAllOrders(),
    ).rejects.toBe(error);
  });

  it("should preserve response parsing cancellation errors", async () => {
    const error = createAbortError();

    const response = orderResponse();

    vi.spyOn(response, "json")
      .mockRejectedValueOnce(error);

    fetchMock.mockResolvedValueOnce(
      response,
    );

    await expect(
      orderService.getOrderById(orderId),
    ).rejects.toBe(error);
  });
});

// ======================================
// API CONFIGURATION
// ======================================

describe("Order API configuration", () => {
  it("should remove a trailing URL slash", async () => {
    vi.resetModules();

    vi.stubEnv(
      "NEXT_PUBLIC_API_URL",
      "https://api.example.com/",
    );

    const service = await import(
      "@/services/orderService"
    );

    fetchMock.mockResolvedValueOnce(
      createJsonResponse({
        success: true,
        data: [],
      }),
    );

    await service.getAllOrders();

    expect(fetchMock)
      .toHaveBeenCalledWith(
        "https://api.example.com/api/orders",
        expect.any(Object),
      );
  });

  it("should use localhost as the fallback", async () => {
    vi.resetModules();

    vi.stubEnv(
      "NEXT_PUBLIC_API_URL",
      undefined,
    );

    const service = await import(
      "@/services/orderService"
    );

    fetchMock.mockResolvedValueOnce(
      createJsonResponse({
        success: true,
        data: [],
      }),
    );

    await service.getAllOrders();

    expect(fetchMock)
      .toHaveBeenCalledWith(
        "http://localhost:5000/api/orders",
        expect.any(Object),
      );
  });
});

