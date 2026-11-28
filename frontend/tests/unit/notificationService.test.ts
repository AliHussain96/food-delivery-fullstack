
import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import type {
  Notification,
} from "@/services/notificationService";

const API_URL = "http://localhost:5000";

const notification: Notification = {
  _id: "507f1f77bcf86cd799439011",
  userId: "507f1f77bcf86cd799439012",
  orderId: "507f1f77bcf86cd799439013",
  type: "order_placed",
  title: "Order Placed",
  message: "Your order has been placed.",
  isRead: false,
  createdAt: "2026-11-28T12:00:00.000Z",
  updatedAt: "2026-11-28T12:00:00.000Z",
};

let service: typeof import(
  "@/services/notificationService"
);

const fetchMock = vi.fn<typeof fetch>();

function mockResponse(
  data: unknown,
  status = 200,
) {
  fetchMock.mockResolvedValueOnce(
    new Response(JSON.stringify(data), {
      status,
      headers: {
        "Content-Type": "application/json",
      },
    }),
  );
}

beforeEach(async () => {
  vi.resetModules();
  vi.resetAllMocks();

  vi.stubEnv(
    "NEXT_PUBLIC_API_URL",
    API_URL,
  );

  vi.stubGlobal("fetch", fetchMock);

  service = await import(
    "@/services/notificationService"
  );
});

// ======================================
// GET NOTIFICATIONS
// ======================================

describe("getNotifications", () => {
  it("returns notifications and unread count", async () => {
    mockResponse({
      success: true,
      data: [notification],
      unreadCount: 1,
    });

    await expect(
      service.getNotifications(),
    ).resolves.toEqual({
      notifications: [notification],
      unreadCount: 1,
    });
  });

  it("requests the correct endpoint", async () => {
    mockResponse({
      success: true,
      data: [],
      unreadCount: 0,
    });

    await service.getNotifications();

    expect(fetchMock).toHaveBeenCalledWith(
      `${API_URL}/api/notifications`,
      expect.objectContaining({
        credentials: "include",
        cache: "no-store",
      }),
    );
  });

  it("forwards the abort signal", async () => {
    const controller = new AbortController();

    mockResponse({
      success: true,
      data: [],
    });

    await service.getNotifications(
      controller.signal,
    );

    expect(fetchMock).toHaveBeenCalledWith(
      `${API_URL}/api/notifications`,
      expect.objectContaining({
        signal: controller.signal,
      }),
    );
  });

  it("returns defaults when response data is missing", async () => {
    mockResponse({
      success: true,
    });

    await expect(
      service.getNotifications(),
    ).resolves.toEqual({
      notifications: [],
      unreadCount: 0,
    });
  });

  it("handles authentication errors", async () => {
    mockResponse(
      {
        success: false,
        message: "Authentication required",
      },
      401,
    );

    await expect(
      service.getNotifications(),
    ).rejects.toThrow(
      "Authentication required",
    );
  });

  it("handles unsuccessful API responses", async () => {
    mockResponse({
      success: false,
      message: "Unable to load notifications",
    });

    await expect(
      service.getNotifications(),
    ).rejects.toThrow(
      "Unable to load notifications",
    );
  });

  it("provides a fallback error message", async () => {
    mockResponse(
      { success: false },
      500,
    );

    await expect(
      service.getNotifications(),
    ).rejects.toThrow(
      "Notification request failed",
    );
  });

  it("handles network failures", async () => {
    fetchMock.mockRejectedValueOnce(
      new TypeError("Failed to fetch"),
    );

    await expect(
      service.getNotifications(),
    ).rejects.toThrow("Failed to fetch");
  });

  it("propagates request cancellation", async () => {
    const error = new Error("Request aborted");

    error.name = "AbortError";

    fetchMock.mockRejectedValueOnce(error);

    await expect(
      service.getNotifications(),
    ).rejects.toMatchObject({
      name: "AbortError",
    });
  });

  it("rejects invalid JSON responses", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response("Invalid JSON"),
    );

    await expect(
      service.getNotifications(),
    ).rejects.toBeInstanceOf(SyntaxError);
  });
});

// ======================================
// UNREAD COUNT
// ======================================

describe("getUnreadCount", () => {
  it("returns the unread notification count", async () => {
    mockResponse({
      success: true,
      data: {
        unreadCount: 5,
      },
    });

    await expect(
      service.getUnreadCount(),
    ).resolves.toBe(5);
  });

  it("returns zero when count is missing", async () => {
    mockResponse({
      success: true,
      data: {},
    });

    await expect(
      service.getUnreadCount(),
    ).resolves.toBe(0);
  });

  it("returns zero when data is missing", async () => {
    mockResponse({
      success: true,
    });

    await expect(
      service.getUnreadCount(),
    ).resolves.toBe(0);
  });

  it("uses the unread-count endpoint", async () => {
    mockResponse({
      success: true,
      data: { unreadCount: 0 },
    });

    await service.getUnreadCount();

    expect(fetchMock).toHaveBeenCalledWith(
      `${API_URL}/api/notifications/unread-count`,
      expect.objectContaining({
        credentials: "include",
        cache: "no-store",
      }),
    );
  });

  it("forwards the abort signal", async () => {
    const controller = new AbortController();

    mockResponse({
      success: true,
      data: { unreadCount: 0 },
    });

    await service.getUnreadCount(
      controller.signal,
    );

    expect(fetchMock).toHaveBeenCalledWith(
      `${API_URL}/api/notifications/unread-count`,
      expect.objectContaining({
        signal: controller.signal,
      }),
    );
  });

  it("handles unread count failures", async () => {
    mockResponse(
      {
        success: false,
        message: "Unable to load unread count",
      },
      500,
    );

    await expect(
      service.getUnreadCount(),
    ).rejects.toThrow(
      "Unable to load unread count",
    );
  });
});

// ======================================
// MARK INDIVIDUAL NOTIFICATION
// ======================================

describe("markNotificationAsRead", () => {
  it("returns the updated notification", async () => {
    const updated = {
      ...notification,
      isRead: true,
    };

    mockResponse({
      success: true,
      data: updated,
    });

    await expect(
      service.markNotificationAsRead(
        notification._id,
      ),
    ).resolves.toEqual(updated);
  });

  it("uses PATCH with credentials", async () => {
    mockResponse({
      success: true,
      data: notification,
    });

    await service.markNotificationAsRead(
      notification._id,
    );

    expect(fetchMock).toHaveBeenCalledWith(
      `${API_URL}/api/notifications/${notification._id}/read`,
      expect.objectContaining({
        method: "PATCH",
        credentials: "include",
        cache: "no-store",
      }),
    );
  });

  it("encodes notification IDs", async () => {
    mockResponse({
      success: true,
      data: notification,
    });

    await service.markNotificationAsRead(
      "test/id?",
    );

    expect(fetchMock).toHaveBeenCalledWith(
      `${API_URL}/api/notifications/test%2Fid%3F/read`,
      expect.any(Object),
    );
  });

  it("rejects missing notification data", async () => {
    mockResponse({
      success: true,
    });

    await expect(
      service.markNotificationAsRead(
        notification._id,
      ),
    ).rejects.toThrow(
      "Invalid notification response",
    );
  });

  it("handles notification not found", async () => {
    mockResponse(
      {
        success: false,
        message: "Notification not found",
      },
      404,
    );

    await expect(
      service.markNotificationAsRead(
        notification._id,
      ),
    ).rejects.toThrow(
      "Notification not found",
    );
  });

  it("handles forbidden notification access", async () => {
    mockResponse(
      {
        success: false,
        message: "Access denied",
      },
      403,
    );

    await expect(
      service.markNotificationAsRead(
        notification._id,
      ),
    ).rejects.toThrow("Access denied");
  });
});

// ======================================
// MARK ALL NOTIFICATIONS
// ======================================

describe("markAllNotificationsAsRead", () => {
  it("returns the modified count", async () => {
    mockResponse({
      success: true,
      data: {
        modifiedCount: 10,
      },
    });

    await expect(
      service.markAllNotificationsAsRead(),
    ).resolves.toBe(10);
  });

  it("uses the correct PATCH endpoint", async () => {
    mockResponse({
      success: true,
      data: { modifiedCount: 0 },
    });

    await service.markAllNotificationsAsRead();

    expect(fetchMock).toHaveBeenCalledWith(
      `${API_URL}/api/notifications/read-all`,
      expect.objectContaining({
        method: "PATCH",
        credentials: "include",
        cache: "no-store",
      }),
    );
  });

  it("returns zero when modified count is missing", async () => {
    mockResponse({
      success: true,
      data: {},
    });

    await expect(
      service.markAllNotificationsAsRead(),
    ).resolves.toBe(0);
  });

  it("handles unsuccessful updates", async () => {
    mockResponse(
      {
        success: false,
        message: "Unable to update notifications",
      },
      500,
    );

    await expect(
      service.markAllNotificationsAsRead(),
    ).rejects.toThrow(
      "Unable to update notifications",
    );
  });
});

// ======================================
// API CONFIGURATION
// ======================================

describe("Notification API configuration", () => {
  it("removes a trailing slash from the API URL", async () => {
    vi.resetModules();

    vi.stubEnv(
      "NEXT_PUBLIC_API_URL",
      `${API_URL}/`,
    );

    const updatedService = await import(
      "@/services/notificationService"
    );

    mockResponse({
      success: true,
      data: [],
    });

    await updatedService.getNotifications();

    expect(fetchMock).toHaveBeenCalledWith(
      `${API_URL}/api/notifications`,
      expect.any(Object),
    );
  });

  it("uses localhost when API URL is missing", async () => {
    vi.resetModules();

    vi.stubEnv(
      "NEXT_PUBLIC_API_URL",
      "",
    );

    const updatedService = await import(
      "@/services/notificationService"
    );

    mockResponse({
      success: true,
      data: [],
    });

    await updatedService.getNotifications();

    expect(fetchMock).toHaveBeenCalledWith(
      `${API_URL}/api/notifications`,
      expect.any(Object),
    );
  });
});
