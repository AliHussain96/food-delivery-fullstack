const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:5000"
).replace(/\/$/, "");

export type NotificationType =
  | "order_placed"
  | "order_confirmed"
  | "order_preparing"
  | "order_ready"
  | "delivery_assigned"
  | "out_for_delivery"
  | "order_delivered"
  | "order_cancelled";

export interface Notification {
  _id: string;
  userId: string;
  orderId?: string;

  type: NotificationType;

  title: string;
  message: string;

  isRead: boolean;
  readAt?: string;

  createdAt: string;
  updatedAt: string;
}

interface ApiResponse<T> {
  success: boolean;
  message?: string;
  count?: number;
  unreadCount?: number;
  data?: T;
}

export interface NotificationList {
  notifications: Notification[];
  unreadCount: number;
}

async function notificationRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<ApiResponse<T>> {
  const response = await fetch(
    `${API_URL}${path}`,
    {
      ...options,
      credentials: "include",
      cache: "no-store",
    },
  );

  const result: ApiResponse<T> =
    await response.json();

  if (!response.ok || !result.success) {
    throw new Error(
      result.message ||
        "Notification request failed",
    );
  }

  return result;
}

// Fetch all recent notifications
export async function getNotifications(
  signal?: AbortSignal,
): Promise<NotificationList> {
  const result =
    await notificationRequest<Notification[]>(
      "/api/notifications",
      { signal },
    );

  return {
    notifications: result.data ?? [],
    unreadCount: result.unreadCount ?? 0,
  };
}

// Fetch unread notification count
export async function getUnreadCount(
  signal?: AbortSignal,
): Promise<number> {
  const result =
    await notificationRequest<{
      unreadCount: number;
    }>(
      "/api/notifications/unread-count",
      { signal },
    );

  return result.data?.unreadCount ?? 0;
}

// Mark individual notification as read
export async function markNotificationAsRead(
  notificationId: string,
): Promise<Notification> {
  const result =
    await notificationRequest<Notification>(
      `/api/notifications/${encodeURIComponent(notificationId)}/read`,
      {
        method: "PATCH",
      },
    );

  if (!result.data) {
    throw new Error("Invalid notification response");
  }

  return result.data;
}

// Mark all notifications as read
export async function markAllNotificationsAsRead(): Promise<number> {
  const result =
    await notificationRequest<{
      modifiedCount: number;
    }>(
      "/api/notifications/read-all",
      {
        method: "PATCH",
      },
    );

  return result.data?.modifiedCount ?? 0;
}
