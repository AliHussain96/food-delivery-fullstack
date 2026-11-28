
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

let restaurantService: typeof import(
  "@/services/restaurantService"
);

const API_URL = "http://localhost:5000";

const restaurant = {
  _id: "507f1f77bcf86cd799439011",
  name: "Pizza Palace",
  cuisine: "Italian, Pizza",
  rating: 4.5,
  deliveryTime: "25-30 min",
  image: "https://example.com/pizza.jpg",
  description: "Fresh pizzas",
  city: "Udaipur",
  area: "Hiran Magri",
};

const pagination = {
  page: 1,
  limit: 12,
  total: 1,
  totalPages: 1,
};

function restaurantListResponse() {
  return createJsonResponse({
    success: true,
    count: 1,
    data: [restaurant],
  });
}

function restaurantSearchResponse() {
  return createJsonResponse({
    success: true,
    count: 1,
    data: [restaurant],
    pagination,
  });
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

  vi.stubEnv("API_URL", undefined);

  fetchMock = createFetchMock();

  restaurantService = await import(
    "@/services/restaurantService"
  );
});

// ======================================
// RESTAURANT LIST
// ======================================

describe("Restaurant list service", () => {
  it("should fetch restaurants", async () => {
    fetchMock.mockResolvedValueOnce(
      restaurantListResponse(),
    );

    await expect(
      restaurantService.getRestaurants(),
    ).resolves.toEqual([restaurant]);
  });

  it("should use the correct endpoint", async () => {
    fetchMock.mockResolvedValueOnce(
      restaurantListResponse(),
    );

    await restaurantService.getRestaurants();

    expect(fetchMock)
      .toHaveBeenCalledWith(
        `${API_URL}/api/restaurants`,

        expect.objectContaining({
          cache: "no-store",
        }),
      );
  });

  it("should return an empty restaurant list", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse({
        success: true,
        count: 0,
        data: [],
      }),
    );

    await expect(
      restaurantService.getRestaurants(),
    ).resolves.toEqual([]);
  });

  it("should filter restaurants by city", async () => {
    fetchMock.mockResolvedValueOnce(
      restaurantListResponse(),
    );

    await restaurantService.getRestaurants({
      city: "Udaipur",
    });

    const url = new URL(
      String(fetchMock.mock.calls[0][0]),
    );

    expect(
      url.searchParams.get("city"),
    ).toBe("Udaipur");
  });

  it("should filter restaurants by area", async () => {
    fetchMock.mockResolvedValueOnce(
      restaurantListResponse(),
    );

    await restaurantService.getRestaurants({
      area: "Hiran Magri",
    });

    const url = new URL(
      String(fetchMock.mock.calls[0][0]),
    );

    expect(
      url.searchParams.get("area"),
    ).toBe("Hiran Magri");
  });

  it("should support combined location filters", async () => {
    fetchMock.mockResolvedValueOnce(
      restaurantListResponse(),
    );

    await restaurantService.getRestaurants({
      city: "Udaipur",
      area: "Hiran Magri",
    });

    const url = new URL(
      String(fetchMock.mock.calls[0][0]),
    );

    expect(
      url.searchParams.get("city"),
    ).toBe("Udaipur");

    expect(
      url.searchParams.get("area"),
    ).toBe("Hiran Magri");
  });

  it("should trim location filters", async () => {
    fetchMock.mockResolvedValueOnce(
      restaurantListResponse(),
    );

    await restaurantService.getRestaurants({
      city: "  Udaipur  ",
      area: "  Hiran Magri  ",
    });

    const url = new URL(
      String(fetchMock.mock.calls[0][0]),
    );

    expect(
      url.searchParams.get("city"),
    ).toBe("Udaipur");

    expect(
      url.searchParams.get("area"),
    ).toBe("Hiran Magri");
  });

  it("should ignore empty location filters", async () => {
    fetchMock.mockResolvedValueOnce(
      restaurantListResponse(),
    );

    await restaurantService.getRestaurants({
      city: " ",
      area: "",
    });

    expect(fetchMock)
      .toHaveBeenCalledWith(
        `${API_URL}/api/restaurants`,
        expect.any(Object),
      );
  });

  it("should encode special characters in filters", async () => {
    fetchMock.mockResolvedValueOnce(
      restaurantListResponse(),
    );

    await restaurantService.getRestaurants({
      area: "Sector 4 & 5",
    });

    const url = new URL(
      String(fetchMock.mock.calls[0][0]),
    );

    expect(
      url.searchParams.get("area"),
    ).toBe("Sector 4 & 5");
  });

  it("should forward abort signals", async () => {
    const controller =
      new AbortController();

    fetchMock.mockResolvedValueOnce(
      restaurantListResponse(),
    );

    await restaurantService.getRestaurants(
      {},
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

  it.each([
    null,
    {},
    "invalid",
    123,
  ])(
    "should reject invalid restaurant list data: %j",
    async (data) => {
      fetchMock.mockResolvedValueOnce(
        createJsonResponse({
          success: true,
          data,
        }),
      );

      await expect(
        restaurantService.getRestaurants(),
      ).rejects.toThrow(
        "Invalid restaurant list response",
      );
    },
  );
});

// ======================================
// ADVANCED RESTAURANT SEARCH
// ======================================

describe("Advanced restaurant search", () => {
  it("should return restaurants and pagination", async () => {
    fetchMock.mockResolvedValueOnce(
      restaurantSearchResponse(),
    );

    const result =
      await restaurantService.searchRestaurants();

    expect(result).toEqual({
      restaurants: [restaurant],
      count: 1,
      pagination,
    });
  });

  it("should use the restaurant search endpoint", async () => {
    fetchMock.mockResolvedValueOnce(
      restaurantSearchResponse(),
    );

    await restaurantService.searchRestaurants();

    const url = new URL(
      String(fetchMock.mock.calls[0][0]),
    );

    expect(url.pathname)
      .toBe("/api/restaurants");

    expect(fetchMock)
      .toHaveBeenCalledWith(
        expect.any(String),

        expect.objectContaining({
          method: "GET",
          cache: "no-store",
        }),
      );
  });

  it("should return empty search results", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse({
        success: true,
        count: 0,
        data: [],
        pagination: {
          ...pagination,
          total: 0,
        },
      }),
    );

    const result =
      await restaurantService.searchRestaurants();

    expect(result.restaurants)
      .toEqual([]);

    expect(result.count).toBe(0);
  });

  it("should reject invalid search data", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse({
        success: true,
        data: {},
        pagination,
      }),
    );

    await expect(
      restaurantService.searchRestaurants(),
    ).rejects.toThrow(
      "Invalid restaurant search response",
    );
  });

  it("should reject missing pagination information", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse({
        success: true,
        data: [restaurant],
        count: 1,
      }),
    );

    await expect(
      restaurantService.searchRestaurants(),
    ).rejects.toThrow(
      "Restaurant pagination information is missing",
    );
  });

  it("should forward search cancellation signals", async () => {
    const controller =
      new AbortController();

    fetchMock.mockResolvedValueOnce(
      restaurantSearchResponse(),
    );

    await restaurantService.searchRestaurants(
      {},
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
// RESTAURANT DETAILS
// ======================================

describe("Restaurant details service", () => {
  it("should fetch a restaurant by ID", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse({
        success: true,
        data: restaurant,
      }),
    );

    await expect(
      restaurantService.getRestaurantById(
        restaurant._id,
      ),
    ).resolves.toEqual(restaurant);
  });

  it("should use the correct details endpoint", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse({
        success: true,
        data: restaurant,
      }),
    );

    await restaurantService.getRestaurantById(
      restaurant._id,
    );

    expect(fetchMock)
      .toHaveBeenCalledWith(
        `${API_URL}/api/restaurants/${restaurant._id}`,

        expect.objectContaining({
          cache: "no-store",
        }),
      );
  });

  it("should encode restaurant IDs", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse({
        success: true,
        data: restaurant,
      }),
    );

    await restaurantService.getRestaurantById(
      "restaurant/123",
    );

    expect(fetchMock)
      .toHaveBeenCalledWith(
        `${API_URL}/api/restaurants/restaurant%2F123`,
        expect.any(Object),
      );
  });

  it.each([400, 404])(
    "should return null for HTTP %s",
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
        restaurantService.getRestaurantById(
          "invalid-id",
        ),
      ).resolves.toBeNull();
    },
  );

  it("should reject missing restaurant data", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse({
        success: true,
      }),
    );

    await expect(
      restaurantService.getRestaurantById(
        restaurant._id,
      ),
    ).rejects.toThrow(
      "Invalid restaurant API response",
    );
  });

  it("should forward details abort signals", async () => {
    const controller =
      new AbortController();

    fetchMock.mockResolvedValueOnce(
      createJsonResponse({
        success: true,
        data: restaurant,
      }),
    );

    await restaurantService.getRestaurantById(
      restaurant._id,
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
// ERROR HANDLING
// ======================================

describe("Restaurant API error handling", () => {
  it("should preserve backend error messages", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse(
        {
          success: false,
          message: "Restaurant unavailable",
        },
        500,
      ),
    );

    await expect(
      restaurantService.getRestaurants(),
    ).rejects.toThrow(
      "Restaurant unavailable",
    );
  });

  it("should reject unsuccessful responses", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse({
        success: false,
      }),
    );

    await expect(
      restaurantService.getRestaurants(),
    ).rejects.toThrow(
      "Restaurant API request failed",
    );
  });

  it("should reject malformed JSON", async () => {
    fetchMock.mockResolvedValueOnce(
      createInvalidResponse(),
    );

    await expect(
      restaurantService.getRestaurants(),
    ).rejects.toThrow(
      "Invalid restaurant API response",
    );
  });

  it("should preserve network errors", async () => {
    const error = createNetworkError();

    fetchMock.mockRejectedValueOnce(error);

    await expect(
      restaurantService.getRestaurants(),
    ).rejects.toBe(error);
  });

  it("should preserve fetch cancellation errors", async () => {
    const error = createAbortError();

    fetchMock.mockRejectedValueOnce(error);

    await expect(
      restaurantService.getRestaurants(),
    ).rejects.toBe(error);
  });

  it("should preserve response parsing cancellation errors", async () => {
    const error = createAbortError();

    const response =
      restaurantListResponse();

    vi.spyOn(response, "json")
      .mockRejectedValueOnce(error);

    fetchMock.mockResolvedValueOnce(
      response,
    );

    await expect(
      restaurantService.getRestaurants(),
    ).rejects.toBe(error);
  });
});

// ======================================
// API CONFIGURATION
// ======================================

describe("Restaurant API configuration", () => {
  it("should prioritize the public API URL", async () => {
    vi.resetModules();

    vi.stubEnv(
      "NEXT_PUBLIC_API_URL",
      "https://public.example.com///",
    );

    vi.stubEnv(
      "API_URL",
      "https://internal.example.com",
    );

    const service = await import(
      "@/services/restaurantService"
    );

    fetchMock.mockResolvedValueOnce(
      restaurantListResponse(),
    );

    await service.getRestaurants();

    expect(fetchMock)
      .toHaveBeenCalledWith(
        "https://public.example.com/api/restaurants",
        expect.any(Object),
      );
  });

  it("should support the internal API URL", async () => {
    vi.resetModules();

    vi.stubEnv(
      "NEXT_PUBLIC_API_URL",
      undefined,
    );

    vi.stubEnv(
      "API_URL",
      "https://internal.example.com/",
    );

    const service = await import(
      "@/services/restaurantService"
    );

    fetchMock.mockResolvedValueOnce(
      restaurantListResponse(),
    );

    await service.getRestaurants();

    expect(fetchMock)
      .toHaveBeenCalledWith(
        "https://internal.example.com/api/restaurants",
        expect.any(Object),
      );
  });

  it("should use localhost as the fallback", async () => {
    vi.resetModules();

    vi.stubEnv(
      "NEXT_PUBLIC_API_URL",
      undefined,
    );

    vi.stubEnv("API_URL", undefined);

    const service = await import(
      "@/services/restaurantService"
    );

    fetchMock.mockResolvedValueOnce(
      restaurantListResponse(),
    );

    await service.getRestaurants();

    expect(fetchMock)
      .toHaveBeenCalledWith(
        "http://localhost:5000/api/restaurants",
        expect.any(Object),
      );
  });
});

