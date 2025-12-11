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
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { useAuth } from "@/context/AuthContext";
import { getSessionUser, type SessionUser } from "@/lib/api/auth";
import {
  Home,
  FileText,
  Users,
  MessageCircle,
  User,
  ChevronDown,
  type LucideIcon,
} from "lucide-react";

const API_BASE = "http://localhost:8082";

// Navigation items
interface NavItem {
  icon: LucideIcon;
  label: string;
  href: string;
}

const NAV_ITEMS: NavItem[] = [
  { icon: Home, label: "Home", href: "/" },
  { icon: FileText, label: "Posts", href: "/posts" },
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
  const { user: currentUser } = useAuth();
  const [sessionUser, setSessionUser] = useState<SessionUser | null>(null);
  const [mutualFriends, setMutualFriends] = useState<MutualFriend[]>([]);
  const [loadingFriends, setLoadingFriends] = useState(false);
  const [showAllFriends, setShowAllFriends] = useState(false);

  const isCollapsed = state === "collapsed";

  // Load session user data
  useEffect(() => {
    async function loadUser() {
      try {
        const user = await getSessionUser();
        setSessionUser(user);
      } catch (err) {
        console.error("Failed to load user:", err);
      }
    }
    loadUser();
  }, []);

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
          setMutualFriends(friends);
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

  const displayedFriends = showAllFriends ? mutualFriends : mutualFriends.slice(0, 4);
  const hasMoreFriends = mutualFriends.length > 4;

  // Get user display info
  const userFirstName = sessionUser?.first_name || currentUser?.firstName || "";
  const userLastName = sessionUser?.last_name || "";
  const userNickname = sessionUser?.nickname || "";
  const userAvatar = sessionUser?.avatar || "";
  const avatarUrl = userAvatar ? `${API_BASE}${userAvatar}` : null;

  return (
    <Sidebar
      collapsible="icon"
      className="border-r-4 border-r-border bg-[var(--foreground)]"
    >
      <SidebarContent className="flex flex-col items-center py-4">
        {/* Section 1: User Profile */}
        <SidebarGroup className="w-full px-2">
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                onClick={handleProfileClick}
                tooltip={isCollapsed ? "Profile" : undefined}
                className="w-full flex-col gap-2 h-auto py-3 border-2 border-border bg-background hover:bg-main hover:text-[var(--background)] rounded-base shadow-shadow hover:translate-x-boxShadowX hover:translate-y-boxShadowY hover:shadow-none transition-all"
              >
                <Avatar className="w-12 h-12 border-2 border-border bg-[var(--foreground)]">
                  {avatarUrl ? (
                    <AvatarImage src={avatarUrl} alt={`${userFirstName} ${userLastName}`} />
                  ) : (
                    <AvatarFallback className="bg-main text-[var(--background)] font-heading text-sm">
                      {userFirstName[0]}{userLastName[0]}
                    </AvatarFallback>
                  )}
                </Avatar>
                {!isCollapsed && (
                  <>
                    <div className="text-center">
                      <p className="font-heading text-[var(--text)] text-sm">
                        {userFirstName} {userLastName}
                      </p>
                      <p className="text-xs text-[var(--text)]/70 font-base">
                        @{userNickname || "username"}
                      </p>
                    </div>
                  </>
                )}
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>

        {/* Section 2: Navigation Pages */}
        <SidebarGroup className="w-full px-2 flex-1">
          <SidebarMenu>
            {NAV_ITEMS.map((item) => {
              const isActive = pathname === item.href;
              return (
                <SidebarMenuItem key={item.href}>
                  <SidebarMenuButton
                    onClick={() => handleNavClick(item.href)}
                    isActive={isActive}
                    tooltip={isCollapsed ? item.label : undefined}
                    className="w-full justify-start border-2 border-border bg-background text-[var(--text)] hover:bg-main hover:text-[var(--background)] rounded-base shadow-shadow hover:translate-x-boxShadowX hover:translate-y-boxShadowY hover:shadow-none transition-all data-[active=true]:bg-main data-[active=true]:text-[var(--background)]"
                  >
                    <item.icon className="size-5" />
                    {!isCollapsed && (
                      <span className="font-base text-[var(--text)]">{item.label}</span>
                    )}
                  </SidebarMenuButton>
                </SidebarMenuItem>
              );
            })}
          </SidebarMenu>
        </SidebarGroup>

        {/* Section 3: Mutual Friends */}
        <SidebarGroup className="w-full px-2">
          {!isCollapsed && (
            <div className="mb-2 px-2">
              <p className="text-xs font-heading text-[var(--text)]/70 uppercase tracking-wider">
                Friends
              </p>
            </div>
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
                  const friendAvatarUrl = friend.avatarPath
                    ? `${API_BASE}${friend.avatarPath}`
                    : null;
                  return (
                    <SidebarMenuItem key={friend.id}>
                      <SidebarMenuButton
                        onClick={() => handleFriendClick(friend.id)}
                        tooltip={isCollapsed ? `${friend.firstName} ${friend.lastName}` : undefined}
                        className="w-full justify-start gap-2 border-2 border-border bg-background hover:bg-main hover:text-[var(--background)] rounded-base shadow-shadow hover:translate-x-boxShadowX hover:translate-y-boxShadowY hover:shadow-none transition-all"
                      >
                        <div className="w-8 h-8 rounded-full border-2 border-border bg-[var(--foreground)] overflow-hidden flex items-center justify-center flex-shrink-0">
                          {friendAvatarUrl ? (
                            <img
                              src={friendAvatarUrl}
                              alt={`${friend.firstName} ${friend.lastName}`}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="text-xs font-heading text-[var(--text)]">
                              {friend.firstName[0]}{friend.lastName[0]}
                            </span>
                          )}
                        </div>
                        {!isCollapsed && (
                          <span className="font-base text-[var(--text)] text-sm truncate">
                            {friend.firstName} {friend.lastName}
                          </span>
                        )}
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
                {hasMoreFriends && !isCollapsed && (
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      onClick={() => setShowAllFriends(!showAllFriends)}
                      className="w-full justify-center border-2 border-border bg-[var(--foreground)] hover:bg-background rounded-base shadow-shadow hover:translate-x-boxShadowX hover:translate-y-boxShadowY hover:shadow-none transition-all"
                    >
                      <ChevronDown
                        className={`size-4 text-[var(--text)] transition-transform ${
                          showAllFriends ? "rotate-180" : ""
                        }`}
                      />
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )}
              </>
            )}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
