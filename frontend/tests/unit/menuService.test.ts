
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

let fetchMock: ReturnType<
  typeof createFetchMock
>;

let menuService: typeof import(
  "@/services/menuService"
);

const API_URL = "http://localhost:5000";

const restaurantId =
  "507f1f77bcf86cd799439011";

const menuItem = {
  _id: "507f1f77bcf86cd799439012",
  restaurantId,
  name: "Paneer Tikka",
  description: "Grilled paneer",
  price: 200,
  category: "Starters",
  image: "https://example.com/paneer.jpg",
  isAvailable: true,
};

function menuResponse() {
  return createJsonResponse({
    success: true,
    count: 1,
    data: [menuItem],
  });
}

// ======================================
// TEST SETUP
// ======================================

beforeEach(async () => {
  vi.resetModules();

  vi.stubEnv("API_URL", undefined);

  vi.stubEnv(
    "NEXT_PUBLIC_API_URL",
    API_URL,
  );

  fetchMock = createFetchMock();

  menuService = await import(
    "@/services/menuService"
  );
});

// ======================================
// ALL MENU ITEMS
// ======================================

describe("All menu items", () => {
  it("should fetch all menu items", async () => {
    fetchMock.mockResolvedValueOnce(
      menuResponse(),
    );

    await expect(
      menuService.getAllMenuItems(),
    ).resolves.toEqual([menuItem]);
  });

  it("should use the correct endpoint", async () => {
    fetchMock.mockResolvedValueOnce(
      menuResponse(),
    );

    await menuService.getAllMenuItems();

    expect(fetchMock)
      .toHaveBeenCalledWith(
        `${API_URL}/api/menu`,

        expect.objectContaining({
          cache: "no-store",
        }),
      );
  });

  it("should support empty menu lists", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse({
        success: true,
        count: 0,
        data: [],
      }),
    );

    await expect(
      menuService.getAllMenuItems(),
    ).resolves.toEqual([]);
  });

  it("should support responses without count", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse({
        success: true,
        data: [menuItem],
      }),
    );

    await expect(
      menuService.getAllMenuItems(),
    ).resolves.toEqual([menuItem]);
  });

  it("should forward abort signals", async () => {
    const controller =
      new AbortController();

    fetchMock.mockResolvedValueOnce(
      menuResponse(),
    );

    await menuService.getAllMenuItems(
      controller.signal,
    );

    expect(fetchMock)
      .toHaveBeenCalledWith(
        `${API_URL}/api/menu`,

        expect.objectContaining({
          signal: controller.signal,
        }),
      );
  });
});

// ======================================
// RESTAURANT MENU
// ======================================

describe("Restaurant menu", () => {
  it("should fetch a restaurant menu", async () => {
    fetchMock.mockResolvedValueOnce(
      menuResponse(),
    );

    await expect(
      menuService.getRestaurantMenu(
        restaurantId,
      ),
    ).resolves.toEqual([menuItem]);
  });

  it("should use the restaurant-specific endpoint", async () => {
    fetchMock.mockResolvedValueOnce(
      menuResponse(),
    );

    await menuService.getRestaurantMenu(
      restaurantId,
    );

    expect(fetchMock)
      .toHaveBeenCalledWith(
        `${API_URL}/api/restaurants/${restaurantId}/menu`,

        expect.objectContaining({
          cache: "no-store",
        }),
      );
  });

  it("should encode restaurant IDs", async () => {
    fetchMock.mockResolvedValueOnce(
      menuResponse(),
    );

    await menuService.getRestaurantMenu(
      "restaurant/123",
    );

    expect(fetchMock)
      .toHaveBeenCalledWith(
        `${API_URL}/api/restaurants/restaurant%2F123/menu`,
        expect.any(Object),
      );
  });

  it("should support empty restaurant menus", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse({
        success: true,
        data: [],
      }),
    );

    await expect(
      menuService.getRestaurantMenu(
        restaurantId,
      ),
    ).resolves.toEqual([]);
  });

  it("should forward restaurant menu abort signals", async () => {
    const controller =
      new AbortController();

    fetchMock.mockResolvedValueOnce(
      menuResponse(),
    );

    await menuService.getRestaurantMenu(
      restaurantId,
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

describe("Menu response validation", () => {
  it.each([
    null,
    {},
    "invalid",
    123,
  ])(
    "should reject invalid menu data: %j",
    async (data) => {
      fetchMock.mockResolvedValueOnce(
        createJsonResponse({
          success: true,
          data,
        }),
      );

      await expect(
        menuService.getAllMenuItems(),
      ).rejects.toThrow(
        "Invalid menu API response",
      );
    },
  );

  it("should reject missing menu data", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse({
        success: true,
      }),
    );

    await expect(
      menuService.getAllMenuItems(),
    ).rejects.toThrow(
      "Invalid menu API response",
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
      menuService.getAllMenuItems(),
    ).rejects.toThrow(
      "Invalid menu API response",
    );
  });

  it("should reject null API responses", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse(null),
    );

    await expect(
      menuService.getAllMenuItems(),
    ).rejects.toThrow(
      "Invalid menu API response",
    );
  });
});

// ======================================
// ERROR HANDLING
// ======================================

describe("Menu API error handling", () => {
  it.each([
    400,
    401,
    403,
    404,
    429,
    500,
    503,
  ])(
    "should handle HTTP %s",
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
        menuService.getAllMenuItems(),
      ).rejects.toThrow(
        `Failed to fetch menu (${status})`,
      );
    },
  );

  it("should reject malformed JSON", async () => {
    fetchMock.mockResolvedValueOnce(
      createInvalidResponse(),
    );

    await expect(
      menuService.getAllMenuItems(),
    ).rejects.toBeInstanceOf(SyntaxError);
  });

  it("should preserve network errors", async () => {
    const error = createNetworkError();

    fetchMock.mockRejectedValueOnce(error);

    await expect(
      menuService.getAllMenuItems(),
    ).rejects.toBe(error);
  });

  it("should preserve cancellation errors", async () => {
    const error = createAbortError();

    fetchMock.mockRejectedValueOnce(error);

    await expect(
      menuService.getRestaurantMenu(
        restaurantId,
      ),
    ).rejects.toBe(error);
  });
});

// ======================================
// API CONFIGURATION
// ======================================

describe("Menu API configuration", () => {
  it("should prioritize the internal API URL", async () => {
    vi.resetModules();

    vi.stubEnv(
      "API_URL",
      "https://internal.example.com///",
    );

    vi.stubEnv(
      "NEXT_PUBLIC_API_URL",
      "https://public.example.com",
    );

    const service = await import(
      "@/services/menuService"
    );

    fetchMock.mockResolvedValueOnce(
      menuResponse(),
    );

    await service.getAllMenuItems();

    expect(fetchMock)
      .toHaveBeenCalledWith(
        "https://internal.example.com/api/menu",
        expect.any(Object),
      );
  });

  it("should support the public API URL", async () => {
    vi.resetModules();

    vi.stubEnv("API_URL", undefined);

    vi.stubEnv(
      "NEXT_PUBLIC_API_URL",
      "https://public.example.com/",
    );

    const service = await import(
      "@/services/menuService"
    );

    fetchMock.mockResolvedValueOnce(
      menuResponse(),
    );

    await service.getAllMenuItems();

    expect(fetchMock)
      .toHaveBeenCalledWith(
        "https://public.example.com/api/menu",
        expect.any(Object),
      );
  });

  it("should use localhost as the fallback", async () => {
    vi.resetModules();

    vi.stubEnv("API_URL", undefined);

    vi.stubEnv(
      "NEXT_PUBLIC_API_URL",
      undefined,
    );

    const service = await import(
      "@/services/menuService"
    );

    fetchMock.mockResolvedValueOnce(
      menuResponse(),
    );

    await service.getAllMenuItems();

    expect(fetchMock)
      .toHaveBeenCalledWith(
        "http://localhost:5000/api/menu",
        expect.any(Object),
      );
  });
});

