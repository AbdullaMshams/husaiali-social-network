"use client";

import * as React from "react";
import {
  Sidebar,
  SidebarHeader,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import {
  Home,
  Compass,
  TrendingUp,
  Bookmark,
  FolderOpen,
  Settings,
  LogOut,
  ChevronDown,
  type LucideIcon,
} from "lucide-react";

// Types
interface NavItem {
  icon: LucideIcon;
  label: string;
  href?: string;
  isActive?: boolean;
}

interface Friend {
  id: string;
  name: string;
  avatar?: string;
  initials: string;
  status?: "online" | "offline" | "away";
}

// Configuration
const MAIN_NAV_ITEMS: NavItem[] = [
  { icon: Home, label: "Home", href: "/", isActive: true },
  { icon: Compass, label: "Discover", href: "/discover" },
  { icon: TrendingUp, label: "Trending", href: "/trending" },
  { icon: Bookmark, label: "Bookmarks", href: "/bookmarks" },
  { icon: FolderOpen, label: "Collections", href: "/collections" },
];

const SETTINGS_NAV_ITEMS: NavItem[] = [
  { icon: Settings, label: "Settings", href: "/settings" },
  { icon: LogOut, label: "Logout", href: "/logout" },
];

// Mock data - Replace with your actual data fetching
const MOCK_FRIENDS: Friend[] = [
  { id: "1", name: "John Doe", initials: "JD", status: "online" },
  { id: "2", name: "Jane Smith", initials: "JS", status: "online" },
  { id: "3", name: "Bob Fisher", initials: "BF", status: "offline" },
  { id: "4", name: "Alice Johnson", initials: "AJ", status: "away" },
];

// Sub-components
const NavSection = React.memo<{
  items: NavItem[];
  onItemClick?: (item: NavItem) => void;
}>(({ items, onItemClick }) => (
  <SidebarMenu>
    {items.map((item) => (
      <SidebarMenuItem key={item.label}>
        <SidebarMenuButton
          isActive={item.isActive}
          onClick={() => onItemClick?.(item)}
          className="hover:bg-[#3a3a3a] data-[active=true]:bg-[#3a3a3a] text-gray-400 hover:text-white data-[active=true]:text-white transition-colors"
        >
          <item.icon className="text-gray-500" />
          <span>{item.label}</span>
        </SidebarMenuButton>
      </SidebarMenuItem>
    ))}
  </SidebarMenu>
));
NavSection.displayName = "NavSection";

const FriendsList = React.memo<{
  friends: Friend[];
  onFriendClick?: (friend: Friend) => void;
  onShowMore?: () => void;
}>(({ friends, onFriendClick, onShowMore }) => (
  <SidebarMenu>
    {friends.map((friend) => (
      <SidebarMenuItem key={friend.id}>
        <SidebarMenuButton
          onClick={() => onFriendClick?.(friend)}
          className="hover:bg-[#3a3a3a] text-gray-400 hover:text-white transition-colors"
        >
          <div className="relative">
            <Avatar className="w-6 h-6 border-2 border-white">
              <AvatarImage src={friend.avatar} alt={friend.name} />
              <AvatarFallback className="bg-gray-600 text-white text-xs">
                {friend.initials}
              </AvatarFallback>
            </Avatar>
            {friend.status === "online" && (
              <span className="absolute bottom-0 right-0 w-2 h-2 bg-green-500 rounded-full border border-[#2a2a2a]" />
            )}
          </div>
          <span className="truncate">{friend.name}</span>
        </SidebarMenuButton>
      </SidebarMenuItem>
    ))}
    {onShowMore && (
      <SidebarMenuItem>
        <SidebarMenuButton
          onClick={onShowMore}
          className="hover:bg-[#3a3a3a] text-gray-400 hover:text-white justify-center transition-colors"
        >
          <ChevronDown className="text-gray-500" />
          <span className="group-data-[collapsible=icon]:hidden">Show More</span>
        </SidebarMenuButton>
      </SidebarMenuItem>
    )}
  </SidebarMenu>
));
FriendsList.displayName = "FriendsList";

// Main Component
export default function AppSidebar() {
  const { isMobile, setOpen } = useSidebar();

  // Handlers
  const handleMouseEnter = React.useCallback(() => {
    if (!isMobile) setOpen(true);
  }, [isMobile, setOpen]);

  const handleMouseLeave = React.useCallback(() => {
    if (!isMobile) setOpen(false);
  }, [isMobile, setOpen]);

  const handleNavItemClick = React.useCallback((item: NavItem) => {
    // Handle navigation here
    console.log("Navigate to:", item.href);
  }, []);

  const handleFriendClick = React.useCallback((friend: Friend) => {
    // Handle friend click here
    console.log("Friend clicked:", friend.name);
  }, []);

  const handleShowMore = React.useCallback(() => {
    // Handle show more friends
    console.log("Show more friends");
  }, []);

  return (
    <Sidebar
      collapsible="icon"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className="bg-[#2a2a2a]"
    >
      {/* Header */}
      <SidebarHeader className="border-b-0 p-4">
        <div className="flex items-center justify-center">
          {/* Add your logo/brand here */}
          <div className="w-8 h-8 bg-[#ff8c42] rounded-base border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]" />
        </div>
      </SidebarHeader>

      {/* Content */}
      <SidebarContent>
        {/* Feeds Section - Highlighted */}
        <SidebarGroup className="bg-[#ff8c42] border-2 border-black rounded-lg mx-2 mb-2 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
          <SidebarGroupLabel className="text-black font-bold text-center justify-center">
            Feeds
          </SidebarGroupLabel>
        </SidebarGroup>

        {/* Main Navigation */}
        <SidebarGroup className="border-b-0">
          <NavSection items={MAIN_NAV_ITEMS} onItemClick={handleNavItemClick} />
        </SidebarGroup>

        {/* Friends Section */}
        <SidebarGroup>
          <SidebarGroupLabel className="text-gray-400 font-bold uppercase text-xs tracking-wider">
            Friends
          </SidebarGroupLabel>
          <FriendsList
            friends={MOCK_FRIENDS}
            onFriendClick={handleFriendClick}
            onShowMore={handleShowMore}
          />
        </SidebarGroup>
      </SidebarContent>

      {/* Footer */}
      <SidebarFooter className="border-t-0">
        <NavSection items={SETTINGS_NAV_ITEMS} onItemClick={handleNavItemClick} />
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  );
}