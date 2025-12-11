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
      className="border-r-4 border-r-[var(--border)] bg-[var(--secondary-background)]"
    >
      <SidebarContent className="flex flex-col h-full">
        {/* Top: Logo/Text */}
        <div className="px-4 py-6 border-b-2 border-[var(--border)]">
          {!isCollapsed ? (
            <h1 className="text-2xl font-heading font-bold text-[var(--text)]">Social Network</h1>
          ) : (
            <div className="w-8 h-8 bg-[var(--main)] rounded-base border-2 border-[var(--border)] flex items-center justify-center">
              <span className="text-[var(--background)] font-heading font-bold text-sm">SC</span>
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
                    className={`w-full justify-start gap-3 border-2 border-[var(--border)] rounded-base shadow-[2px_2px_0px_0px_rgba(0,0,0,0.2)] hover:translate-x-0.5 hover:translate-y-0.5 hover:shadow-none transition-all ${
                      isActive
                        ? "bg-[var(--main)] text-[var(--background)]"
                        : "bg-[var(--background)] text-[var(--text)] hover:bg-[var(--secondary-background)]"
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
                        className="w-full justify-start gap-3 border-2 border-[var(--border)] bg-[var(--background)] hover:bg-[var(--secondary-background)] rounded-base shadow-[2px_2px_0px_0px_rgba(0,0,0,0.2)] hover:translate-x-0.5 hover:translate-y-0.5 hover:shadow-none transition-all py-5"
                      >
                        <div className="w-8 h-8 rounded-full border-2 border-[var(--border)] overflow-hidden flex-shrink-0">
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
                      className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-base text-[var(--text)]/70 hover:text-[var(--text)] transition-colors"
                    >
                      <span>See More</span>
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
        <div className="mt-auto border-t-2 border-[var(--border)] p-4">
          <div className="flex items-center gap-3">
            {/* User Avatar */}
            <div className="w-10 h-10 rounded-full border-2 border-[var(--border)] overflow-hidden flex-shrink-0">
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
                  className={`p-1.5 border-2 border-[var(--border)] rounded-base bg-[var(--background)] hover:bg-[var(--secondary-background)] transition-all shadow-[2px_2px_0px_0px_rgba(0,0,0,0.2)] hover:translate-x-0.5 hover:translate-y-0.5 hover:shadow-none ${
                    isCollapsed ? "ml-auto" : ""
                  }`}
                >
                  <MoreVertical className="w-4 h-4 text-[var(--text)]" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="border-2 border-[var(--border)] bg-[var(--foreground)] shadow-[4px_4px_0px_0px_rgba(0,0,0,0.2)] min-w-[150px]"
              >
                <DropdownMenuItem
                  onClick={handleProfileClick}
                  className="cursor-pointer border-2 border-transparent hover:border-[var(--border)] hover:bg-[var(--main)] hover:text-[var(--background)] transition-all"
                >
                  <User className="w-4 h-4 mr-2" />
                  <span className="font-base">Profile</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator className="bg-[var(--border)] h-0.5" />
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
    </Sidebar>
  );
}
