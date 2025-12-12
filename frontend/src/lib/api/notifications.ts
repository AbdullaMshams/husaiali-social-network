const API_BASE = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:8082";

export interface Notification {
  id: number;
  user_id: number;
  actor_id?: number;
  type: string;
  payload?: {
    // Group related
    group_id?: number;
    group_name?: string;
    groupName?: string;
    // Event related
    event_id?: number;
    event_title?: string;
    title?: string;
    // Actor info from payload (for join_request, group_invitation)
    requester_name?: string;
    requester_avatar?: string;
    inviter_id?: number;
    inviter_name?: string;
    inviter_avatar?: string;
    sender_name?: string;
    // General
    message?: string;
    [key: string]: unknown;
  };
  is_read: boolean;
  created_at: string;
  actor_first_name?: string;
  actor_last_name?: string;
  actor_nickname?: string;
  actor_avatar?: string;
}

// Get all notifications for the current user
export async function getNotifications(): Promise<Notification[]> {
  const res = await fetch(`${API_BASE}/api/notifications`, {
    method: "GET",
    credentials: "include",
  });

  if (!res.ok) {
    throw new Error("Failed to fetch notifications");
  }

  return res.json();
}

// Get unread notification count
export async function getUnreadCount(): Promise<number> {
  const res = await fetch(`${API_BASE}/api/notifications/unread-count`, {
    method: "GET",
    credentials: "include",
  });

  if (!res.ok) {
    throw new Error("Failed to fetch unread count");
  }

  const data = await res.json();
  return data.count;
}

// Mark a single notification as read
export async function markAsRead(notificationId: number): Promise<void> {
  const res = await fetch(`${API_BASE}/api/notifications/${notificationId}/read`, {
    method: "PUT",
    credentials: "include",
  });

  if (!res.ok) {
    throw new Error("Failed to mark notification as read");
  }
}

// Mark all notifications as read
export async function markAllAsRead(): Promise<void> {
  const res = await fetch(`${API_BASE}/api/notifications/mark-all-read`, {
    method: "PUT",
    credentials: "include",
  });

  if (!res.ok) {
    throw new Error("Failed to mark all notifications as read");
  }
}

// Delete a single notification
export async function deleteNotification(notificationId: number): Promise<void> {
  const res = await fetch(`${API_BASE}/api/notifications/${notificationId}`, {
    method: "DELETE",
    credentials: "include",
  });

  if (!res.ok) {
    throw new Error("Failed to delete notification");
  }
}

// Delete all notifications
export async function deleteAllNotifications(): Promise<void> {
  const res = await fetch(`${API_BASE}/api/notifications`, {
    method: "DELETE",
    credentials: "include",
  });

  if (!res.ok) {
    throw new Error("Failed to delete all notifications");
  }
}

// Helper function to get notification display text
export function getNotificationText(notification: Notification): string {
  const actorName = notification.actor_first_name
    ? `${notification.actor_first_name} ${notification.actor_last_name || ""}`.trim()
    : notification.payload?.requester_name
      || notification.payload?.inviter_name
      || "Someone";

  const groupName = notification.payload?.group_name || notification.payload?.groupName || "a group";

  switch (notification.type) {
    case "follow_request":
      return `${actorName} sent you a follow request`;
    case "follow_accepted":
      return `${actorName} accepted your follow request`;
    case "group_invitation":
      return `${actorName} invited you to join ${groupName}`;
    case "join_request":
      return `${actorName} requested to join ${groupName}`;
    case "join_accepted":
      return `Your request to join ${groupName} was accepted`;
    case "event_created":
    case "new_event":
      return `New event "${notification.payload?.event_title || notification.payload?.title || "Event"}" in ${groupName}`;
    case "new_message":
      return `${actorName} sent you a message`;
    case "group_message":
      return `New message in ${groupName}`;
    case "new_group_post":
      return `${actorName} posted in ${groupName}`;
    default:
      return notification.payload?.message || "You have a new notification";
  }
}

// Helper function to get notification icon type
export function getNotificationIcon(type: string): "follow" | "group" | "event" | "message" | "default" {
  switch (type) {
    case "follow_request":
    case "follow_accepted":
      return "follow";
    case "group_invitation":
    case "join_request":
    case "join_accepted":
    case "new_group_post":
      return "group";
    case "event_created":
    case "new_event":
      return "event";
    case "new_message":
    case "group_message":
      return "message";
    default:
      return "default";
  }
}
