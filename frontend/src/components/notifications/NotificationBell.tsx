"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import { useRouter } from "next/navigation";

import {
  Bell,
  CheckCheck,
  ShoppingBag,
  ClipboardCheck,
  CookingPot,
  PackageCheck,
  Bike,
  CheckCircle2,
  XCircle,
  RefreshCw,
  X,
} from "lucide-react";

import { useAuth } from "@/context/AuthContext";
import { useSocket } from "@/context/SocketContext";

import {
  getNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  type Notification,
  type NotificationType,
} from "@/services/notificationService";

// Notification icons
const notificationIcons: Record<
  NotificationType,
  typeof Bell
> = {
  order_placed: ShoppingBag,
  order_confirmed: ClipboardCheck,
  order_preparing: CookingPot,
  order_ready: PackageCheck,
  delivery_assigned: Bike,
  out_for_delivery: Bike,
  order_delivered: CheckCircle2,
  order_cancelled: XCircle,
};

// Notification icon colors
const notificationColors: Record<
  NotificationType,
  string
> = {
  order_placed: "bg-orange-100 text-orange-600",
  order_confirmed: "bg-blue-100 text-blue-600",
  order_preparing: "bg-yellow-100 text-yellow-600",
  order_ready: "bg-purple-100 text-purple-600",
  delivery_assigned: "bg-indigo-100 text-indigo-600",
  out_for_delivery: "bg-cyan-100 text-cyan-600",
  order_delivered: "bg-green-100 text-green-600",
  order_cancelled: "bg-red-100 text-red-600",
};

// Format notification time
function formatNotificationTime(date: string) {
  const timestamp = new Date(date).getTime();

  if (Number.isNaN(timestamp)) {
    return "";
  }

  const difference = Math.max(
    0,
    Date.now() - timestamp
  );

  const minutes = Math.floor(
    difference / 60000
  );

  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (minutes < 1) return "Just now";

  if (minutes < 60) {
    return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  }

  if (hours < 24) {
    return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  }

  if (days < 7) {
    return `${days} day${days === 1 ? "" : "s"} ago`;
  }

  return new Date(date).toLocaleDateString(
    "en-IN",
    {
      day: "numeric",
      month: "short",
      year: "numeric",
    }
  );
}

export default function NotificationBell() {
  const { user, authLoading } = useAuth();
  if (authLoading || !user) return null;
  return <NotificationBellContent key={JSON.stringify([user?._id, user?.role, authLoading])} />;
}

function NotificationBellContent() {
  const router = useRouter();

  // Authentication context
  const { user, authLoading } = useAuth();

  const userId = user?._id;

  // Socket.IO context
  const { socket, isConnected } = useSocket();

  // Notification states
  const [notifications, setNotifications] =
    useState<Notification[]>([]);

  const [unreadCount, setUnreadCount] =
    useState(0);

  const [open, setOpen] = useState(false);

  const [loading, setLoading] = useState(true);

  const [markingAll, setMarkingAll] =
    useState(false);

  const [updatingId, setUpdatingId] =
    useState<string | null>(null);

  const [error, setError] = useState("");

  // Dropdown reference
  const dropdownRef =
    useRef<HTMLDivElement | null>(null);

  // Current API request
  const requestRef =
    useRef<AbortController | null>(null);

  // Track the current account
  const activeUserRef =
    useRef<string | undefined>(undefined);

  // Fetch notifications
  const loadNotifications = useCallback(
    async () => {
      if (
        !userId ||
        activeUserRef.current !== userId
      ) {
        return;
      }

      // Cancel previous request
      requestRef.current?.abort();

      const controller =
        new AbortController();

      requestRef.current = controller;

      try {
        setLoading(true);
        setError("");

        const result =
          await getNotifications(
            controller.signal
          );

        // Ignore cancelled or outdated requests
        if (
          controller.signal.aborted ||
          requestRef.current !== controller ||
          activeUserRef.current !== userId
        ) {
          return;
        }

        setNotifications(
          result.notifications
        );

        setUnreadCount(
          result.unreadCount
        );
      } catch (err) {
        // Ignore intentional request cancellation
        if (
          controller.signal.aborted ||
          activeUserRef.current !== userId
        ) {
          return;
        }

        if (
          err instanceof Error &&
          err.name === "AbortError"
        ) {
          return;
        }

        setError(
          err instanceof Error
            ? err.message
            : "Failed to load notifications"
        );
      } finally {
        if (
          !controller.signal.aborted &&
          requestRef.current === controller
        ) {
          setLoading(false);

          requestRef.current = null;
        }
      }
    },
    [userId]
  );

  useEffect(() => {
    if (authLoading || !userId) return;
    activeUserRef.current = userId;
    const controller = new AbortController();
    requestRef.current = controller;
    const current = () => !controller.signal.aborted && requestRef.current === controller;
    getNotifications(controller.signal).then(data => {
      if (!current()) return;
      setNotifications(data.notifications); setUnreadCount(data.unreadCount);
    }).catch(err => {
      if (current()) setError(err instanceof Error ? err.message : "Unable to load data");
    }).finally(() => {
      if (current()) { setLoading(false); requestRef.current = null; }
    });
    return () => {
      activeUserRef.current = undefined;
      requestRef.current?.abort();
      requestRef.current = null;
    };
  }, [authLoading, userId]);

  // Socket.IO notification listeners
  useEffect(() => {
    if (
      !socket ||
      !userId ||
      authLoading
    ) {
      return;
    }

    const refreshNotifications = () => {
      void loadNotifications();
    };

    // New notification received
    socket.on(
      "notification:new",
      refreshNotifications
    );

    // Notification read from another tab
    socket.on(
      "notification:read",
      refreshNotifications
    );

    // All notifications marked as read
    socket.on(
      "notification:read_all",
      refreshNotifications
    );

    // Refresh after reconnection
    socket.on(
      "connect",
      refreshNotifications
    );

    if (socket.connected) {
      refreshNotifications();
    }

    return () => {
      socket.off(
        "notification:new",
        refreshNotifications
      );

      socket.off(
        "notification:read",
        refreshNotifications
      );

      socket.off(
        "notification:read_all",
        refreshNotifications
      );

      socket.off(
        "connect",
        refreshNotifications
      );
    };
  }, [
    socket,
    userId,
    authLoading,
    loadNotifications,
  ]);

  // Fallback polling
  useEffect(() => {
    if (
      authLoading ||
      !userId ||
      isConnected
    ) {
      return;
    }

    const interval = window.setInterval(
      () => {
        if (
          document.visibilityState === "visible" &&
          !requestRef.current
        ) {
          void loadNotifications();
        }
      },
      30000
    );

    return () => {
      window.clearInterval(interval);
    };
  }, [
    authLoading,
    userId,
    isConnected,
    loadNotifications,
  ]);

  // Close dropdown when clicking outside
  useEffect(() => {
    if (!open) return;

    function handleOutsideClick(
      event: MouseEvent
    ) {
      if (
        dropdownRef.current &&
        event.target instanceof Node &&
        !dropdownRef.current.contains(
          event.target
        )
      ) {
        setOpen(false);
      }
    }

    function handleEscape(
      event: KeyboardEvent
    ) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener(
      "mousedown",
      handleOutsideClick
    );

    document.addEventListener(
      "keydown",
      handleEscape
    );

    return () => {
      document.removeEventListener(
        "mousedown",
        handleOutsideClick
      );

      document.removeEventListener(
        "keydown",
        handleEscape
      );
    };
  }, [open]);

  // Open or close notification dropdown
  function handleToggle() {
    if (!open) {
      void loadNotifications();
    }

    setOpen(!open);
  }

  // Mark individual notification as read
  async function handleNotificationClick(
    notification: Notification
  ) {
    if (
      !userId ||
      updatingId ||
      markingAll
    ) {
      return;
    }

    const currentUserId = userId;

    try {
      setUpdatingId(notification._id);
      setError("");

      if (!notification.isRead) {
        await markNotificationAsRead(
          notification._id
        );

        if (
          activeUserRef.current !== currentUserId
        ) {
          return;
        }

        await loadNotifications();
      }

      if (
        activeUserRef.current !== currentUserId
      ) {
        return;
      }

      setOpen(false);

      // Navigate to role-specific order page
      if (notification.orderId) {
        if (user?.role === "customer") {
          router.push(
            `/orders/${encodeURIComponent(notification.orderId)}`
          );
        } else if (
          user?.role === "restaurant_owner"
        ) {
          router.push("/owner/orders");
        } else if (
          user?.role === "delivery_partner"
        ) {
          router.push("/delivery/dashboard");
        }
      }
    } catch (err) {
      if (
        activeUserRef.current !== currentUserId
      ) {
        return;
      }

      setError(
        err instanceof Error
          ? err.message
          : "Failed to update notification"
      );
    } finally {
      if (
        activeUserRef.current === currentUserId
      ) {
        setUpdatingId(null);
      }
    }
  }

  // Mark all notifications as read
  async function handleMarkAllAsRead() {
    if (
      !userId ||
      unreadCount === 0 ||
      markingAll ||
      updatingId
    ) {
      return;
    }

    const currentUserId = userId;

    try {
      setMarkingAll(true);
      setError("");

      await markAllNotificationsAsRead();

      if (
        activeUserRef.current !== currentUserId
      ) {
        return;
      }

      await loadNotifications();
    } catch (err) {
      if (
        activeUserRef.current !== currentUserId
      ) {
        return;
      }

      setError(
        err instanceof Error
          ? err.message
          : "Failed to mark notifications as read"
      );
    } finally {
      if (
        activeUserRef.current === currentUserId
      ) {
        setMarkingAll(false);
      }
    }
  }

  // Hide bell for unauthenticated users
  if (authLoading || !user) {
    return null;
  }

  return (
    <div
      ref={dropdownRef}
      className="relative shrink-0"
    >
      {/* Notification bell */}
      <button
        type="button"
        onClick={handleToggle}
        aria-label={`Notifications, ${unreadCount} unread`}
        aria-expanded={open}
        aria-controls="notification-dropdown"
        className={`relative flex h-10 w-10 items-center justify-center rounded-xl border transition-all duration-200 ${
          open
            ? "border-orange-200 bg-orange-100 text-orange-600"
            : "border-orange-100 bg-orange-50 text-gray-700 hover:bg-orange-100 hover:text-orange-600"
        }`}
      >
        <Bell className="h-5 w-5" />

        {/* Unread notification count */}
        {unreadCount > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-white bg-orange-600 px-1 text-[10px] font-bold text-white">
            {unreadCount > 99
              ? "99+"
              : unreadCount}
          </span>
        )}
      </button>

      {/* Notification dropdown */}
      {open && (
        <section
          id="notification-dropdown"
          aria-label="Notifications"
          className="fixed inset-x-3 top-16 z-[100] overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-3 sm:w-[380px]"
        >
          {/* Dropdown header */}
          <div className="border-b border-gray-100 p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-gray-900">
                  Notifications
                </h2>

                <p className="mt-1 text-xs text-gray-500">
                  {unreadCount} unread notifications
                </p>
              </div>

              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close notifications"
                className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
              >
                <X size={18} />
              </button>
            </div>

            {/* Notification actions */}
            <div className="mt-4 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() =>
                  void handleMarkAllAsRead()
                }
                disabled={
                  unreadCount === 0 ||
                  markingAll ||
                  !!updatingId
                }
                className="flex items-center gap-1.5 text-xs font-semibold text-orange-600 hover:text-orange-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <CheckCheck size={16} />

                {markingAll
                  ? "Updating..."
                  : "Mark all as read"}
              </button>

              <button
                type="button"
                onClick={() =>
                  void loadNotifications()
                }
                disabled={loading}
                aria-label="Refresh notifications"
                className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 disabled:opacity-50"
              >
                <RefreshCw
                  size={15}
                  className={
                    loading ? "animate-spin" : ""
                  }
                />
              </button>
            </div>
          </div>

          {/* Error message */}
          {error && (
            <div
              role="alert"
              className="m-3 rounded-lg bg-red-50 p-3 text-xs text-red-600"
            >
              {error}
            </div>
          )}

          {/* Notification list */}
          <div className="max-h-[420px] overflow-y-auto overscroll-contain">

            {/* Initial loading */}
            {loading &&
            notifications.length === 0 ? (
              <div className="p-10 text-center">
                <div className="mx-auto mb-3 h-7 w-7 animate-spin rounded-full border-4 border-orange-200 border-t-orange-500" />

                <p className="text-sm text-gray-500">
                  Loading notifications...
                </p>
              </div>
            ) : notifications.length === 0 ? (
              !error && (
                <div className="p-10 text-center">
                  <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-orange-50">
                    <Bell className="h-7 w-7 text-orange-400" />
                  </div>

                  <h3 className="font-semibold text-gray-900">
                    No notifications yet
                  </h3>

                  <p className="mt-2 text-sm text-gray-500">
                    Your order updates will appear here.
                  </p>
                </div>
              )
            ) : (
              notifications.map(
                (notification) => {
                  const Icon =
                    notificationIcons[
                      notification.type
                    ] || Bell;

                  const iconColor =
                    notificationColors[
                      notification.type
                    ] ||
                    "bg-gray-100 text-gray-600";

                  return (
                    <button
                      key={notification._id}
                      type="button"
                      onClick={() =>
                        void handleNotificationClick(
                          notification
                        )
                      }
                      disabled={
                        !!updatingId ||
                        markingAll
                      }
                      className={`flex w-full items-start gap-3 border-b border-gray-100 p-4 text-left transition-colors last:border-b-0 disabled:cursor-wait ${
                        notification.isRead
                          ? "bg-white hover:bg-gray-50"
                          : "bg-orange-50/70 hover:bg-orange-100/70"
                      }`}
                    >
                      {/* Notification icon */}
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${iconColor}`}
                      >
                        <Icon size={19} />
                      </span>

                      {/* Notification content */}
                      <div className="min-w-0 flex-1">
                        <h3
                          className={`text-sm text-gray-900 ${
                            notification.isRead
                              ? "font-medium"
                              : "font-bold"
                          }`}
                        >
                          {notification.title}
                        </h3>

                        <p className="mt-1 break-words text-xs leading-relaxed text-gray-600">
                          {notification.message}
                        </p>

                        <p className="mt-2 text-[11px] text-gray-500">
                          {formatNotificationTime(
                            notification.createdAt
                          )}
                        </p>
                      </div>

                      {/* Unread indicator */}
                      {!notification.isRead && (
                        <span
                          aria-label="Unread"
                          className="mt-2 h-2 w-2 shrink-0 rounded-full bg-orange-500"
                        />
                      )}
                    </button>
                  );
                }
              )
            )}
          </div>

          {/* Connection status */}
          <div className="flex items-center justify-center gap-2 border-t border-gray-100 bg-gray-50 p-3">
            <span
              className={`h-2 w-2 rounded-full ${
                isConnected
                  ? "animate-pulse bg-green-500"
                  : "bg-gray-400"
              }`}
            />

            <span className="text-xs font-medium text-gray-500">
              {isConnected
                ? "Real-time notifications active"
                : "Automatic refresh enabled"}
            </span>
          </div>
        </section>
      )}
    </div>
  );
}
