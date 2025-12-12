"use client";

import * as React from "react";
import { useState, useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  useSidebar,
} from "@/components/ui/sidebar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/context/AuthContext";
import { getSessionUser, type SessionUser } from "@/lib/api/auth";
import { getAvatarUrl } from "@/lib/avatar";
import {
  Home,
  FileText,
  Users,
  MessageCircle,
  User,
  ChevronDown,
  MoreVertical,
  LogOut,
  Bell,
  type LucideIcon,
} from "lucide-react";
import NotificationsDialog from "@/components/NotificationsDialog";
import { getUnreadCount } from "@/lib/api/notifications";

const API_BASE = "http://localhost:8082";

// Navigation items
interface NavItem {
  icon: LucideIcon;
  label: string;
  href: string;
}

const NAV_ITEMS: NavItem[] = [
  { icon: Home, label: "Home", href: "/" },
  { icon: Users, label: "Groups", href: "/groups" },
  { icon: MessageCircle, label: "Chats", href: "/chats" },
];

// Mutual friend type
interface MutualFriend {
  id: number;
  firstName: string;
  lastName: string;
  nickname?: string | null;
  avatarPath?: string | null;
}

export default function AppSidebar() {
  const router = useRouter();
  const pathname = usePathname();
  const { state } = useSidebar();
  const { user: currentUser, logout } = useAuth();
  const [sessionUser, setSessionUser] = useState<SessionUser | null>(null);
  const [mutualFriends, setMutualFriends] = useState<MutualFriend[]>([]);
  const [loadingFriends, setLoadingFriends] = useState(false);
  const [showAllFriends, setShowAllFriends] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const isCollapsed = state === "collapsed";

  // Load session user data
  useEffect(() => {
    async function loadUser() {
      try {
        const user = await getSessionUser();
        setSessionUser(user);

        // Load full profile to get name and nickname
        if (user?.id) {
          const profileRes = await fetch(`${API_BASE}/api/users/profile/${user.id}`, {
            credentials: "include",
          });
          if (profileRes.ok) {
            const profileData = await profileRes.json();
            setSessionUser({
              ...user,
              first_name: profileData.profile.firstName,
              last_name: profileData.profile.lastName,
              nickname: profileData.profile.nickname,
              avatar: profileData.profile.avatarPath,
            });
          }
        }
      } catch (err) {
        console.error("Failed to load user:", err);
      }
    }
    loadUser();
  }, []);

  // Load unread notification count
  useEffect(() => {
    async function loadUnreadCount() {
      if (!currentUser) return;
      try {
        const count = await getUnreadCount();
        setUnreadCount(count);
      } catch (err) {
        console.error("Failed to load unread count:", err);
      }
    }
    loadUnreadCount();
    // Poll for new notifications every 30 seconds
    const interval = setInterval(loadUnreadCount, 30000);
    return () => clearInterval(interval);
  }, [currentUser]);

  // Load mutual friends
  useEffect(() => {
    async function loadMutualFriends() {
      if (!currentUser) return;
      setLoadingFriends(true);
      try {
        const res = await fetch(`${API_BASE}/api/users/mutual-friends`, {
          credentials: "include",
        });
        if (res.ok) {
          const friends = await res.json();
          if (Array.isArray(friends)) {
            setMutualFriends(friends.map((f: any) => ({
              id: f.id,
              firstName: f.firstName || f.first_name || '',
              lastName: f.lastName || f.last_name || '',
              nickname: f.nickname || null,
              avatarPath: f.avatarPath || f.avatar_path || null,
            })));
          }
        }
      } catch (err) {
        console.error("Failed to load mutual friends:", err);
      } finally {
        setLoadingFriends(false);
      }
    }
    loadMutualFriends();
  }, [currentUser]);

  const handleNavClick = (href: string) => {
    router.push(href);
  };

  const handleProfileClick = () => {
    router.push("/profile");
  };

  const handleFriendClick = (friendId: number) => {
    router.push(`/profile/${friendId}`);
  };

  const handleLogout = () => {
    logout();
  };

  const handleNotificationsUpdate = async () => {
    try {
      const count = await getUnreadCount();
      setUnreadCount(count);
    } catch (err) {
      console.error("Failed to update unread count:", err);
    }
  };

  const displayedFriends = showAllFriends ? mutualFriends : mutualFriends.slice(0, 3);
  const hasMoreFriends = mutualFriends.length > 3;

  // Get user display info
  const userFirstName = sessionUser?.first_name || currentUser?.firstName || "";
  const userLastName = sessionUser?.last_name || "";
  const userNickname = sessionUser?.nickname || "";
  const userAvatar = sessionUser?.avatar || "";

  return (
    <Sidebar
      collapsible="icon"
      className="border-r-4 border-r-border bg-[var(--foreground)]"
    >
      <SidebarContent className="flex flex-col h-full">
        {/* Top: Logo/Text */}
        <div className="px-4 py-6 border-b-4 border-border">
          {!isCollapsed ? (
            <h1 className="text-2xl font-heading font-bold text-[var(--text)]">Social Network</h1>
          ) : (
            <div className="w-8 h-8 bg-main rounded-base border-2 border-border flex items-center justify-center shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]">
              <span className="text-[var(--background)] font-heading font-bold text-sm">SN</span>
            </div>
          )}
        </div>

        {/* First Section: Navigation Pages */}
        <SidebarGroup className="px-4 py-4">
          {!isCollapsed && (
            <p className="text-xs font-heading text-[var(--text)]/70 uppercase tracking-wider mb-3 px-2">
              Navigation
            </p>
          )}
          <SidebarMenu>
            {NAV_ITEMS.map((item) => {
              // Check if current path matches the nav item
              const isActive = pathname === item.href ||
                (item.href === "/" && (pathname === "/" || pathname.startsWith("/posts/")));
              return (
                <SidebarMenuItem key={item.href}>
                  <SidebarMenuButton
                    onClick={() => handleNavClick(item.href)}
                    isActive={isActive}
                    tooltip={isCollapsed ? item.label : undefined}
                    className={`w-full justify-start gap-3 border-2 border-border rounded-base shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-none transition-all ${
                      isActive
                        ? "bg-main text-[var(--background)]"
                        : "bg-background text-[var(--text)] hover:bg-main hover:text-[var(--background)]"
                    }`}
                  >
                    <item.icon className="w-5 h-5" />
                    {!isCollapsed && (
                      <span className="font-base text-sm">{item.label}</span>
                    )}
                  </SidebarMenuButton>
                </SidebarMenuItem>
              );
            })}
            {/* Notifications Button */}
            <SidebarMenuItem>
              <SidebarMenuButton
                onClick={() => setNotificationsOpen(true)}
                tooltip={isCollapsed ? "Notifications" : undefined}
                className="w-full justify-start gap-3 border-2 border-border rounded-base shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-none transition-all bg-background text-[var(--text)] hover:bg-main hover:text-[var(--background)]"
              >
                <div className="relative">
                  <Bell className="w-5 h-5" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-2 -right-2 min-w-[18px] h-[18px] flex items-center justify-center bg-red-500 text-white text-[10px] font-heading rounded-full border-2 border-[var(--foreground)]">
                      {unreadCount > 99 ? "99+" : unreadCount}
                    </span>
                  )}
                </div>
                {!isCollapsed && (
                  <span className="font-base text-sm">Notifications</span>
                )}
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>

        {/* Second Section: Friends (Mutual Followers) */}
        <SidebarGroup className="px-4 py-4 flex-1 overflow-y-auto">
          {!isCollapsed && (
            <p className="text-xs font-heading text-[var(--text)]/70 uppercase tracking-wider mb-3 px-2">
              Friends
            </p>
          )}
          <SidebarMenu>
            {loadingFriends ? (
              <SidebarMenuItem>
                <div className="w-full flex items-center justify-center py-2">
                  <p className="text-xs text-[var(--text)]/50">Loading...</p>
                </div>
              </SidebarMenuItem>
            ) : displayedFriends.length === 0 ? (
              !isCollapsed && (
                <SidebarMenuItem>
                  <div className="w-full flex items-center justify-center py-2">
                    <p className="text-xs text-[var(--text)]/50">No friends yet</p>
                  </div>
                </SidebarMenuItem>
              )
            ) : (
              <>
                {displayedFriends.map((friend: MutualFriend) => {
                  const friendAvatarUrl = getAvatarUrl(
                    friend.avatarPath,
                    friend.firstName,
                    friend.lastName,
                    API_BASE
                  );
                  return (
                    <SidebarMenuItem key={friend.id}>
                      <SidebarMenuButton
                        onClick={() => handleFriendClick(friend.id)}
                        tooltip={isCollapsed ? `${friend.firstName} ${friend.lastName}` : undefined}
                        className="w-full justify-start gap-3 border-2 border-border bg-background hover:bg-main hover:text-[var(--background)] rounded-base shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-none transition-all py-5"
                      >
                        <div className="w-8 h-8 rounded-base border-2 border-border overflow-hidden flex-shrink-0 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]">
                          <img
                            src={friendAvatarUrl}
                            alt={`${friend.firstName} ${friend.lastName}`}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        {!isCollapsed && (
                          <div className="flex-1 min-w-0">
                            <p className="font-heading text-[var(--text)] text-xs truncate">
                              {friend.firstName} {friend.lastName}
                            </p>
                            <p className="text-[10px] font-base text-[var(--text)]/70 truncate">
                              @{friend.nickname || `user_${friend.id}`}
                            </p>
                          </div>
                        )}
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
                {hasMoreFriends && !isCollapsed && (
                  <SidebarMenuItem>
                    <button
                      onClick={() => setShowAllFriends(!showAllFriends)}
                      className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-base text-[var(--text)]/70 hover:text-[var(--text)] transition-colors border-2 border-border rounded-base hover:bg-background"
                    >
                      <span>{showAllFriends ? 'Show Less' : 'See More'}</span>
                      <ChevronDown
                        className={`w-3 h-3 transition-transform ${
                          showAllFriends ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                  </SidebarMenuItem>
                )}
              </>
            )}
          </SidebarMenu>
        </SidebarGroup>

        {/* Bottom: User Profile Section */}
        <div className="mt-auto border-t-4 border-border p-4">
          <div className="flex items-center gap-3">
            {/* User Avatar */}
            <div className="w-10 h-10 rounded-base border-2 border-border overflow-hidden flex-shrink-0 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]">
              <img
                src={getAvatarUrl(userAvatar, userFirstName, userLastName, API_BASE)}
                alt={`${userFirstName} ${userLastName}`}
                className="w-full h-full object-cover"
              />
            </div>

            {!isCollapsed && (
              <div className="flex-1 min-w-0">
                <p className="font-heading text-sm text-[var(--text)] truncate">
                  {userFirstName} {userLastName}
                </p>
                <p className="text-xs font-base text-[var(--text)]/70 truncate">
                  @{userNickname || "username"}
                </p>
              </div>
            )}

            {/* Dropdown Menu Trigger */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  className={`p-1.5 border-2 border-border rounded-base bg-background hover:bg-main hover:text-[var(--background)] transition-all shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:translate-x-0.5 hover:translate-y-0.5 hover:shadow-none ${
                    isCollapsed ? "ml-auto" : ""
                  }`}
                >
                  <MoreVertical className="w-4 h-4 text-[var(--text)]" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="border-4 border-border bg-[var(--foreground)] shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] min-w-[150px]"
              >
                <DropdownMenuItem
                  onClick={handleProfileClick}
                  className="cursor-pointer border-2 border-transparent hover:border-border hover:bg-main hover:text-[var(--background)] transition-all"
                >
                  <User className="w-4 h-4 mr-2" />
                  <span className="font-base">Profile</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator className="bg-border h-0.5" />
                <DropdownMenuItem
                  onClick={handleLogout}
                  className="cursor-pointer border-2 border-transparent hover:border-red-500 hover:bg-red-500 hover:text-white transition-all"
                >
                  <LogOut className="w-4 h-4 mr-2" />
                  <span className="font-base">Logout</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </SidebarContent>

      {/* Notifications Dialog */}
      <NotificationsDialog
        open={notificationsOpen}
        onOpenChange={setNotificationsOpen}
        onNotificationsUpdate={handleNotificationsUpdate}
      />
    </Sidebar>
  );
}
