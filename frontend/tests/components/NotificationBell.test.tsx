
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";

import userEvent from "@testing-library/user-event";

import NotificationBell from
  "@/components/notifications/NotificationBell";

import type {
  Notification,
} from "@/services/notificationService";

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  useSocket: vi.fn(),
  push: vi.fn(),
  getNotifications: vi.fn(),
  markNotificationAsRead: vi.fn(),
  markAllNotificationsAsRead: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mocks.push,
  }),
}));

vi.mock("@/context/AuthContext", () => ({
  useAuth: mocks.useAuth,
}));

vi.mock("@/context/SocketContext", () => ({
  useSocket: mocks.useSocket,
}));

vi.mock("@/services/notificationService", () => ({
  getNotifications: mocks.getNotifications,
  markNotificationAsRead:
    mocks.markNotificationAsRead,
  markAllNotificationsAsRead:
    mocks.markAllNotificationsAsRead,
}));

const customer = {
  _id: "customer-1",
  name: "Test Customer",
  email: "customer@example.com",
  role: "customer",
};

const orderId = "507f1f77bcf86cd799439011";

const notification: Notification = {
  _id: "notification-1",
  userId: customer._id,
  orderId,
  type: "order_placed",
  title: "Order Placed",
  message: "Your order has been placed.",
  isRead: false,
  createdAt: "2026-11-28T12:00:00.000Z",
  updatedAt: "2026-11-28T12:00:00.000Z",
};

const readNotification: Notification = {
  ...notification,
  _id: "notification-2",
  type: "order_confirmed",
  title: "Order Confirmed",
  message: "Your order has been confirmed.",
  isRead: true,
};

type Listener = () => void;

function createMockSocket() {
  const listeners = new Map<string, Listener>();

  return {
    connected: false,

    on: vi.fn(
      (event: string, listener: Listener) => {
        listeners.set(event, listener);
      },
    ),

    off: vi.fn(
      (event: string, listener: Listener) => {
        if (listeners.get(event) === listener) {
          listeners.delete(event);
        }
      },
    ),

    trigger(event: string) {
      listeners.get(event)?.();
    },
  };
}

let socket: ReturnType<typeof createMockSocket>;

beforeEach(() => {
  vi.resetAllMocks();

  socket = createMockSocket();

  mocks.useAuth.mockReturnValue({
    user: customer,
    authLoading: false,
  });

  mocks.useSocket.mockReturnValue({
    socket,
    isConnected: false,
    socketError: null,
  });

  mocks.getNotifications.mockResolvedValue({
    notifications: [
      notification,
      readNotification,
    ],
    unreadCount: 1,
  });

  mocks.markNotificationAsRead.mockResolvedValue({
    ...notification,
    isRead: true,
  });

  mocks.markAllNotificationsAsRead
    .mockResolvedValue(1);
});

afterEach(() => {
  vi.useRealTimers();
});

function bellButton() {
  return screen.getByRole("button", {
    name: /^Notifications, \d+ unread$/,
  });
}

async function renderBell() {
  const result = render(<NotificationBell />);

  await screen.findByRole("button", {
    name: "Notifications, 1 unread",
  });

  return result;
}

async function openDropdown() {
  const user = userEvent.setup();

  await user.click(bellButton());

  await screen.findByRole("heading", {
    name: "Notifications",
  });

  return user;
}

// ======================================
// AUTHENTICATION
// ======================================

describe("NotificationBell authentication", () => {
  it("hides notifications for guests", () => {
    mocks.useAuth.mockReturnValue({
      user: null,
      authLoading: false,
    });

    render(<NotificationBell />);

    expect(screen.queryByRole("button"))
      .not.toBeInTheDocument();

    expect(mocks.getNotifications)
      .not.toHaveBeenCalled();
  });

  it("waits for authentication", () => {
    mocks.useAuth.mockReturnValue({
      user: customer,
      authLoading: true,
    });

    render(<NotificationBell />);

    expect(screen.queryByRole("button"))
      .not.toBeInTheDocument();
  });

  it("loads notifications for authenticated users", async () => {
    await renderBell();

    expect(mocks.getNotifications)
      .toHaveBeenCalledWith(
        expect.any(AbortSignal),
      );
  });

  it("hides the bell after logout", async () => {
    const { rerender } = await renderBell();

    mocks.useAuth.mockReturnValue({
      user: null,
      authLoading: false,
    });

    rerender(<NotificationBell />);

    expect(screen.queryByRole("button"))
      .not.toBeInTheDocument();
  });
});

// ======================================
// UNREAD COUNTS
// ======================================

describe("NotificationBell unread counts", () => {
  it("displays the unread count", async () => {
    await renderBell();

    expect(bellButton()).toHaveTextContent("1");
  });

  it("caps the visible badge at 99+", async () => {
    mocks.getNotifications.mockResolvedValue({
      notifications: [notification],
      unreadCount: 150,
    });

    render(<NotificationBell />);

    expect(await screen.findByRole("button", {
      name: "Notifications, 150 unread",
    })).toHaveTextContent("99+");
  });

  it("does not display a zero badge", async () => {
    mocks.getNotifications.mockResolvedValue({
      notifications: [],
      unreadCount: 0,
    });

    render(<NotificationBell />);

    await waitFor(() => {
      expect(mocks.getNotifications)
        .toHaveBeenCalled();
    });

    expect(bellButton())
      .not.toHaveTextContent("0");
  });
});

// ======================================
// DROPDOWN INTERACTIONS
// ======================================

describe("NotificationBell dropdown", () => {
  it("starts with the dropdown closed", async () => {
    await renderBell();

    expect(bellButton())
      .toHaveAttribute("aria-expanded", "false");

    expect(screen.queryByRole("region", {
      name: "Notifications",
    })).not.toBeInTheDocument();
  });

  it("opens the notification dropdown", async () => {
    await renderBell();
    await openDropdown();

    expect(bellButton())
      .toHaveAttribute("aria-expanded", "true");

    expect(screen.getByRole("region", {
      name: "Notifications",
    })).toBeInTheDocument();
  });

  it("displays notification titles and messages", async () => {
    await renderBell();
    await openDropdown();

    expect(screen.getByText(notification.title))
      .toBeInTheDocument();

    expect(screen.getByText(notification.message))
      .toBeInTheDocument();

    expect(screen.getByText(readNotification.title))
      .toBeInTheDocument();
  });

  it("identifies unread notifications", async () => {
    await renderBell();
    await openDropdown();

    expect(screen.getByLabelText("Unread"))
      .toBeInTheDocument();
  });

  it("closes using the close button", async () => {
    await renderBell();

    const user = await openDropdown();

    await user.click(
      screen.getByRole("button", {
        name: "Close notifications",
      }),
    );

    expect(bellButton())
      .toHaveAttribute("aria-expanded", "false");
  });

  it("closes when Escape is pressed", async () => {
    await renderBell();

    const user = await openDropdown();

    await user.keyboard("{Escape}");

    expect(bellButton())
      .toHaveAttribute("aria-expanded", "false");
  });

  it("closes when clicking outside", async () => {
    await renderBell();
    await openDropdown();

    fireEvent.mouseDown(document.body);

    expect(bellButton())
      .toHaveAttribute("aria-expanded", "false");
  });

  it("closes when the bell is clicked again", async () => {
    await renderBell();

    const user = await openDropdown();

    await user.click(bellButton());

    expect(bellButton())
      .toHaveAttribute("aria-expanded", "false");
  });

  it("displays an empty notification state", async () => {
    mocks.getNotifications.mockResolvedValue({
      notifications: [],
      unreadCount: 0,
    });

    render(<NotificationBell />);

    await openDropdown();

    expect(await screen.findByText(
      "No notifications yet",
    )).toBeInTheDocument();
  });

  it("displays a loading state", async () => {
    mocks.getNotifications.mockReturnValue(
      new Promise(() => {}),
    );

    render(<NotificationBell />);

    await openDropdown();

    expect(screen.getByText(
      "Loading notifications...",
    )).toBeInTheDocument();
  });

  it("displays notification loading errors", async () => {
    mocks.getNotifications.mockRejectedValue(
      new Error("Notification service unavailable"),
    );

    render(<NotificationBell />);

    await openDropdown();

    expect(await screen.findByRole("alert"))
      .toHaveTextContent(
        "Notification service unavailable",
      );
  });

  it("refreshes notifications manually", async () => {
    await renderBell();

    const user = await openDropdown();

    const refreshButton = screen.getByRole(
      "button",
      { name: "Refresh notifications" },
    );

    await waitFor(() => {
      expect(refreshButton).toBeEnabled();
    });

    mocks.getNotifications.mockClear();

    await user.click(refreshButton);

    expect(mocks.getNotifications)
      .toHaveBeenCalledTimes(1);
  });
});

// ======================================
// MARK INDIVIDUAL NOTIFICATIONS
// ======================================

describe("NotificationBell individual updates", () => {
  it("marks unread notifications as read", async () => {
    await renderBell();

    const user = await openDropdown();

    await user.click(
      screen.getByRole("button", {
        name: /Order Placed/,
      }),
    );

    await waitFor(() => {
      expect(mocks.markNotificationAsRead)
        .toHaveBeenCalledExactlyOnceWith(
          notification._id,
        );
    });
  });

  it("does not mark an already read notification again", async () => {
    await renderBell();

    const user = await openDropdown();

    await user.click(
      screen.getByRole("button", {
        name: /Order Confirmed/,
      }),
    );

    expect(mocks.markNotificationAsRead)
      .not.toHaveBeenCalled();
  });

  it.each([
    ["customer", `/orders/${orderId}`],
    ["restaurant_owner", "/owner/orders"],
    ["delivery_partner", "/delivery/dashboard"],
  ])(
    "navigates %s to the correct page",
    async (role, destination) => {
      mocks.useAuth.mockReturnValue({
        user: {
          ...customer,
          role,
        },
        authLoading: false,
      });

      await renderBell();

      const user = await openDropdown();

      await user.click(
        screen.getByRole("button", {
          name: /Order Placed/,
        }),
      );

      await waitFor(() => {
        expect(mocks.push)
          .toHaveBeenCalledWith(destination);
      });
    },
  );

  it("handles notification update errors", async () => {
    mocks.markNotificationAsRead.mockRejectedValueOnce(
      new Error("Unable to update notification"),
    );

    await renderBell();

    const user = await openDropdown();

    await user.click(
      screen.getByRole("button", {
        name: /Order Placed/,
      }),
    );

    expect(await screen.findByRole("alert"))
      .toHaveTextContent(
        "Unable to update notification",
      );

    expect(mocks.push).not.toHaveBeenCalled();
  });

  it("does not navigate when order ID is missing", async () => {
    mocks.getNotifications.mockResolvedValue({
      notifications: [
        {
          ...notification,
          orderId: undefined,
        },
      ],
      unreadCount: 1,
    });

    await renderBell();

    const user = await openDropdown();

    await user.click(
      screen.getByRole("button", {
        name: /Order Placed/,
      }),
    );

    await waitFor(() => {
      expect(bellButton())
        .toHaveAttribute("aria-expanded", "false");
    });

    expect(mocks.push).not.toHaveBeenCalled();
  });
});

// ======================================
// MARK ALL NOTIFICATIONS
// ======================================

describe("NotificationBell mark all as read", () => {
  it("marks all notifications as read", async () => {
    await renderBell();

    const user = await openDropdown();

    mocks.getNotifications.mockResolvedValue({
      notifications: [
        {
          ...notification,
          isRead: true,
        },
        readNotification,
      ],
      unreadCount: 0,
    });

    await user.click(
      screen.getByRole("button", {
        name: "Mark all as read",
      }),
    );

    expect(mocks.markAllNotificationsAsRead)
      .toHaveBeenCalledTimes(1);

    expect(await screen.findByRole("button", {
      name: "Notifications, 0 unread",
    })).toBeInTheDocument();
  });

  it("disables mark all when no unread notifications exist", async () => {
    mocks.getNotifications.mockResolvedValue({
      notifications: [readNotification],
      unreadCount: 0,
    });

    render(<NotificationBell />);

    await openDropdown();

    expect(screen.getByRole("button", {
      name: "Mark all as read",
    })).toBeDisabled();
  });

  it("handles mark-all failures", async () => {
    mocks.markAllNotificationsAsRead.mockRejectedValueOnce(
      new Error("Update failed"),
    );

    await renderBell();

    const user = await openDropdown();

    await user.click(
      screen.getByRole("button", {
        name: "Mark all as read",
      }),
    );

    expect(await screen.findByRole("alert"))
      .toHaveTextContent("Update failed");
  });

  it("prevents duplicate mark-all requests", async () => {
    let resolveUpdate!: (count: number) => void;

    mocks.markAllNotificationsAsRead.mockReturnValueOnce(
      new Promise<number>((resolve) => {
        resolveUpdate = resolve;
      }),
    );

    await renderBell();

    const user = await openDropdown();

    await user.click(
      screen.getByRole("button", {
        name: "Mark all as read",
      }),
    );

    const button = screen.getByRole("button", {
      name: "Updating...",
    });

    expect(button).toBeDisabled();

    await user.click(button);

    expect(mocks.markAllNotificationsAsRead)
      .toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveUpdate(1);
    });
  });
});

// ======================================
// REAL-TIME NOTIFICATIONS
// ======================================

describe("NotificationBell socket events", () => {
  it.each([
    "notification:new",
    "notification:read",
    "notification:read_all",
    "connect",
  ])(
    "refreshes notifications after %s",
    async (event) => {
      await renderBell();

      mocks.getNotifications.mockClear();

      await act(async () => {
        socket.trigger(event);
      });

      expect(mocks.getNotifications)
        .toHaveBeenCalledTimes(1);
    },
  );

  it("displays real-time connection status", async () => {
    mocks.useSocket.mockReturnValue({
      socket,
      isConnected: true,
      socketError: null,
    });

    await renderBell();
    await openDropdown();

    expect(screen.getByText(
      "Real-time notifications active",
    )).toBeInTheDocument();
  });

  it("displays fallback refresh status", async () => {
    await renderBell();
    await openDropdown();

    expect(screen.getByText(
      "Automatic refresh enabled",
    )).toBeInTheDocument();
  });

  it("removes all socket listeners on unmount", async () => {
    const { unmount } = await renderBell();

    unmount();

    for (const event of [
      "notification:new",
      "notification:read",
      "notification:read_all",
      "connect",
    ]) {
      expect(socket.off).toHaveBeenCalledWith(
        event,
        expect.any(Function),
      );
    }
  });
});

// ======================================
// FALLBACK POLLING
// ======================================

describe("NotificationBell fallback polling", () => {
  it("refreshes every 30 seconds while offline", async () => {
    vi.useFakeTimers();

    vi.spyOn(
      document,
      "visibilityState",
      "get",
    ).mockReturnValue("visible");

    render(<NotificationBell />);

    await act(async () => {});

    mocks.getNotifications.mockClear();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30000);
    });

    expect(mocks.getNotifications)
      .toHaveBeenCalledTimes(1);
  });

  it("does not poll while connected", async () => {
    vi.useFakeTimers();

    mocks.useSocket.mockReturnValue({
      socket,
      isConnected: true,
      socketError: null,
    });

    render(<NotificationBell />);

    await act(async () => {});

    mocks.getNotifications.mockClear();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(60000);
    });

    expect(mocks.getNotifications)
      .not.toHaveBeenCalled();
  });

  it("does not poll while the page is hidden", async () => {
    vi.useFakeTimers();

    vi.spyOn(
      document,
      "visibilityState",
      "get",
    ).mockReturnValue("hidden");

    render(<NotificationBell />);

    await act(async () => {});

    mocks.getNotifications.mockClear();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30000);
    });

    expect(mocks.getNotifications)
      .not.toHaveBeenCalled();
  });
});

// ======================================
// ACCOUNT ISOLATION
// ======================================

describe("NotificationBell account isolation", () => {
  it("clears previous account notifications", async () => {
    const { rerender } = await renderBell();

    await openDropdown();

    mocks.getNotifications.mockResolvedValue({
      notifications: [],
      unreadCount: 0,
    });

    mocks.useAuth.mockReturnValue({
      user: {
        ...customer,
        _id: "customer-2",
      },
      authLoading: false,
    });

    rerender(<NotificationBell />);

    await openDropdown();

    expect(await screen.findByText(
      "No notifications yet",
    )).toBeInTheDocument();

    expect(screen.queryByText(notification.title))
      .not.toBeInTheDocument();
  });

  it("aborts pending requests on unmount", () => {
    mocks.getNotifications.mockReturnValue(
      new Promise(() => {}),
    );

    const { unmount } = render(
      <NotificationBell />,
    );

    const signal =
      mocks.getNotifications.mock.calls[0][0] as AbortSignal;

    expect(signal.aborted).toBe(false);

    unmount();

    expect(signal.aborted).toBe(true);
  });
});
