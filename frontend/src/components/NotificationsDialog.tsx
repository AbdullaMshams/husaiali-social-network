"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  Bell,
  UserPlus,
  UserCheck,
  Users,
  Calendar,
  MessageCircle,
  Trash2,
  X,
  Mail,
} from "lucide-react";
import {
  getNotifications,
  deleteNotification,
  deleteAllNotifications,
  markAllAsRead,
  type Notification,
} from "@/lib/api/notifications";
import { getAvatarUrl } from "@/lib/avatar";

const API_BASE = "http://localhost:8082";

interface NotificationsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onNotificationsUpdate?: () => void;
}

// Type badge configuration - matches backend notification types
const TYPE_CONFIG: Record<string, { label: string; color: string; bgColor: string; icon: React.ReactNode }> = {
  // Follow notifications
  follow_request: {
    label: "Follow Request",
    color: "text-blue-600",
    bgColor: "bg-blue-100 border-blue-300",
    icon: <UserPlus className="w-3.5 h-3.5" />,
  },
  follow_accepted: {
    label: "Follow Accepted",
    color: "text-green-600",
    bgColor: "bg-green-100 border-green-300",
    icon: <UserCheck className="w-3.5 h-3.5" />,
  },
  // Group notifications (backend uses these names)
  group_invitation: {
    label: "Group Invitation",
    color: "text-purple-600",
    bgColor: "bg-purple-100 border-purple-300",
    icon: <Users className="w-3.5 h-3.5" />,
  },
  join_request: {
    label: "Join Request",
    color: "text-[var(--main)]",
    bgColor: "bg-[var(--main)]/10 border-[var(--main)]",
    icon: <Users className="w-3.5 h-3.5" />,
  },
  join_accepted: {
    label: "Request Accepted",
    color: "text-green-600",
    bgColor: "bg-green-100 border-green-300",
    icon: <Users className="w-3.5 h-3.5" />,
  },
  // Event notifications
  event_created: {
    label: "New Event",
    color: "text-pink-600",
    bgColor: "bg-pink-100 border-pink-300",
    icon: <Calendar className="w-3.5 h-3.5" />,
  },
  new_event: {
    label: "New Event",
    color: "text-pink-600",
    bgColor: "bg-pink-100 border-pink-300",
    icon: <Calendar className="w-3.5 h-3.5" />,
  },
  // Message notifications
  new_message: {
    label: "New Message",
    color: "text-cyan-600",
    bgColor: "bg-cyan-100 border-cyan-300",
    icon: <Mail className="w-3.5 h-3.5" />,
  },
  group_message: {
    label: "Group Message",
    color: "text-indigo-600",
    bgColor: "bg-indigo-100 border-indigo-300",
    icon: <MessageCircle className="w-3.5 h-3.5" />,
  },
  new_group_post: {
    label: "New Group Post",
    color: "text-[var(--main)]",
    bgColor: "bg-[var(--main)]/10 border-[var(--main)]",
    icon: <MessageCircle className="w-3.5 h-3.5" />,
  },
  default: {
    label: "Notification",
    color: "text-gray-600",
    bgColor: "bg-gray-100 border-gray-300",
    icon: <Bell className="w-3.5 h-3.5" />,
  },
};

export default function NotificationsDialog({
  open,
  onOpenChange,
  onNotificationsUpdate,
}: NotificationsDialogProps) {
  const router = useRouter();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load notifications when dialog opens
  useEffect(() => {
    if (open) {
      loadNotifications();
    }
  }, [open]);

  const loadNotifications = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getNotifications();
      setNotifications(data);
      // Mark all as read when opening
      if (data.some((n) => !n.is_read)) {
        await markAllAsRead();
        onNotificationsUpdate?.();
      }
    } catch (err) {
      console.error("Failed to load notifications:", err);
      setError("Failed to load notifications");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await deleteNotification(id);
      setNotifications((prev) => prev.filter((n) => n.id !== id));
      onNotificationsUpdate?.();
    } catch (err) {
      console.error("Failed to delete notification:", err);
    }
  };

  const handleDeleteAll = async () => {
    try {
      await deleteAllNotifications();
      setNotifications([]);
      onNotificationsUpdate?.();
    } catch (err) {
      console.error("Failed to delete all notifications:", err);
    }
  };

  const handleNotificationClick = (notification: Notification) => {
    // Navigate based on notification type
    switch (notification.type) {
      case "follow_request":
      case "follow_accepted":
        if (notification.actor_id) {
          router.push(`/profile/${notification.actor_id}`);
          onOpenChange(false);
        }
        break;
      case "group_invitation":
      case "join_request":
      case "join_accepted":
      case "group_message":
      case "new_group_post":
        if (notification.payload?.group_id) {
          router.push(`/groups?groupId=${notification.payload.group_id}`);
          onOpenChange(false);
        }
        break;
      case "event_created":
      case "new_event":
        if (notification.payload?.group_id) {
          router.push(`/groups?groupId=${notification.payload.group_id}`);
          onOpenChange(false);
        }
        break;
      case "new_message":
        if (notification.actor_id) {
          router.push(`/chats?userId=${notification.actor_id}`);
          onOpenChange(false);
        }
        break;
    }
  };

  const getTypeConfig = (type: string) => {
    return TYPE_CONFIG[type] || TYPE_CONFIG.default;
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  };

  const renderNotificationContent = (notification: Notification) => {
    // Get actor name from various sources in payload or from actor fields
    const actorName = notification.actor_first_name
      ? `${notification.actor_first_name} ${notification.actor_last_name || ""}`.trim()
      : notification.payload?.requester_name
        || notification.payload?.inviter_name
        || notification.payload?.sender_name
        || "Someone";

    // Get group name from payload
    const groupName = notification.payload?.group_name
      || notification.payload?.groupName
      || "a group";

    // Get event title from payload
    const eventTitle = notification.payload?.event_title
      || notification.payload?.title
      || "an event";

    switch (notification.type) {
      case "follow_request":
        return (
          <>
            <span className="font-heading text-[var(--text)]">{actorName}</span>
            <span className="text-[var(--text-secondary)]"> wants to follow you</span>
          </>
        );
      case "follow_accepted":
        return (
          <>
            <span className="font-heading text-[var(--text)]">{actorName}</span>
            <span className="text-[var(--text-secondary)]"> accepted your follow request</span>
          </>
        );
      case "group_invitation":
        return (
          <>
            <span className="font-heading text-[var(--text)]">{actorName}</span>
            <span className="text-[var(--text-secondary)]"> invited you to join </span>
            <span className="font-heading text-[var(--main)]">{groupName}</span>
          </>
        );
      case "join_request":
        return (
          <>
            <span className="font-heading text-[var(--text)]">{actorName}</span>
            <span className="text-[var(--text-secondary)]"> wants to join </span>
            <span className="font-heading text-[var(--main)]">{groupName}</span>
          </>
        );
      case "join_accepted":
        return (
          <>
            <span className="text-[var(--text-secondary)]">Your request to join </span>
            <span className="font-heading text-[var(--main)]">{groupName}</span>
            <span className="text-[var(--text-secondary)]"> was accepted</span>
          </>
        );
      case "event_created":
      case "new_event":
        return (
          <>
            <span className="text-[var(--text-secondary)]">New event </span>
            <span className="font-heading text-[var(--text)]">"{eventTitle}"</span>
            <span className="text-[var(--text-secondary)]"> in </span>
            <span className="font-heading text-[var(--main)]">{groupName}</span>
          </>
        );
      case "new_message":
        return (
          <>
            <span className="font-heading text-[var(--text)]">{actorName}</span>
            <span className="text-[var(--text-secondary)]"> sent you a private message</span>
          </>
        );
      case "group_message":
        return (
          <>
            <span className="font-heading text-[var(--text)]">{actorName}</span>
            <span className="text-[var(--text-secondary)]"> sent a message in </span>
            <span className="font-heading text-[var(--main)]">{groupName}</span>
          </>
        );
      case "new_group_post":
        return (
          <>
            <span className="font-heading text-[var(--text)]">{actorName}</span>
            <span className="text-[var(--text-secondary)]"> posted in </span>
            <span className="font-heading text-[var(--main)]">{groupName}</span>
          </>
        );
      default:
        return (
          <span className="text-[var(--text-secondary)]">
            {notification.payload?.message || "You have a new notification"}
          </span>
        );
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[80vh] overflow-hidden border-4 border-[var(--border)] bg-[var(--foreground)] shadow-[8px_8px_0px_0px_rgba(0,0,0,1)]">
        <DialogHeader className="border-b-2 border-[var(--border)] pb-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-[var(--main)] rounded-base border-2 border-[var(--border)] shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]">
                <Bell className="w-5 h-5 text-[var(--main-foreground)]" />
              </div>
              <div>
                <DialogTitle className="text-xl font-heading text-[var(--text)]">
                  Notifications
                </DialogTitle>
                <DialogDescription className="text-[var(--text-secondary)] font-base text-sm">
                  {notifications.length} notification{notifications.length !== 1 ? "s" : ""}
                </DialogDescription>
              </div>
            </div>
            {notifications.length > 0 && (
              <Button
                variant="neutral"
                size="sm"
                onClick={handleDeleteAll}
                className="text-[var(--main)] hover:bg-[var(--main)] hover:text-white"
              >
                <Trash2 className="w-4 h-4 mr-1" />
                Clear All
              </Button>
            )}
          </div>
        </DialogHeader>

        <div className="overflow-y-auto max-h-[60vh] py-2 space-y-3">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <div className="animate-spin rounded-full h-8 w-8 border-b-4 border-[var(--main)]"></div>
            </div>
          ) : error ? (
            <div className="text-center py-12">
              <p className="text-red-500 font-base">{error}</p>
              <Button variant="neutral" size="sm" onClick={loadNotifications} className="mt-4">
                Try Again
              </Button>
            </div>
          ) : notifications.length === 0 ? (
            <div className="text-center py-12">
              <div className="w-16 h-16 mx-auto mb-4 rounded-base border-2 border-[var(--border)] bg-[var(--secondary-background)] flex items-center justify-center">
                <Bell className="w-8 h-8 text-[var(--text-secondary)]" />
              </div>
              <p className="text-[var(--text-secondary)] font-base">No notifications yet</p>
              <p className="text-sm text-[var(--text-secondary)]/70 font-base mt-1">
                You'll see follow requests, messages, and event updates here
              </p>
            </div>
          ) : (
            notifications.map((notification) => {
              const config = getTypeConfig(notification.type);
              return (
                <div
                  key={notification.id}
                  onClick={() => handleNotificationClick(notification)}
                  className={`relative p-4 rounded-base border-2 border-[var(--border)] cursor-pointer ${
                    notification.is_read
                      ? "bg-[var(--background)] shadow-[2px_2px_0px_0px_rgba(0,0,0,0.1)]"
                      : "bg-[var(--secondary-background)] shadow-[3px_3px_0px_0px_rgba(0,0,0,0.2)]"
                  }`}
                >
                  {/* Type Badge */}
                  <div className="flex items-center justify-between mb-2">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-base text-xs font-heading border ${config.bgColor} ${config.color}`}
                    >
                      {config.icon}
                      {config.label}
                    </span>
                    <span className="text-xs text-[var(--text-secondary)] font-base">
                      {formatTime(notification.created_at)}
                    </span>
                  </div>

                  <div className="flex items-start gap-3">
                    {/* Actor Avatar */}
                    <div className="flex-shrink-0">
                      {notification.actor_id ? (
                        <div className="w-10 h-10 rounded-base border-2 border-[var(--border)] overflow-hidden shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]">
                          <img
                            src={getAvatarUrl(
                              notification.actor_avatar,
                              notification.actor_first_name || "",
                              notification.actor_last_name || "",
                              API_BASE
                            )}
                            alt=""
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ) : (
                        <div className={`w-10 h-10 rounded-base border-2 border-[var(--border)] flex items-center justify-center shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] ${config.bgColor}`}>
                          {config.icon}
                        </div>
                      )}
                    </div>

                    {/* Content */}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-base leading-snug">
                        {renderNotificationContent(notification)}
                      </p>
                    </div>

                    {/* Delete Button */}
                    <button
                      onClick={(e) => handleDelete(notification.id, e)}
                      className="flex-shrink-0 p-1.5 rounded-base border-2 border-transparent hover:border-red-500 hover:bg-red-50 text-[var(--text-secondary)] hover:text-red-500 transition-all"
                      title="Delete notification"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
