import type { ChatGroup, Message, GroupMember, PrivateChat } from '@/services/chatService';
import type { Event } from '@/services/eventService';
import type { User, JoinRequest, GroupPost } from '@/services/groupService';
import type { SessionUser } from '@/lib/api/auth';

// Combined chat type for unified display
export type CombinedChat = (ChatGroup & { chatType: 'group' }) | (PrivateChat & { chatType: 'private', id: number, title: string });

// Tab types
export type ChatTab = 'all' | 'groups' | 'private';

// Chat list item props
export interface ChatListItemProps {
  chat: CombinedChat;
  isSelected: boolean;
  onSelect: (id: number, type: 'group' | 'private') => void;
}

// Message item props
export interface MessageItemProps {
  message: Message;
  isCurrentUser: boolean;
  senderName: string;
  senderInitials: string;
  onProfileClick?: (userId: number) => void;
}

// Post item props
export interface PostItemProps {
  post: GroupPost;
  isCurrentUser: boolean;
  authorName: string;
  authorInitials: string;
  onProfileClick?: (userId: number) => void;
  onReact?: (postId: number, reaction: 'like' | 'dislike' | 'none') => void;
}

// Chat list props
export interface ChatListProps {
  chats: CombinedChat[];
  selectedChatId: number | null;
  activeTab: ChatTab;
  isConnected: boolean;
  onSelectChat: (id: number, type: 'group' | 'private') => void;
  onTabChange: (tab: ChatTab) => void;
}

// Message panel props
export interface MessagePanelProps {
  selectedChat: CombinedChat | undefined;
  messages: Message[];
  groupPosts: GroupPost[];
  groupMembers: GroupMember[];
  currentUser: SessionUser | null;
  loadingMessages: boolean;
  newMessage: string;
  sending: boolean;
  onMessageChange: (value: string) => void;
  onSendMessage: () => void;
  onProfileClick: (userId: number) => void;
  onReactToPost?: (postId: number, reaction: 'like' | 'dislike' | 'none') => void;
}

// Group sidebar props
export interface GroupSidebarProps {
  selectedChat: CombinedChat | undefined;
  groupMembers: GroupMember[];
  events: Event[];
  joinRequests: JoinRequest[];
  currentUser: SessionUser | null;
  loadingMembers: boolean;
  loadingEvents: boolean;
  onOpenInviteDialog: () => void;
  onOpenEventsDialog: () => void;
  onOpenCreateEvent: () => void;
  onOpenRequestsDialog: () => void;
  onOpenCreatePost: () => void;
  onKickMember: (member: GroupMember) => void;
  onDeleteGroup: () => void;
  onLeaveGroup: () => void;
  onProfileClick: (userId: number) => void;
}

// Events dialog props
export interface EventsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  events: Event[];
  currentUser: SessionUser | null;
  onRespond: (eventId: number, response: 'going' | 'not_going') => void;
  onDelete: (eventId: number) => void;
}

// Invite dialog props
export interface InviteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  users: User[];
  loading: boolean;
  inviting: number | null;
  onInvite: (userId: number) => void;
}

// Join requests dialog props
export interface JoinRequestsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  requests: JoinRequest[];
  loading: boolean;
  onAccept: (requestId: number) => void;
  onDecline: (requestId: number) => void;
}

// Create event dialog props
export interface CreateEventDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  date: Date | undefined;
  time: string;
  creating: boolean;
  onTitleChange: (value: string) => void;
  onDescriptionChange: (value: string) => void;
  onDateChange: (date: Date | undefined) => void;
  onTimeChange: (value: string) => void;
  onSubmit: () => void;
}

// Create post dialog props
export interface CreatePostDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  content: string;
  image: File | null;
  imagePreview: string | null;
  onContentChange: (value: string) => void;
  onImageChange: (file: File | null, preview: string | null) => void;
  onSubmit: () => void;
}

// Helper function to get initials from title (max 3 letters)
export const getGroupInitials = (title: string): string => {
  return title
    .split(' ')
    .map(word => word.charAt(0).toUpperCase())
    .join('')
    .slice(0, 3);
};

// Helper to format message timestamp
export const formatMessageTime = (timestamp: string): string => {
  const date = new Date(timestamp);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;

  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const messageDate = new Date(date);
  messageDate.setHours(0, 0, 0, 0);

  if (messageDate.getTime() === today.getTime()) {
    return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
  } else if (messageDate.getTime() === today.getTime() - 86400000) {
    return 'Yesterday ' + date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
  } else {
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
};

// Helper to format time for chat list
export const formatTime = (timestamp: string): string => {
  const date = new Date(timestamp);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;

  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
};

// Helper to format event time
export const formatEventTime = (timestamp: string): string => {
  const date = new Date(timestamp);
  const now = new Date();

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const eventDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  const timeStr = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });

  if (eventDate.getTime() === today.getTime()) {
    return `Today at ${timeStr}`;
  } else if (eventDate.getTime() === tomorrow.getTime()) {
    return `Tomorrow at ${timeStr}`;
  } else if (date.getTime() > now.getTime() && date.getTime() < now.getTime() + 7 * 24 * 60 * 60 * 1000) {
    const dayName = date.toLocaleDateString('en-US', { weekday: 'long' });
    return `${dayName} at ${timeStr}`;
  } else {
    const dateStr = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    return `${dateStr} at ${timeStr}`;
  }
};
