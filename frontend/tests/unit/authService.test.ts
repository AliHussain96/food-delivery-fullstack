
import {
  afterEach,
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
  AuthUser,
} from "@/services/authService";

let fetchMock: ReturnType<
  typeof createFetchMock
>;

let authService: typeof import(
  "@/services/authService"
);

const API_URL = "http://localhost:5000";

const user: AuthUser = {
  _id: "507f1f77bcf86cd799439011",
  name: "Test Customer",
  email: "customer@example.com",
  role: "customer",
};

const PASSWORD = "FoodNest@Test123";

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

  authService = await import(
    "@/services/authService"
  );
});

afterEach(() => {
  vi.useRealTimers();
});

// ======================================
// REGISTRATION
// ======================================

describe("User registration", () => {
  it("should register a user successfully", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse(
        {
          success: true,
          data: user,
        },
        201,
      ),
    );

    const result =
      await authService.registerUser(
        user.name,
        user.email,
        PASSWORD,
      );

    expect(result).toEqual(user);
  });

  it("should send the correct registration payload", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse({
        success: true,
        data: user,
      }),
    );

    await authService.registerUser(
      user.name,
      user.email,
      PASSWORD,
    );

    expect(fetchMock)
      .toHaveBeenCalledWith(
        `${API_URL}/api/auth/register`,

        expect.objectContaining({
          method: "POST",

          credentials: "include",

          cache: "no-store",

          headers: {
            "Content-Type":
              "application/json",
          },

          body: JSON.stringify({
            name: user.name,
            email: user.email,
            password: PASSWORD,
          }),

          signal: expect.anything(),
        }),
      );
  });

  it("should handle duplicate email errors", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse(
        {
          success: false,
          message: "Email already exists",
        },
        409,
      ),
    );

    await expect(
      authService.registerUser(
        user.name,
        user.email,
        PASSWORD,
      ),
    ).rejects.toThrow(
      "Email already exists",
    );
  });

  it("should handle registration validation errors", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse(
        {
          success: false,
          message: "Invalid registration data",
        },
        400,
      ),
    );

    await expect(
      authService.registerUser(
        "",
        "invalid-email",
        "123",
      ),
    ).rejects.toThrow(
      "Invalid registration data",
    );
  });
});

// ======================================
// LOGIN
// ======================================

describe("User login", () => {
  it("should log in successfully", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse({
        success: true,
        data: user,
      }),
    );

    await expect(
      authService.loginUser(
        user.email,
        PASSWORD,
      ),
    ).resolves.toEqual(user);
  });

  it("should send correct login credentials", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse({
        success: true,
        data: user,
      }),
    );

    await authService.loginUser(
      user.email,
      PASSWORD,
    );

    expect(fetchMock)
      .toHaveBeenCalledWith(
        `${API_URL}/api/auth/login`,

        expect.objectContaining({
          method: "POST",

          credentials: "include",

          cache: "no-store",

          body: JSON.stringify({
            email: user.email,
            password: PASSWORD,
          }),
        }),
      );
  });

  it.each([
    "customer",
    "restaurant_owner",
    "delivery_partner",
    "admin",
  ] as const)(
    "should support the %s role",
    async (role) => {
      fetchMock.mockResolvedValueOnce(
        createJsonResponse({
          success: true,
          data: {
            ...user,
            role,
          },
        }),
      );

      const result =
        await authService.loginUser(
          user.email,
          PASSWORD,
        );

      expect(result.role).toBe(role);
    },
  );

  it("should reject invalid credentials", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse(
        {
          success: false,
          message: "Invalid credentials",
        },
        401,
      ),
    );

    await expect(
      authService.loginUser(
        user.email,
        "wrong-password",
      ),
    ).rejects.toThrow(
      "Invalid credentials",
    );
  });

  it("should reject unsuccessful API responses", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse({
        success: false,
        message: "Login failed",
      }),
    );

    await expect(
      authService.loginUser(
        user.email,
        PASSWORD,
      ),
    ).rejects.toThrow("Login failed");
  });

  it("should reject responses without user data", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse({
        success: true,
      }),
    );

    await expect(
      authService.loginUser(
        user.email,
        PASSWORD,
      ),
    ).rejects.toThrow(
      "Authentication failed (200)",
    );
  });

  it("should provide a fallback error message", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse(
        {
          success: false,
        },
        500,
      ),
    );

    await expect(
      authService.loginUser(
        user.email,
        PASSWORD,
      ),
    ).rejects.toThrow(
      "Authentication failed (500)",
    );
  });
});

// ======================================
// CURRENT AUTHENTICATED USER
// ======================================

describe("Current authenticated user", () => {
  it("should return the current user", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse({
        success: true,
        data: user,
      }),
    );

    await expect(
      authService.getCurrentUser(),
    ).resolves.toEqual(user);
  });

  it("should include authentication cookies", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse({
        success: true,
        data: user,
      }),
    );

    await authService.getCurrentUser();

    expect(fetchMock)
      .toHaveBeenCalledWith(
        `${API_URL}/api/auth/me`,

        expect.objectContaining({
          method: "GET",
          credentials: "include",
          cache: "no-store",
        }),
      );
  });

  it("should return null for unauthenticated users", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse(
        {
          success: false,
        },
        401,
      ),
    );

    await expect(
      authService.getCurrentUser(),
    ).resolves.toBeNull();
  });

  it("should return null when user data is missing", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse({
        success: true,
      }),
    );

    await expect(
      authService.getCurrentUser(),
    ).resolves.toBeNull();
  });

  it("should handle server errors", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse(
        {
          success: false,
          message: "Server unavailable",
        },
        500,
      ),
    );

    await expect(
      authService.getCurrentUser(),
    ).rejects.toThrow(
      "Server unavailable",
    );
  });

  it("should provide a fallback session error", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse(
        {
          success: false,
        },
        503,
      ),
    );

    await expect(
      authService.getCurrentUser(),
    ).rejects.toThrow(
      "Unable to check login status (503)",
    );
  });
});

// ======================================
// LOGOUT
// ======================================

describe("User logout", () => {
  it("should log out successfully", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse({
        success: true,
      }),
    );

    await expect(
      authService.logoutUser(),
    ).resolves.toBeUndefined();
  });

  it("should send the correct logout request", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse({
        success: true,
      }),
    );

    await authService.logoutUser();

    expect(fetchMock)
      .toHaveBeenCalledWith(
        `${API_URL}/api/auth/logout`,

        expect.objectContaining({
          method: "POST",
          credentials: "include",
          cache: "no-store",
        }),
      );
  });

  it("should handle logout errors", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse(
        {
          success: false,
          message: "Unable to logout",
        },
        500,
      ),
    );

    await expect(
      authService.logoutUser(),
    ).rejects.toThrow(
      "Unable to logout",
    );
  });

  it("should provide a fallback logout error", async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse(
        {
          success: false,
        },
        500,
      ),
    );

    await expect(
      authService.logoutUser(),
    ).rejects.toThrow(
      "Logout failed (500)",
    );
  });
});

// ======================================
// INVALID RESPONSES
// ======================================

describe("Authentication response validation", () => {
  it("should reject malformed JSON", async () => {
    fetchMock.mockResolvedValueOnce(
      createInvalidResponse(200),
    );

    await expect(
      authService.loginUser(
        user.email,
        PASSWORD,
      ),
    ).rejects.toThrow(
      "Invalid authentication response (200)",
    );
  });

  it.each([
    null,
    "invalid-response",
    123,
    {},
    { success: "true" },
    { success: 1 },
    [],
  ])(
    "should reject invalid response structure: %j",
    async (payload) => {
      fetchMock.mockResolvedValueOnce(
        createJsonResponse(payload),
      );

      await expect(
        authService.getCurrentUser(),
      ).rejects.toThrow(
        "Invalid authentication response",
      );
    },
  );
});

// ======================================
// NETWORK ERRORS AND TIMEOUTS
// ======================================

describe("Authentication network security", () => {
  it("should preserve network errors", async () => {
    const error = createNetworkError();

    fetchMock.mockRejectedValueOnce(error);

    await expect(
      authService.loginUser(
        user.email,
        PASSWORD,
      ),
    ).rejects.toBe(error);
  });

  it("should abort requests after 15 seconds", async () => {
    vi.useFakeTimers();

    fetchMock.mockImplementationOnce(
      (_url, options) =>
        new Promise<Response>(
          (_resolve, reject) => {
            options?.signal?.addEventListener(
              "abort",
              () => reject(
                createAbortError(),
              ),
              { once: true },
            );
          },
        ),
    );

    const request =
      authService.getCurrentUser();

    const assertion = expect(
      request,
    ).rejects.toThrow(
      "Authentication request timed out. Please check your backend server.",
    );

    await vi.advanceTimersByTimeAsync(
      15000,
    );

    await assertion;
  });

  it("should clear timeout after successful requests", async () => {
    vi.useFakeTimers();

    fetchMock.mockResolvedValueOnce(
      createJsonResponse({
        success: true,
        data: user,
      }),
    );

    await authService.getCurrentUser();

    expect(vi.getTimerCount()).toBe(0);
  });

  it("should clear timeout after failed requests", async () => {
    vi.useFakeTimers();

    fetchMock.mockRejectedValueOnce(
      createNetworkError(),
    );

    await expect(
      authService.getCurrentUser(),
    ).rejects.toThrow("Failed to fetch");

    expect(vi.getTimerCount()).toBe(0);
  });

  it("should enforce timeout while reading the response body", async () => {
    vi.useFakeTimers();

    fetchMock.mockImplementationOnce(
      async (_url, options) => {
        const response =
          createJsonResponse({
            success: true,
            data: user,
          });

        vi.spyOn(
          response,
          "arrayBuffer",
        ).mockImplementation(
          () =>
            new Promise<ArrayBuffer>(
              (_resolve, reject) => {
                options?.signal?.addEventListener(
                  "abort",
                  () => reject(
                    createAbortError(),
                  ),
                  { once: true },
                );
              },
            ),
        );

        return response;
      },
    );

    const request =
      authService.getCurrentUser();

    const assertion = expect(
      request,
    ).rejects.toThrow(
      "Authentication request timed out",
    );

    await vi.advanceTimersByTimeAsync(
      15000,
    );

    await assertion;
  });
});

// ======================================
// API CONFIGURATION
// ======================================

describe("Authentication API configuration", () => {
  it("should remove trailing URL slashes", async () => {
    vi.resetModules();

    vi.stubEnv(
      "NEXT_PUBLIC_API_URL",
      "https://api.example.com///",
    );

    const service = await import(
      "@/services/authService"
    );

    fetchMock.mockResolvedValueOnce(
      createJsonResponse({
        success: true,
        data: user,
      }),
    );

    await service.getCurrentUser();

    expect(fetchMock)
      .toHaveBeenCalledWith(
        "https://api.example.com/api/auth/me",
        expect.any(Object),
      );
  });

  it("should use localhost as the fallback API URL", async () => {
    vi.resetModules();

    vi.stubEnv(
      "NEXT_PUBLIC_API_URL",
      undefined,
    );

    const service = await import(
      "@/services/authService"
    );

    fetchMock.mockResolvedValueOnce(
      createJsonResponse({
        success: true,
        data: user,
      }),
    );

    await service.getCurrentUser();

    expect(fetchMock)
      .toHaveBeenCalledWith(
        "http://localhost:5000/api/auth/me",
        expect.any(Object),
      );
  });
});

