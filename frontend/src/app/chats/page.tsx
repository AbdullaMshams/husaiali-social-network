'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { format } from 'date-fns';
import { Calendar as CalendarIcon } from 'lucide-react';
import { getUserChats, getGroupMembers, getPrivateChats, type ChatGroup, type Message, type GroupMember, type PrivateChat } from '@/services/chatService';
import { useWebSocket } from '@/contexts/WebSocketContext';
import { getGroupEvents, createEvent, respondToEvent, deleteEvent, type Event } from '@/services/eventService';
import { getMutualFollowers, inviteToGroup, getGroupRequests, acceptJoinRequest, declineJoinRequest, deleteGroup, leaveGroup, kickMember, createGroupPost, getGroupPosts, type User, type JoinRequest, type GroupPost } from '@/services/groupService';
import { getSessionUser, type SessionUser } from '@/lib/api/auth';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { PanelGroup, Panel, PanelResizeHandle } from 'react-resizable-panels';
import { toast } from 'sonner';
import ProtectedRoute from '@/components/ProtectedRoute';
import { SidebarProvider, SidebarInset } from '@/components/ui/sidebar';
import AppSidebar from '@/components/AppSidebar';

// Combined chat type for unified display
type CombinedChat = (ChatGroup & { chatType: 'group' }) | (PrivateChat & { chatType: 'private', id: number, title: string });

// Helper function to get initials from title (max 3 letters)
const getGroupInitials = (title: string): string => {
  return title
    .split(' ')
    .map(word => word.charAt(0).toUpperCase())
    .join('')
    .slice(0, 3);
};

export default function ChatsPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { isConnected, sendMessage: wsSendMessage, subscribe } = useWebSocket();

  const [chats, setChats] = useState<ChatGroup[]>([]);
  const [privateChats, setPrivateChats] = useState<PrivateChat[]>([]);
  const [combinedChats, setCombinedChats] = useState<CombinedChat[]>([]);
  const [selectedChatId, setSelectedChatId] = useState<number | null>(null);
  const [selectedChatType, setSelectedChatType] = useState<'group' | 'private'>('group');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [newMessage, setNewMessage] = useState('');
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const currentRoomRef = useRef<string | null>(null);
  const joinedRoomsRef = useRef<Set<string>>(new Set()); // Track all rooms we've joined in this session
  const [groupMembers, setGroupMembers] = useState<GroupMember[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(false);

  // Events state
  const [isEventsSheetOpen, setIsEventsSheetOpen] = useState(false);
  const [isViewEventsDialogOpen, setIsViewEventsDialogOpen] = useState(false);
  const [events, setEvents] = useState<Event[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [isCreateEventOpen, setIsCreateEventOpen] = useState(false);
  const [newEventTitle, setNewEventTitle] = useState('');
  const [newEventDescription, setNewEventDescription] = useState('');
  const [newEventTime, setNewEventTime] = useState('');
  const [newEventDate, setNewEventDate] = useState<Date | undefined>(undefined);
  const [creatingEvent, setCreatingEvent] = useState(false);

  // Invite state
  const [isInviteDialogOpen, setIsInviteDialogOpen] = useState(false);
  const [invitableUsers, setInvitableUsers] = useState<User[]>([]);
  const [loadingInvitable, setLoadingInvitable] = useState(false);
  const [currentUser, setCurrentUser] = useState<SessionUser | null>(null);
  const [inviting, setInviting] = useState<number | null>(null);

  // Tabs state
  const [activeTab, setActiveTab] = useState<'all' | 'groups' | 'private'>('all');

  // Join requests state
  const [joinRequests, setJoinRequests] = useState<JoinRequest[]>([]);
  const [showRequestsDialog, setShowRequestsDialog] = useState(false);
  const [loadingRequests, setLoadingRequests] = useState(false);

  // AlertDialog state for confirmations
  const [memberToKick, setMemberToKick] = useState<GroupMember | null>(null);
  const [showDeleteGroupDialog, setShowDeleteGroupDialog] = useState(false);
  const [showLeaveGroupDialog, setShowLeaveGroupDialog] = useState(false);

  // Group posts state (per selected group)
  const [groupPosts, setGroupPosts] = useState<GroupPost[]>([]);
  const [loadingGroupPosts, setLoadingGroupPosts] = useState(false);
  const [isCreatePostDialogOpen, setIsCreatePostDialogOpen] = useState(false);
  const [newPostContent, setNewPostContent] = useState('');
  const [newPostImage, setNewPostImage] = useState<File | null>(null);
  const [newPostImagePreview, setNewPostImagePreview] = useState<string | null>(null);

  // Subscribe to WebSocket messages for chat
  useEffect(() => {
    if (!isConnected) {
      console.log('📵 Chats: WebSocket not connected yet');
      return;
    }

    console.log('✅ Chats: Setting up message subscriptions on shared WebSocket');

    // Reset room tracking when connection is established
    currentRoomRef.current = null;
    joinedRoomsRef.current = new Set();

    // Subscribe to chat_message events
    const unsubChatMessage = subscribe('chat_message', (data) => {
      console.log('💬 New chat_message received:', data);

      const newMsg: Message = {
        message_id: data.message_id || data.MessageID,
        from: data.from || data.From,
        to: data.to || data.To,
        content: data.content || data.Content,
        timestamp: data.timestamp || data.TimeStamp,
        seen: false,
      };

      console.log('💬 Parsed message:', newMsg, 'currentRoom:', currentRoomRef.current);

      // Add to messages (the backend only sends messages to room members)
      setMessages(prev => {
        const updated = [...prev, newMsg];
        console.log('💬 Messages updated, new count:', updated.length);
        return updated;
      });
      setLoadingMessages(false);

      // Always reload chats list to update order and last message
      loadChats();
    });

    // Subscribe to history events
    const unsubHistory = subscribe('history', (data) => {
      const historyRoom = data.room;
      const messageCount = data.messages?.length || 0;
      console.log('📜 Received chat history for room:', historyRoom, 'messages:', messageCount, 'currentRoom:', currentRoomRef.current);

      // Only accept history if it's for the room we're currently viewing
      if (data.messages && Array.isArray(data.messages)) {
        // Check if this history is for our current room
        if (historyRoom && currentRoomRef.current && historyRoom !== currentRoomRef.current) {
          console.log('⚠️ Ignoring history for different room:', historyRoom, 'vs current:', currentRoomRef.current);
          return;
        }

        const historyMessages: Message[] = data.messages.map((msg: any) => ({
          message_id: msg.message_id || msg.MessageID,
          from: msg.from || msg.From,
          to: msg.to || msg.To,
          content: msg.content || msg.Content,
          timestamp: msg.timestamp || msg.TimeStamp,
          seen: false,
        }));
        console.log('✅ Setting', historyMessages.length, 'history messages');
        setMessages(historyMessages);
      } else {
        console.log('⚠️ History response has no messages array');
        setMessages([]);
      }
      setLoadingMessages(false);
    });

    // Subscribe to new group post events
    const unsubNewGroupPost = subscribe('new_group_post', (data) => {
      console.log('📝 New group post received:', data);
      const postGroupId = data.group_id;
      const newPost = data.post;

      // Only add if we're viewing the same group
      if (selectedChatType === 'group' && selectedChatId === postGroupId && newPost) {
        console.log('📝 Adding new post to current group view');
        setGroupPosts(prev => [newPost, ...prev]);
      }
    });

    // Subscribe to join_request events (for group owners to see real-time requests)
    const unsubJoinRequest = subscribe('join_request', (data) => {
      console.log('📬 New join request received:', data);
      const requestGroupId = data.group_id;

      // If we're currently viewing this group as owner, reload the requests
      if (selectedChatType === 'group' && selectedChatId === requestGroupId) {
        console.log('📬 Reloading join requests for current group');
        // Create a new JoinRequest object from the notification data
        const newRequest: JoinRequest = {
          id: data.request_id || Date.now(), // Use request_id if available, or temporary ID
          group_id: requestGroupId,
          user_id: data.requester_id,
          status: 'pending',
          created_at: data.timestamp || new Date().toISOString(),
        };

        // Add to join requests if not already present
        setJoinRequests(prev => {
          const exists = prev.some(req => req.user_id === data.requester_id && req.group_id === requestGroupId);
          if (!exists) {
            return [newRequest, ...prev];
          }
          return prev;
        });
      }
    });

    return () => {
      console.log('🔌 Chats: Cleaning up message subscriptions');
      unsubChatMessage();
      unsubHistory();
      unsubNewGroupPost();
      unsubJoinRequest();
    };
  }, [isConnected, subscribe, selectedChatId, selectedChatType]);

  // Load chats when page loads and when WebSocket connects
  useEffect(() => {
    if (isConnected) {
      loadChats();
    }
  }, [isConnected]);

  // Also load chats on initial page load (before WebSocket connects)
  useEffect(() => {
    loadChats();
  }, []);

  // Get current user on mount
  useEffect(() => {
    const fetchCurrentUser = async () => {
      try {
        const user = await getSessionUser();
        setCurrentUser(user);
      } catch (err) {
        console.error('Failed to get current user:', err);
      }
    };
    fetchCurrentUser();
  }, []);

  // Handle URL parameters for auto-selecting chats
  useEffect(() => {
    console.log('🔍 Chats page - checking URL params');
    console.log('🔍 All search params:', Object.fromEntries(searchParams.entries()));
    console.log('🔍 Combined chats available:', combinedChats.length);

    // Priority 1: Check for group_id parameter (from groups page)
    const groupIdParam = searchParams.get('group_id');
    if (groupIdParam && combinedChats.length > 0) {
      const groupId = parseInt(groupIdParam);
      console.log('📬 Group page navigation - opening group chat:', groupId);

      // Set the selected chat directly
      setSelectedChatId(groupId);
      setSelectedChatType('group');
      return;
    }

    // Priority 2: Check for chatId and chatType from Recent Chats navigation
    const chatIdParam = searchParams.get('chatId');
    const chatTypeParam = searchParams.get('chatType') as 'group' | 'private' | null;

    console.log('🔍 Extracted params - chatId:', chatIdParam, 'chatType:', chatTypeParam);

    if (chatIdParam && chatTypeParam && combinedChats.length > 0) {
      const chatId = parseInt(chatIdParam);
      console.log('📬 Recent chat clicked - opening chat:', chatId, chatTypeParam);

      // Set the selected chat directly
      setSelectedChatId(chatId);
      setSelectedChatType(chatTypeParam);
      return;
    }

    // Priority 3: Check for userId parameter (from profile Message button)
    const userIdParam = searchParams.get('userId');
    if (userIdParam && combinedChats.length > 0) {
      const userId = parseInt(userIdParam);
      console.log('📬 Message button clicked - will open private chat with user:', userId);

      // Find the private chat with this user
      const privateChat = combinedChats.find(
        chat => chat.chatType === 'private' && chat.id === userId
      );

      if (privateChat) {
        console.log('✅ Found existing private chat, selecting it');
        setSelectedChatId(userId);
        setSelectedChatType('private');
      } else {
        console.log('📝 No existing chat found, this will be a new conversation');
        // Still select it - the backend will create history on first message
        setSelectedChatId(userId);
        setSelectedChatType('private');
      }
    }
  }, [searchParams, combinedChats]);

  // Load group members, events, and join requests when GROUP chat is selected (not for private chats)
  useEffect(() => {
    if (selectedChatId && selectedChatType === 'group') {
      loadGroupMembers(selectedChatId);
      loadGroupEvents(selectedChatId);
      loadGroupPosts(selectedChatId);
      // Load join requests for admin
      const selectedChat = combinedChats.find(chat => chat.id === selectedChatId);
      if (selectedChat && selectedChat.chatType === 'group' && currentUser && selectedChat.owner_id === currentUser.id) {
        loadJoinRequests(selectedChatId);
      }
    }
  }, [selectedChatId, selectedChatType, currentUser, combinedChats]);

  const loadChats = async () => {
    try {
      setLoading(true);

      // Load both group and private chats
      const groupData = await getUserChats();
      const privateData = await getPrivateChats();

      setChats(groupData);
      setPrivateChats(privateData);

      // Combine both chat types
      const combined: CombinedChat[] = [
        ...groupData.map(chat => ({ ...chat, chatType: 'group' as const })),
        ...privateData.map(chat => ({
          ...chat,
          chatType: 'private' as const,
          id: chat.user_id,
          title: chat.nickname || `${chat.first_name} ${chat.last_name}`,
        })),
      ];
      setCombinedChats(combined);

      // Note: We don't join all rooms here anymore to avoid triggering
      // history responses before a chat is selected. Rooms are joined
      // when a chat is explicitly selected in the room selection useEffect.
    } catch (err) {
      setError('Failed to load chats');
      console.error('Load chats error:', err);
    } finally {
      setLoading(false);
    }
  };

  // Update current room and load messages when selecting a chat
  useEffect(() => {
    // Early return if no chat selected
    if (!selectedChatId || !selectedChatType) {
      currentRoomRef.current = null;
      setMessages([]);
      return;
    }

    // Compute the room name
    let roomName: string;
    if (selectedChatType === 'group') {
      roomName = `group_${selectedChatId}`;
    } else {
      // Private chat: room format is private_{lower_id}_{higher_id}
      const currentUserId = currentUser?.id || 0;
      // Don't proceed if we don't have currentUser for private chats
      if (!currentUserId) {
        console.log('⏳ Waiting for currentUser before joining private chat room');
        return;
      }
      const user1 = Math.min(currentUserId, selectedChatId);
      const user2 = Math.max(currentUserId, selectedChatId);
      roomName = `private_${user1}_${user2}`;
    }

    // Update current room ref (for message handler to know which room we're viewing)
    const previousRoom = currentRoomRef.current;
    currentRoomRef.current = roomName;

    // Skip joining if we've already joined this room in this session
    if (joinedRoomsRef.current.has(roomName)) {
      console.log('📋 Already joined room:', roomName, '- not re-joining');
      // If we're switching back to a previously joined room, we might need to re-request history
      // but for now, just don't clear messages
      return;
    }

    // Check if WebSocket is ready to send
    if (!isConnected) {
      console.log('⏳ WebSocket not ready, will join room when connected');
      return;
    }

    console.log('📜 Joining room:', roomName, '(previous:', previousRoom, ')');

    // Mark this room as joined
    joinedRoomsRef.current.add(roomName);

    // Request chat history for this room
    wsSendMessage({
      type: 'join_room',
      room: roomName,
    });
    console.log('✅ Join room message sent for:', roomName);

    // Clear messages only when actually joining a NEW room
    setMessages([]);
    setLoadingMessages(true);

    // Set a timeout to stop loading if no history comes
    const timeoutId = setTimeout(() => {
      setLoadingMessages(false);
    }, 3000);

    return () => clearTimeout(timeoutId);
  }, [selectedChatId, selectedChatType, isConnected, currentUser, wsSendMessage]);

  // Scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedChatId || !newMessage.trim() || sending || !isConnected) return;

    try {
      setSending(true);

      // Determine room name based on chat type
      let roomName: string;
      if (selectedChatType === 'group') {
        roomName = `group_${selectedChatId}`;
      } else {
        // Private chat room
        const currentUserId = currentUser?.id || 0;
        const user1 = Math.min(currentUserId, selectedChatId);
        const user2 = Math.max(currentUserId, selectedChatId);
        roomName = `private_${user1}_${user2}`;
      }

      // Send via WebSocket
      const message = {
        type: 'chat_message',
        room: roomName,
        content: newMessage.trim(),
        to: selectedChatId,
      };

      console.log('📤 Sending message via WebSocket:', message);
      wsSendMessage(message);

      setNewMessage('');
    } catch (err) {
      console.error('Send message error:', err);
      alert('Failed to send message');
    } finally {
      setSending(false);
    }
  };

  const loadGroupMembers = async (groupId: number) => {
    try {
      setLoadingMembers(true);
      const members = await getGroupMembers(groupId);
      setGroupMembers(members);
    } catch (err) {
      console.error('Failed to load members:', err);
    } finally {
      setLoadingMembers(false);
    }
  };

  const loadGroupEvents = async (groupId: number) => {
    try {
      setLoadingEvents(true);
      const eventsData = await getGroupEvents(groupId);
      setEvents(eventsData);
    } catch (err) {
      console.error('Failed to load events:', err);
    } finally {
      setLoadingEvents(false);
    }
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedChatId || !newEventTitle.trim() || !newEventDate) return;

    // Check if the selected date is in the past
    const now = new Date();
    if (newEventDate < now) {
      toast.error('Cannot create an event with a past date');
      return;
    }

    try {
      setCreatingEvent(true);
      // Format date as ISO string for the backend
      const formattedDateTime = newEventDate.toISOString();
      await createEvent(selectedChatId, newEventTitle, newEventDescription, formattedDateTime);

      // Reset form
      setNewEventTitle('');
      setNewEventDescription('');
      setNewEventTime('');
      setNewEventDate(undefined);
      setIsCreateEventOpen(false);

      toast.success('Event created successfully');

      // Reload events
      await loadGroupEvents(selectedChatId);
    } catch (err) {
      console.error('Failed to create event:', err);
      toast.error('Failed to create event');
    } finally {
      setCreatingEvent(false);
    }
  };

  const handleRSVP = async (eventId: number, response: 'going' | 'not_going' | 'maybe') => {
    try {
      await respondToEvent(eventId, response);
      // Reload events to update counts
      if (selectedChatId) {
        await loadGroupEvents(selectedChatId);
      }
    } catch (err) {
      console.error('Failed to RSVP:', err);
      alert('Failed to update your response');
    }
  };

  const handleDeleteEvent = async (eventId: number) => {
    if (!confirm('Are you sure you want to delete this event?')) return;

    try {
      await deleteEvent(eventId);
      // Reload events
      if (selectedChatId) {
        await loadGroupEvents(selectedChatId);
      }
    } catch (err) {
      console.error('Failed to delete event:', err);
      alert('Failed to delete event');
    }
  };

  const loadGroupPosts = async (groupId: number) => {
    try {
      setLoadingGroupPosts(true);
      const posts = await getGroupPosts(groupId, 20, 0);
      setGroupPosts(posts);
    } catch (err) {
      console.error('Failed to load group posts:', err);
    } finally {
      setLoadingGroupPosts(false);
    }
  };

  const handleCreateGroupPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedChatId || !newPostContent.trim()) return;

    try {
      const post = await createGroupPost(selectedChatId, newPostContent.trim(), newPostImage || undefined);
      setGroupPosts(prev => [post, ...prev]);
      setNewPostContent('');
      setNewPostImage(null);
      setIsCreatePostDialogOpen(false);
    } catch (err) {
      console.error('Failed to create group post:', err);
      toast.error('Failed to create post');
    }
  };

  // Load invitable users (mutual followers)
  const loadInvitableUsers = async () => {
    if (!currentUser) return;

    try {
      setLoadingInvitable(true);
      const mutualFollowers = await getMutualFollowers(currentUser.id);
      setInvitableUsers(mutualFollowers);
    } catch (err) {
      console.error('Failed to load invitable users:', err);
      alert('Failed to load users');
    } finally {
      setLoadingInvitable(false);
    }
  };

  // Handle inviting a user to the group
  const handleInviteUser = async (userId: number) => {
    if (!selectedChatId) return;

    try {
      setInviting(userId);
      await inviteToGroup(selectedChatId, userId);
      toast.success('Invitation sent successfully!');
      // Remove the invited user from the list
      setInvitableUsers(prev => prev.filter(user => user.id !== userId));
    } catch (err) {
      console.error('Failed to invite user:', err);
      toast.error('Failed to send invitation');
    } finally {
      setInviting(null);
    }
  };

  // Load join requests for a group
  const loadJoinRequests = async (groupId: number) => {
    try {
      setLoadingRequests(true);
      const requests = await getGroupRequests(groupId);
      setJoinRequests(requests.filter(req => req.status === 'pending'));
    } catch (err) {
      console.error('Failed to load join requests:', err);
      toast.error('Failed to load join requests');
    } finally {
      setLoadingRequests(false);
    }
  };

  // Accept a join request
  const handleAcceptRequest = async (requestId: number) => {
    try {
      await acceptJoinRequest(requestId);
      setJoinRequests(prev => prev.filter(req => req.id !== requestId));
      if (selectedChatId && selectedChatType === 'group') {
        loadGroupMembers(selectedChatId);
      }
      toast.success('Request accepted!');
    } catch (err) {
      console.error('Failed to accept request:', err);
      toast.error('Failed to accept request');
    }
  };

  // Decline a join request
  const handleDeclineRequest = async (requestId: number) => {
    try {
      await declineJoinRequest(requestId);
      setJoinRequests(prev => prev.filter(req => req.id !== requestId));
      toast.success('Request declined');
    } catch (err) {
      console.error('Failed to decline request:', err);
      toast.error('Failed to decline request');
    }
  };

  // Get the selected chat object (works for both group and private chats)
  const selectedChat = combinedChats.find(chat => chat.id === selectedChatId);

  // Filter chats based on active tab
  const filteredChats = combinedChats.filter(chat => {
    if (activeTab === 'all') return true;
    if (activeTab === 'groups') return chat.chatType === 'group';
    if (activeTab === 'private') return chat.chatType === 'private';
    return true;
  });

  return (
    <ProtectedRoute>
      <SidebarProvider>
        <AppSidebar />
        <SidebarInset>
          <div className="h-screen overflow-hidden bg-background">
            {/* Three-Panel Resizable Layout */}
            <PanelGroup direction="horizontal" className="h-full">

        {/* LEFT PANEL - Chat List + Messages (Side by Side) */}
        <Panel defaultSize={80}>
          <PanelGroup direction="horizontal">
            {/* Groups List */}
            <Panel defaultSize={25}>
              <div className="h-full border-r-2 border-border bg-background flex flex-col overflow-hidden">
                <div className="p-4">
                  <div className="flex items-center justify-between">
                    <h1 className="text-2xl font-heading text-[var(--text)]">Chats</h1>
                    <div className="flex items-center gap-2">
                      <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-main' : 'bg-red-500'}`}></div>
                      <span className="text-xs font-base text-[var(--text-secondary)]">
                        {isConnected ? 'Connected' : 'Disconnected'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Tabs */}
                <div className="px-4 pb-4">
            <div className="flex gap-1 p-1 bg-main border-2 border-border rounded-base">
              <button
                onClick={() => setActiveTab('all')}
                className={`
                  flex-1 px-4 py-2 rounded-base font-heading text-sm transition-all
                  ${activeTab === 'all'
                    ? 'bg-background text-[var(--text)] border-2 border-border shadow-[2px_2px_0px_0px_rgba(0,0,0,0.3)]'
                    : 'bg-transparent text-[var(--background)] hover:bg-main-foreground/10'
                  }
                `}
              >
                All
              </button>
              <button
                onClick={() => setActiveTab('groups')}
                className={`
                  flex-1 px-4 py-2 rounded-base font-heading text-sm transition-all
                  ${activeTab === 'groups'
                    ? 'bg-background text-[var(--text)] border-2 border-border shadow-[2px_2px_0px_0px_rgba(0,0,0,0.3)]'
                    : 'bg-transparent text-[var(--background)] hover:bg-main-foreground/10'
                  }
                `}
              >
                Groups
              </button>
              <button
                onClick={() => setActiveTab('private')}
                className={`
                  flex-1 px-4 py-2 rounded-base font-heading text-sm transition-all
                  ${activeTab === 'private'
                    ? 'bg-background text-[var(--text)] border-2 border-border shadow-[2px_2px_0px_0px_rgba(0,0,0,0.3)]'
                    : 'bg-transparent text-[var(--background)] hover:bg-main-foreground/10'
                  }
                `}
              >
                Private
              </button>
            </div>
          </div>

          {/* Loading State */}
          {loading && (
            <div className="p-4 text-center">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-border mx-auto"></div>
              <p className="text-[var(--text-secondary)] mt-2 font-base text-sm">Loading chats...</p>
            </div>
          )}

          {/* Error State */}
          {error && (
            <div className="p-4">
              <p className="text-red-500 font-base text-sm">{error}</p>
            </div>
          )}

                {/* Chat List - Table Style */}
                {!loading && !error && (
                  <div className="flex-1 overflow-y-auto">
                    {filteredChats.length === 0 ? (
                      <p className="text-[var(--text-secondary)] text-center p-4 font-base">
                        {activeTab === 'groups' ? 'No groups yet' : activeTab === 'private' ? 'No private chats yet' : 'No chats yet'}
                      </p>
                    ) : (
                      filteredChats.map(chat => (
                        <div key={`${chat.chatType}-${chat.id}`} className="px-4 py-2">
                          <button
                            onClick={() => {
                              setSelectedChatId(chat.id);
                              setSelectedChatType(chat.chatType);
                            }}
                            className={`
                              w-full flex items-center gap-3 p-4
                              border-2 border-border rounded-base
                              cursor-pointer transition-all
                              ${selectedChatId === chat.id
                                ? 'bg-main text-[var(--background)] translate-x-1 translate-y-1 shadow-none'
                                : 'bg-background hover:translate-x-1 hover:translate-y-1 shadow-[3px_3px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none'
                              }
                            `}
                          >
                            {/* Chat Avatar - Neobrutalism style matching groups page */}
                            <div className="w-12 h-12 rounded-base border-[3px] border-border overflow-hidden flex-shrink-0 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]">
                              {chat.chatType === 'group' && chat.logo_image ? (
                                <img
                                  src={`http://localhost:8082${chat.logo_image}`}
                                  alt={chat.title}
                                  className="w-full h-full object-cover"
                                />
                              ) : chat.chatType === 'private' ? (
                                <div className="w-full h-full bg-accent flex items-center justify-center">
                                  <span className="text-[var(--text)] font-heading text-base font-bold">
                                    {getGroupInitials(chat.title)}
                                  </span>
                                </div>
                              ) : (
                                <div className="w-full h-full bg-main flex items-center justify-center">
                                  <span className="text-[var(--background)] font-heading text-base font-bold">
                                    {getGroupInitials(chat.title)}
                                  </span>
                                </div>
                              )}
                            </div>

                            {/* Chat Info */}
                            <div className="flex-1 min-w-0 text-left">
                              <h3 className={`font-heading text-sm truncate ${
                                selectedChatId === chat.id ? 'text-[var(--background)]' : 'text-[var(--text)]'
                              }`}>
                                {chat.title}
                              </h3>
                              <p className={`text-xs font-base truncate ${
                                selectedChatId === chat.id ? 'text-[var(--background)]/80' : 'text-[var(--text-secondary)]'
                              }`}>
                                {chat.last_message || 'No messages yet'}
                              </p>
                            </div>

                            {/* Time */}
                            {chat.last_message_time && (
                              <div className={`text-xs font-base ${
                                selectedChatId === chat.id ? 'text-[var(--background)]/70' : 'text-[var(--text)]/40'
                              }`}>
                                {formatTime(chat.last_message_time)}
                              </div>
                            )}
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </Panel>

            <PanelResizeHandle className="w-2 bg-border hover:bg-border/80 transition-colors" />

            {/* Chat Messages Section */}
            <Panel defaultSize={75}>
              <div className="h-full flex flex-col bg-background">
                {selectedChat && (
                  <>
                    {/* Messages Header */}
                    <div className="p-4 border-b-2 border-border bg-[var(--foreground)] flex-shrink-0 flex items-center justify-between">
                      <div>
                        <h2 className="font-heading text-xl text-[var(--text)]">{selectedChat.title}</h2>
                      </div>
                      {selectedChat.chatType === 'group' && (
                        <Popover>
                          <PopoverTrigger asChild>
                            <button className="w-10 h-10 flex items-center justify-center bg-main text-[var(--background)] border-2 border-border rounded-base font-heading hover:translate-x-0.5 hover:translate-y-0.5 transition-transform shadow-[2px_2px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none text-2xl">
                              +
                            </button>
                          </PopoverTrigger>
                          <PopoverContent className="w-48 p-2 bg-background border-2 border-border shadow-[4px_4px_0px_0px_rgba(0,0,0,0.3)]" align="end">
                            <div className="space-y-1">
                              <button
                                onClick={() => {
                                  setIsCreatePostDialogOpen(true);
                                }}
                                className="w-full px-4 py-2 text-left text-sm font-heading text-[var(--text)] hover:bg-main hover:text-[var(--background)] rounded-base border-2 border-transparent hover:border-border transition-all"
                              >
                                Create a post
                              </button>
                              <button
                                onClick={() => {
                                  setIsCreateEventOpen(true);
                                  setIsEventsSheetOpen(true);
                                  if (selectedChatId) loadGroupEvents(selectedChatId);
                                }}
                                className="w-full px-4 py-2 text-left text-sm font-heading text-[var(--text)] hover:bg-main hover:text-[var(--background)] rounded-base border-2 border-transparent hover:border-border transition-all"
                              >
                                Create an event
                              </button>
                            </div>
                          </PopoverContent>
                        </Popover>
                      )}
                    </div>

                    {/* Messages Area */}
                    <div className="flex-1 overflow-y-auto p-4 space-y-4">
                      {loadingMessages ? (
                  <div className="flex justify-center items-center h-full">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-border"></div>
                  </div>
                ) : messages.length === 0 && groupPosts.length === 0 ? (
                  <div className="flex items-center justify-center h-full">
                    <p className="text-[var(--text-secondary)] font-base text-sm">No messages yet. Start the conversation!</p>
                  </div>
                ) : (
                  // Combine messages and posts, sorted by timestamp
                  [...messages.map((msg, idx) => ({ ...msg, itemType: 'message' as const, _key: `msg-${msg.message_id || idx}` })),
                   ...(selectedChat?.chatType === 'group' ? groupPosts.map(post => ({
                     ...post,
                     itemType: 'post' as const,
                     timestamp: post.created_at,
                     _key: `post-${post.id}`
                   })) : [])
                  ]
                  .sort((a, b) => {
                    const timeA = new Date(a.timestamp || 0).getTime();
                    const timeB = new Date(b.timestamp || 0).getTime();
                    return timeA - timeB;
                  })
                  .map((item) => {
                    // Handle Post items
                    if (item.itemType === 'post') {
                      const post = item as any;
                      const postAuthor = groupMembers.find(m => m.id === post.user_id);
                      const authorInitials = postAuthor ? `${postAuthor.firstName.charAt(0)}${postAuthor.lastName.charAt(0)}` : '??';
                      const authorName = postAuthor ? (postAuthor.nickname || `${postAuthor.firstName} ${postAuthor.lastName}`) : 'Unknown';
                      const isCurrentUser = post.user_id === currentUser?.id;

                      return (
                        <div
                          key={`post-${post.id}`}
                          className={`flex gap-3 items-start ${isCurrentUser ? 'flex-row-reverse' : 'flex-row'}`}
                        >
                          <Avatar
                            className="w-10 h-10 border-2 border-border flex-shrink-0 cursor-pointer hover:opacity-80 transition-opacity"
                            onClick={() => router.push(`/profile/${post.user_id}`)}
                          >
                            <AvatarFallback className="bg-accent text-[var(--text)] font-heading text-base">
                              {authorInitials}
                            </AvatarFallback>
                          </Avatar>
                          <div className={`flex flex-col ${isCurrentUser ? 'items-end' : 'items-start'} max-w-[75%]`}>
                            <div
                              className={`p-3 rounded-base border-2 border-border ${
                                isCurrentUser
                                  ? 'bg-accent text-[var(--text)]'
                                  : 'bg-accent/80 text-[var(--text)]'
                              }`}
                            >
                              <div className="flex items-center gap-2 mb-1">
                                <p className="font-heading text-xs text-[var(--text)]/70">
                                  {authorName}
                                </p>
                                <span className="px-1.5 py-0.5 bg-main text-[var(--background)] text-[10px] font-heading rounded-sm border border-border">
                                  POST
                                </span>
                              </div>
                              <p className="font-base text-sm break-words whitespace-pre-wrap">{post.content}</p>
                              {post.image_path && (
                                <div className="mt-2">
                                  <img
                                    src={`http://localhost:8082${post.image_path}`}
                                    alt="Post image"
                                    className="max-h-48 rounded-base border-2 border-border object-contain"
                                  />
                                </div>
                              )}
                              <div className="flex items-center justify-between mt-2 pt-1 border-t border-border/30">
                                <span className="text-xs text-[var(--text-secondary)]">
                                  {formatMessageTime(post.created_at)}
                                </span>
                                <span className="text-xs text-[var(--text-secondary)]">
                                  {post.likes_count} likes
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    }

                    // Handle Message items
                    const msg = item as any;
                    // Find sender info for avatar and name
                    let senderInitials = '?';
                    let senderName = 'Unknown';

                    const isCurrentUser = msg.from === currentUser?.id;

                    if (selectedChat?.chatType === 'group') {
                      const sender = groupMembers.find(member => member.id === msg.from);
                      if (sender) {
                        senderInitials = `${sender.firstName.charAt(0)}${sender.lastName.charAt(0)}`;
                        senderName = sender.nickname || `${sender.firstName} ${sender.lastName}`;
                      }
                    } else if (selectedChat?.chatType === 'private') {
                      // For private chat, determine sender info based on who sent the message
                      if (isCurrentUser && currentUser) {
                        // Current user sent the message
                        senderInitials = `${currentUser.first_name.charAt(0)}${currentUser.last_name.charAt(0)}`;
                        senderName = currentUser.nickname || `${currentUser.first_name} ${currentUser.last_name}`;
                      } else {
                        // Other user sent the message
                        senderInitials = `${selectedChat.first_name.charAt(0)}${selectedChat.last_name.charAt(0)}`;
                        senderName = selectedChat.nickname || `${selectedChat.first_name} ${selectedChat.last_name}`;
                      }
                    }

                    return (
                      <div
                        key={item._key}
                        className={`flex gap-3 items-start ${isCurrentUser ? 'flex-row-reverse' : 'flex-row'}`}
                      >
                        <Avatar
                          className="w-10 h-10 border-2 border-border flex-shrink-0 cursor-pointer hover:opacity-80 transition-opacity"
                          onClick={() => router.push(`/profile/${msg.from}`)}
                        >
                          <AvatarFallback className="bg-main text-[var(--background)] font-heading text-base">
                            {senderInitials}
                          </AvatarFallback>
                        </Avatar>
                        <div className={`flex flex-col ${isCurrentUser ? 'items-end' : 'items-start'} max-w-[75%]`}>
                          <div
                            className={`p-3 rounded-base border-2 border-border ${
                              isCurrentUser
                                ? 'bg-main text-[var(--background)]'
                                : 'bg-[var(--foreground)] text-[var(--text)]'
                            }`}
                          >
                            <p className={`font-heading text-xs mb-1 ${
                              isCurrentUser ? 'text-[var(--background)]/80' : 'text-[var(--text)]/70'
                            }`}>
                              {senderName}
                            </p>
                            <p className="font-base text-sm break-words">{msg.content}</p>
                            <p className={`text-xs mt-1 ${
                              isCurrentUser ? 'text-[var(--background)]/70' : 'text-[var(--text-secondary)]'
                            }`}>
                              {formatMessageTime(msg.timestamp)}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                      <div ref={messagesEndRef} />
                    </div>

                    {/* Message Input - Fixed at bottom */}
                    <form onSubmit={handleSendMessage} className="p-4 border-t-2 border-border bg-[var(--foreground)] flex-shrink-0">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={newMessage}
                          onChange={(e) => setNewMessage(e.target.value)}
                          placeholder="Type a message..."
                          className="flex-1 px-4 py-3 bg-background text-[var(--text)] border-2 border-border rounded-base font-base focus:outline-none focus:ring-2 focus:ring-ring"
                          disabled={!isConnected || sending}
                        />
                        <button
                          type="submit"
                          disabled={!isConnected || sending || !newMessage.trim()}
                          className="px-6 py-3 bg-main text-[var(--background)] border-2 border-border rounded-base font-heading hover:translate-x-1 hover:translate-y-1 transition-transform shadow-[3px_3px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
                        >
                          {sending ? 'Sending...' : 'Send'}
                        </button>
                      </div>
                    </form>
                  </>
                )}

                {!selectedChat && (
                  <div className="flex-1 flex items-center justify-center">
                    <div className="text-center">
                      <p className="text-[var(--text)]/40 font-heading text-xl mb-2">No Chat Selected</p>
                      <p className="text-[var(--text-secondary)] font-base text-sm">Select a group to start chatting</p>
                    </div>
                  </div>
                )}
              </div>
            </Panel>
          </PanelGroup>
        </Panel>

        <PanelResizeHandle className="w-2 bg-border hover:bg-border/80 transition-colors" />

        {/* RIGHT PANELS Container */}
        <Panel defaultSize={20}>
          <PanelGroup direction="vertical">
            {/* TOP RIGHT PANEL - Chat Info */}
            <Panel defaultSize={50}>
              <div className="h-full border-b-2 border-border overflow-y-auto bg-background p-6">
          {selectedChat && selectedChat.chatType === 'group' ? (
            <div className="space-y-6">
              {/* Group Header */}
              <div>
                <h2 className="text-2xl font-heading text-[var(--text)] mb-2">Group Details</h2>
                <p className="text-sm font-base text-[var(--text-secondary)]">
                  Created {new Date(selectedChat.created_at).toLocaleDateString()}
                </p>
              </div>

              {/* Stats Grid */}
              <div className="grid grid-cols-2 gap-4">
                <div className="p-4 bg-main border-2 border-border rounded-base">
                  <div className="text-2xl font-heading text-[var(--background)]">{messages.length}</div>
                  <div className="text-sm font-base text-[var(--background)]/80">Messages</div>
                </div>
                <button
                  onClick={() => {
                    setIsViewEventsDialogOpen(true);
                    if (selectedChatId) loadGroupEvents(selectedChatId);
                  }}
                  className="p-4 bg-accent border-2 border-border rounded-base hover:translate-x-1 hover:translate-y-1 transition-transform shadow-[3px_3px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none w-full"
                >
                  <div className="text-2xl font-heading text-[var(--text)]">{events.length}</div>
                  <div className="text-sm font-base text-[var(--text)]/80">Events</div>
                </button>
              </div>

              {/* Action Buttons */}
              <div className="space-y-3">
                <button
                  onClick={() => {
                    setIsInviteDialogOpen(true);
                    loadInvitableUsers();
                  }}
                  className="w-full px-4 py-3 bg-accent text-[var(--text)] border-2 border-border rounded-base font-heading hover:translate-x-1 hover:translate-y-1 transition-transform shadow-[3px_3px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none"
                >
                  Invite Members
                </button>
                {currentUser && selectedChat.owner_id === currentUser.id && (
                  <>
                    <button
                      onClick={() => {
                        setShowRequestsDialog(true);
                      }}
                      className="w-full px-4 py-3 bg-accent text-[var(--text)] border-2 border-border rounded-base font-heading hover:translate-x-1 hover:translate-y-1 transition-transform shadow-[3px_3px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none flex items-center justify-center gap-2"
                    >
                      View Join Requests
                      {joinRequests.length > 0 && (
                        <span className="px-2 py-1 bg-main text-[var(--background)] border-2 border-border rounded-base text-xs font-heading">
                          {joinRequests.length}
                        </span>
                      )}
                    </button>
                    <button
                      onClick={() => setShowDeleteGroupDialog(true)}
                      className="w-full px-4 py-3 bg-secondary text-[var(--text)] border-2 border-border rounded-base font-heading hover:translate-x-1 hover:translate-y-1 transition-transform shadow-[3px_3px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none"
                    >
                      Delete Group
                    </button>
                  </>
                )}
                {currentUser && selectedChat.owner_id !== currentUser.id && (
                  <button
                    onClick={() => setShowLeaveGroupDialog(true)}
                    className="w-full px-4 py-3 bg-secondary text-[var(--text)] border-2 border-border rounded-base font-heading hover:translate-x-1 hover:translate-y-1 transition-transform shadow-[3px_3px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none"
                  >
                    Leave Group
                  </button>
                )}
              </div>
            </div>
          ) : selectedChat && selectedChat.chatType === 'private' ? (
            <div className="space-y-6">
              {/* Private Chat Header */}
              <div>
                <h2 className="text-3xl font-heading text-[var(--text)] mb-2">{selectedChat.title}</h2>
                <p className="text-sm font-base text-[var(--text-secondary)]">Private conversation</p>
              </div>

              {/* Stats */}
              <div className="p-4 bg-main border-2 border-border rounded-base">
                <div className="text-2xl font-heading text-[var(--background)]">{messages.length}</div>
                <div className="text-sm font-base text-[var(--background)]/80">Messages</div>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-center h-full">
              <div className="text-center">
                <p className="text-[var(--text)]/40 font-heading text-xl mb-2">No Chat Selected</p>
                <p className="text-[var(--text-secondary)] font-base text-sm">Choose a chat to see details</p>
              </div>
            </div>
          )}
              </div>
            </Panel>

            <PanelResizeHandle className="h-2 bg-border hover:bg-border/80 transition-colors" />

            {/* BOTTOM RIGHT PANEL - Members (Groups only) */}
            <Panel defaultSize={50}>
              <div className="h-full overflow-y-auto bg-background p-6">
          {selectedChat && selectedChat.chatType === 'group' ? (
            <div className="space-y-4">
              {/* Members Header with Count */}
              <div className="mb-4">
                <div className="flex items-center gap-3">
                  <h3 className="text-2xl font-heading text-[var(--text)]">Members</h3>
                  <span className="px-3 py-1 bg-main text-[var(--background)] border-2 border-border rounded-base font-heading text-sm">
                    {selectedChat.member_count}
                  </span>
                </div>
              </div>

              {/* Admin Section */}
              <div>
                <p className="text-xs font-base text-[var(--text-secondary)] uppercase mb-2">Admin</p>
                {loadingMembers ? (
                  <div className="flex justify-center p-4">
                    <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-border"></div>
                  </div>
                ) : (
                  <>
                    {groupMembers.find(m => m.id === selectedChat.owner_id) ? (
                      <div className="p-3 bg-accent/20 border-2 border-border rounded-base">
                        <div className="flex items-center gap-3">
                          <Avatar>
                            <AvatarImage src={`/api/avatar/${selectedChat.owner_id}`} />
                            <AvatarFallback className="bg-accent text-[var(--text)] font-heading">
                              {groupMembers.find(m => m.id === selectedChat.owner_id)?.firstName.charAt(0)}
                              {groupMembers.find(m => m.id === selectedChat.owner_id)?.lastName.charAt(0)}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <p className="font-heading text-[var(--text)]">
                              {groupMembers.find(m => m.id === selectedChat.owner_id)?.firstName}{' '}
                              {groupMembers.find(m => m.id === selectedChat.owner_id)?.lastName}
                            </p>
                            <p className="text-sm font-base text-[var(--text-secondary)]">Group Creator</p>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="p-3 bg-accent/20 border-2 border-border rounded-base">
                        <p className="text-sm font-base text-[var(--text-secondary)]">Loading admin...</p>
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Members List (excluding admin) */}
              <div>
                <p className="text-xs font-base text-[var(--text-secondary)] uppercase mb-2">Members</p>
                {loadingMembers ? (
                  <div className="flex justify-center p-8">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-4 border-border"></div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {groupMembers.filter(m => m.id !== selectedChat.owner_id).length === 0 ? (
                      <p className="text-[var(--text-secondary)] text-center p-4 font-base text-sm">No other members yet</p>
                    ) : (
                      groupMembers.filter(m => m.id !== selectedChat.owner_id).map((member) => (
                        currentUser && selectedChat.owner_id === currentUser.id ? (
                          <Popover key={member.id}>
                            <PopoverTrigger asChild>
                              <div className="p-3 bg-[var(--foreground)] border-2 border-border rounded-base hover:translate-x-1 transition-transform cursor-pointer">
                                <div className="flex items-center gap-3">
                                  <Avatar className="h-10 w-10">
                                    <AvatarImage src={`/api/avatar/${member.id}`} alt={member.firstName} />
                                    <AvatarFallback className="bg-main text-[var(--background)] font-heading text-sm">
                                      {member.firstName.charAt(0)}{member.lastName.charAt(0)}
                                    </AvatarFallback>
                                  </Avatar>
                                  <div className="flex-1">
                                    <p className="font-heading text-sm text-[var(--text)]">{member.firstName} {member.lastName}</p>
                                    <p className="text-xs font-base text-[var(--text-secondary)]">{member.email}</p>
                                  </div>
                                </div>
                              </div>
                            </PopoverTrigger>
                            <PopoverContent className="w-56 p-2 bg-background border-4 border-border rounded-base shadow-[8px_8px_0px_0px_rgba(0,0,0,0.3)]">
                              <div className="space-y-1">
                                <button
                                  onClick={() => router.push(`/profile/${member.id}`)}
                                  className="w-full px-4 py-2 text-left text-sm font-heading text-[var(--text)] hover:bg-main hover:text-[var(--background)] rounded-base border-2 border-transparent hover:border-border transition-all"
                                >
                                  View Profile
                                </button>
                                <button
                                  onClick={() => setMemberToKick(member)}
                                  className="w-full px-4 py-2 text-left text-sm font-heading text-red-600 hover:bg-red-500 hover:text-white rounded-base border-2 border-transparent hover:border-border transition-all"
                                >
                                  Kick from Group
                                </button>
                              </div>
                            </PopoverContent>
                          </Popover>
                        ) : (
                          <div key={member.id} className="p-3 bg-[var(--foreground)] border-2 border-border rounded-base hover:translate-x-1 transition-transform">
                            <div className="flex items-center gap-3">
                              <Avatar className="h-10 w-10">
                                <AvatarImage src={`/api/avatar/${member.id}`} alt={member.firstName} />
                                <AvatarFallback className="bg-main text-[var(--background)] font-heading text-sm">
                                  {member.firstName.charAt(0)}{member.lastName.charAt(0)}
                                </AvatarFallback>
                              </Avatar>
                              <div className="flex-1">
                                <p className="font-heading text-sm text-[var(--text)]">{member.firstName} {member.lastName}</p>
                                <p className="text-xs font-base text-[var(--text-secondary)]">{member.email}</p>
                              </div>
                            </div>
                          </div>
                        )
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : selectedChat && selectedChat.chatType === 'private' ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-center">
                <p className="text-[var(--text)]/40 font-heading text-xl mb-2">Private Chat</p>
                <p className="text-[var(--text-secondary)] font-base text-sm">This is a 1-on-1 conversation</p>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-center h-full">
              <div className="text-center">
                <p className="text-[var(--text)]/40 font-heading text-xl mb-2">No Chat Selected</p>
                <p className="text-[var(--text-secondary)] font-base text-sm">Choose a chat to see details</p>
              </div>
            </div>
          )}
              </div>
            </Panel>
          </PanelGroup>
        </Panel>
            </PanelGroup>
          </div>
        </SidebarInset>
      </SidebarProvider>

      {selectedChat && selectedChat.chatType === 'group' && (
        <Dialog
          open={isCreatePostDialogOpen}
          onOpenChange={(open) => {
            setIsCreatePostDialogOpen(open);
            if (!open) {
              setNewPostContent('');
              setNewPostImage(null);
              setNewPostImagePreview(null);
            }
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create a group post</DialogTitle>
              <DialogDescription>
                Share an update with members of "{selectedChat.title}".
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleCreateGroupPost} className="space-y-3">
              <textarea
                value={newPostContent}
                onChange={(e) => setNewPostContent(e.target.value)}
                placeholder="Write a caption..."
                className="w-full px-3 py-2 bg-background text-[var(--text)] border-2 border-border rounded-base font-base text-sm resize-none"
                rows={4}
              />

              <div className="space-y-2">
                <label className="block text-xs font-base text-[var(--text-secondary)]">
                  Image (optional)
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null;
                    setNewPostImage(file);
                    if (file) {
                      const previewUrl = URL.createObjectURL(file);
                      setNewPostImagePreview(previewUrl);
                    } else {
                      setNewPostImagePreview(null);
                    }
                  }}
                  className="text-xs text-[var(--text-secondary)]"
                />
              </div>

              {newPostImagePreview && (
                <div className="mt-3 relative w-full max-h-64 border-2 border-border rounded-base overflow-hidden shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
                  <img
                    src={newPostImagePreview}
                    alt="Post preview"
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setNewPostImage(null);
                      setNewPostImagePreview(null);
                    }}
                    className="absolute top-2 right-2 bg-red-500 text-[var(--text)] px-3 py-1 rounded-base font-heading text-xs border-2 border-border shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-[1px_1px_0px_0px_rgba(0,0,0,1)] transition-all"
                  >
                    ✕
                  </button>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsCreatePostDialogOpen(false);
                    setNewPostContent('');
                    setNewPostImage(null);
                    setNewPostImagePreview(null);
                  }}
                  className="px-4 py-1.5 bg-secondary text-[var(--text)] border-2 border-border rounded-base font-heading text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-main text-[var(--background)] border-2 border-border rounded-base font-heading text-xs"
                >
                  Post
                </button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}

      {/* Events Dialog */}
      <Dialog open={isEventsSheetOpen} onOpenChange={setIsEventsSheetOpen}>
        <DialogContent className="max-w-[600px] max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-heading text-2xl text-[var(--text)]">Group Events</DialogTitle>
          </DialogHeader>

          {/* Create Event Button */}
          <div className="mt-6">
            {!isCreateEventOpen ? (
              <button
                onClick={() => setIsCreateEventOpen(true)}
                className="w-full px-4 py-3 bg-main text-[var(--background)] border-2 border-border rounded-base font-heading hover:translate-x-1 hover:translate-y-1 transition-transform shadow-[3px_3px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none"
              >
                + Create Event
              </button>
            ) : (
              <form onSubmit={handleCreateEvent} className="space-y-4 p-4 rounded-base bg-[var(--foreground)] border-2 border-border">
                <h3 className="font-heading text-lg text-[var(--text)]">New Event</h3>

                <div>
                  <label className="block text-sm font-base text-[var(--text)] mb-2">Title *</label>
                  <input
                    type="text"
                    value={newEventTitle}
                    onChange={(e) => setNewEventTitle(e.target.value)}
                    placeholder="Event title"
                    className="w-full px-3 py-2 bg-background border-2 border-border rounded-base text-[var(--text)] font-base focus:outline-none focus:ring-2 focus:ring-ring placeholder:text-[var(--text)]/40"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-base text-[var(--text)] mb-2">Description</label>
                  <textarea
                    value={newEventDescription}
                    onChange={(e) => setNewEventDescription(e.target.value)}
                    placeholder="Event description (optional)"
                    rows={3}
                    className="w-full px-3 py-2 bg-background border-2 border-border rounded-base text-[var(--text)] font-base focus:outline-none focus:ring-2 focus:ring-ring resize-none placeholder:text-[var(--text)]/40"
                  />
                </div>

                <div>
                  <label className="block text-sm font-heading text-[var(--text)] mb-2">Date & Time *</label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        variant="noShadow"
                        className="w-full justify-start text-left font-base border-2 rounded-base bg-background px-3 py-2 border-border focus:ring-main"
                      >
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {newEventDate ? format(newEventDate, 'PPP p') : <span>Pick a date and time</span>}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto border-0! p-0" align="start">
                      <Calendar
                        mode="single"
                        selected={newEventDate}
                        onSelect={setNewEventDate}
                        disabled={(date) => date < new Date(new Date().setHours(0, 0, 0, 0))}
                        initialFocus
                      />
                    </PopoverContent>
                  </Popover>
                </div>

                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={creatingEvent}
                    className="flex-1 px-4 py-2 bg-main text-[var(--background)] border-2 border-border rounded-base font-heading hover:translate-x-1 hover:translate-y-1 transition-transform shadow-[3px_3px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
                  >
                    {creatingEvent ? 'Creating...' : 'Create'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsCreateEventOpen(false);
                      setNewEventTitle('');
                      setNewEventDescription('');
                      setNewEventTime('');
                      setNewEventDate(undefined);
                    }}
                    className="px-4 py-2 bg-background border-2 border-border rounded-base font-heading hover:translate-x-1 hover:translate-y-1 transition-transform shadow-[2px_2px_0px_0px_rgba(0,0,0,0.2)] hover:shadow-none"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Loading State */}
          {loadingEvents && (
            <div className="flex justify-center p-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-4 border-border"></div>
            </div>
          )}

          {/* Events List */}
          {!loadingEvents && (
            <div className="mt-6 space-y-4">
              {events.length === 0 ? (
                <p className="text-[var(--text-secondary)] text-center p-4 font-base">No events yet. Create the first one!</p>
              ) : (
                events.map((event) => (
                  <div key={event.id} className="p-4 rounded-base bg-[var(--foreground)] border-2 border-border space-y-3 shadow-[3px_3px_0px_0px_rgba(0,0,0,0.2)]">
                    {/* Event Header */}
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <h3 className="font-heading text-lg text-[var(--text)]">{event.title}</h3>
                        <p className="text-sm font-base text-[var(--text-secondary)] mt-1">
                          {formatEventTime(event.event_time)}
                        </p>
                      </div>
                    </div>

                    {/* Event Description */}
                    {event.description && (
                      <p className="text-sm font-base text-[var(--text-secondary)]">{event.description}</p>
                    )}

                    {/* Response Counts */}
                    <div className="flex gap-3 text-sm font-base text-[var(--text)]/70">
                      <span>
                        ✓ Going: {event.going_count}
                      </span>
                      <span>
                        ✗ Not Going: {event.not_going_count}
                      </span>
                      <span>
                        ? Maybe: {event.maybe_count}
                      </span>
                    </div>

                    {/* RSVP Buttons */}
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleRSVP(event.id, 'going')}
                        className={`flex-1 px-3 py-2 rounded-base border-2 border-border font-heading text-sm transition-all hover:translate-x-0.5 hover:translate-y-0.5 ${
                          event.user_response === 'going'
                            ? 'bg-main text-[var(--background)] shadow-[2px_2px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none'
                            : 'bg-background text-[var(--text)] shadow-[2px_2px_0px_0px_rgba(0,0,0,0.2)] hover:shadow-none hover:bg-main/20'
                        }`}
                      >
                        {event.user_response === 'going' ? '✓ Going' : 'Going'}
                      </button>
                      <button
                        onClick={() => handleRSVP(event.id, 'maybe')}
                        className={`flex-1 px-3 py-2 rounded-base border-2 border-border font-heading text-sm transition-all hover:translate-x-0.5 hover:translate-y-0.5 ${
                          event.user_response === 'maybe'
                            ? 'bg-main text-[var(--background)] shadow-[2px_2px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none'
                            : 'bg-background text-[var(--text)] shadow-[2px_2px_0px_0px_rgba(0,0,0,0.2)] hover:shadow-none hover:bg-main/20'
                        }`}
                      >
                        {event.user_response === 'maybe' ? '? Maybe' : 'Maybe'}
                      </button>
                      <button
                        onClick={() => handleRSVP(event.id, 'not_going')}
                        className={`flex-1 px-3 py-2 rounded-base border-2 border-border font-heading text-sm transition-all hover:translate-x-0.5 hover:translate-y-0.5 ${
                          event.user_response === 'not_going'
                            ? 'bg-main text-[var(--background)] shadow-[2px_2px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none'
                            : 'bg-background text-[var(--text)] shadow-[2px_2px_0px_0px_rgba(0,0,0,0.2)] hover:shadow-none hover:bg-main/20'
                        }`}
                      >
                        {event.user_response === 'not_going' ? '✗ Not Going' : 'Not Going'}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Invite Dialog */}
      <Dialog open={isInviteDialogOpen} onOpenChange={setIsInviteDialogOpen}>
        <DialogContent className="max-w-[500px]">
          <DialogHeader>
            <DialogTitle className="font-heading text-2xl text-[var(--text)]">Invite to Group</DialogTitle>
            <p className="text-sm font-base text-[var(--text-secondary)] mt-2">
              Invite mutual followers to this group. You can only invite users you follow and who follow you back.
            </p>
          </DialogHeader>

          <div>
            {/* Loading State */}
            {loadingInvitable && (
              <div className="flex justify-center p-8">
                <div className="animate-spin rounded-full h-8 w-8 border-b-4 border-border"></div>
              </div>
            )}

            {/* Users List */}
            {!loadingInvitable && (
              <div className="space-y-3">
                {invitableUsers.length === 0 ? (
                  <p className="text-[var(--text-secondary)] text-center p-8 font-base">
                    No mutual followers available to invite.
                  </p>
                ) : (
                  invitableUsers.map((user) => (
                    <div
                      key={user.id}
                      className="flex items-center justify-between p-4 bg-[var(--foreground)] border-2 border-border rounded-base shadow-[3px_3px_0px_0px_rgba(0,0,0,0.2)]"
                    >
                      <div className="flex items-center gap-3">
                        <Avatar className="h-12 w-12">
                          <AvatarImage src={user.avatar} />
                          <AvatarFallback className="bg-main text-[var(--background)] font-heading border-2 border-border">
                            {user.first_name?.[0] || '?'}{user.last_name?.[0] || '?'}
                          </AvatarFallback>
                        </Avatar>
                        <div>
                          <p className="font-heading text-[var(--text)]">
                            {user.first_name || 'Unknown'} {user.last_name || 'User'}
                          </p>
                          <p className="text-sm font-base text-[var(--text-secondary)]">{user.email}</p>
                        </div>
                      </div>
                      <button
                        onClick={() => handleInviteUser(user.id)}
                        disabled={inviting === user.id}
                        className="px-4 py-2 bg-main text-[var(--background)] border-2 border-border rounded-base font-heading hover:translate-x-0.5 hover:translate-y-0.5 transition-transform shadow-[3px_3px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
                      >
                        {inviting === user.id ? 'Inviting...' : 'Invite'}
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Join Requests Dialog */}
      <Dialog open={showRequestsDialog} onOpenChange={setShowRequestsDialog}>
        <DialogContent className="max-w-[600px] max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-heading text-2xl text-[var(--text)]">Join Requests</DialogTitle>
            <DialogDescription className="text-sm font-base text-[var(--text-secondary)] mt-2">
              Manage pending requests to join this group.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-6">
            {/* Loading State */}
            {loadingRequests && (
              <div className="flex justify-center p-8">
                <div className="animate-spin rounded-full h-8 w-8 border-b-4 border-border"></div>
              </div>
            )}

            {/* Requests List */}
            {!loadingRequests && (
              <div className="space-y-4">
                {joinRequests.length === 0 ? (
                  <p className="text-[var(--text-secondary)] text-center p-8 font-base">
                    No pending join requests.
                  </p>
                ) : (
                  joinRequests.map((request) => (
                    <div
                      key={request.id}
                      className="p-4 bg-[var(--foreground)] border-2 border-border rounded-base shadow-[3px_3px_0px_0px_rgba(0,0,0,0.2)]"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3 flex-1">
                          <Avatar className="h-12 w-12">
                            <AvatarFallback className="bg-main text-[var(--background)] font-heading border-2 border-border">
                              U
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <p className="font-heading text-[var(--text)]">
                              User ID: {request.user_id}
                            </p>
                            <p className="text-sm font-base text-[var(--text-secondary)]">
                              {new Date(request.created_at).toLocaleDateString()}
                            </p>
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <button
                            onClick={() => handleAcceptRequest(request.id)}
                            className="px-4 py-2 bg-main text-[var(--background)] border-2 border-border rounded-base font-heading hover:translate-x-0.5 hover:translate-y-0.5 transition-transform shadow-[3px_3px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none"
                          >
                            Accept
                          </button>
                          <button
                            onClick={() => handleDeclineRequest(request.id)}
                            className="px-4 py-2 bg-[var(--foreground)] text-[var(--text)] border-2 border-border rounded-base font-heading hover:translate-x-0.5 hover:translate-y-0.5 transition-transform shadow-[3px_3px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none"
                          >
                            Decline
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* View Events Dialog */}
      <Dialog open={isViewEventsDialogOpen} onOpenChange={setIsViewEventsDialogOpen}>
        <DialogContent className="max-w-[700px] max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-heading text-2xl text-[var(--text)]">Group Events</DialogTitle>
            <DialogDescription className="text-sm font-base text-[var(--text-secondary)] mt-2">
              View and respond to upcoming group events.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-6">
            {/* Loading State */}
            {loadingEvents && (
              <div className="flex justify-center p-8">
                <div className="animate-spin rounded-full h-8 w-8 border-b-4 border-border"></div>
              </div>
            )}

            {/* Events List */}
            {!loadingEvents && (
              <div className="space-y-4">
                {events.length === 0 ? (
                  <p className="text-[var(--text-secondary)] text-center p-8 font-base">
                    No events yet. Create the first one!
                  </p>
                ) : (
                  events.map((event) => (
                    <div key={event.id} className="p-4 rounded-base bg-[var(--foreground)] border-2 border-border space-y-3 shadow-[3px_3px_0px_0px_rgba(0,0,0,0.2)]">
                      {/* Event Header */}
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <h3 className="font-heading text-lg text-[var(--text)]">{event.title}</h3>
                          <p className="text-sm font-base text-[var(--text-secondary)] mt-1">
                            {formatEventTime(event.event_time)}
                          </p>
                        </div>
                      </div>

                      {/* Event Description */}
                      {event.description && (
                        <p className="text-sm font-base text-[var(--text-secondary)]">{event.description}</p>
                      )}

                      {/* Response Counts */}
                      <div className="flex gap-3 text-sm font-base text-[var(--text)]/70">
                        <span>
                          ✓ Going: {event.going_count}
                        </span>
                        <span>
                          ✗ Not Going: {event.not_going_count}
                        </span>
                        <span>
                          ? Maybe: {event.maybe_count}
                        </span>
                      </div>

                      {/* RSVP Buttons */}
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleRSVP(event.id, 'going')}
                          className={`flex-1 px-3 py-2 rounded-base border-2 border-border font-heading text-sm transition-all hover:translate-x-0.5 hover:translate-y-0.5 ${
                            event.user_response === 'going'
                              ? 'bg-main text-[var(--background)] shadow-[2px_2px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none'
                              : 'bg-background text-[var(--text)] shadow-[2px_2px_0px_0px_rgba(0,0,0,0.2)] hover:shadow-none hover:bg-main/20'
                          }`}
                        >
                          {event.user_response === 'going' ? '✓ Going' : 'Going'}
                        </button>
                        <button
                          onClick={() => handleRSVP(event.id, 'maybe')}
                          className={`flex-1 px-3 py-2 rounded-base border-2 border-border font-heading text-sm transition-all hover:translate-x-0.5 hover:translate-y-0.5 ${
                            event.user_response === 'maybe'
                              ? 'bg-main text-[var(--background)] shadow-[2px_2px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none'
                              : 'bg-background text-[var(--text)] shadow-[2px_2px_0px_0px_rgba(0,0,0,0.2)] hover:shadow-none hover:bg-main/20'
                          }`}
                        >
                          {event.user_response === 'maybe' ? '? Maybe' : 'Maybe'}
                        </button>
                        <button
                          onClick={() => handleRSVP(event.id, 'not_going')}
                          className={`flex-1 px-3 py-2 rounded-base border-2 border-border font-heading text-sm transition-all hover:translate-x-0.5 hover:translate-y-0.5 ${
                            event.user_response === 'not_going'
                              ? 'bg-main text-[var(--background)] shadow-[2px_2px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none'
                              : 'bg-background text-[var(--text)] shadow-[2px_2px_0px_0px_rgba(0,0,0,0.2)] hover:shadow-none hover:bg-main/20'
                          }`}
                        >
                          {event.user_response === 'not_going' ? '✗ Not Going' : 'Not Going'}
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Kick Member AlertDialog */}
      <AlertDialog open={memberToKick !== null} onOpenChange={(open) => !open && setMemberToKick(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Kick Member</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to kick {memberToKick?.firstName} {memberToKick?.lastName} from this group? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (!selectedChatId || !memberToKick) return;
                try {
                  await kickMember(selectedChatId, memberToKick.id);
                  toast.success('Member kicked successfully');
                  loadGroupMembers(selectedChatId);
                  setMemberToKick(null);
                } catch (err) {
                  console.error('Failed to kick member:', err);
                  toast.error('Failed to kick member');
                }
              }}
            >
              Kick Member
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Group AlertDialog */}
      <AlertDialog open={showDeleteGroupDialog} onOpenChange={setShowDeleteGroupDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Group</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this group? This action cannot be undone. All messages, events, and members will be permanently removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (!selectedChatId) return;
                try {
                  await deleteGroup(selectedChatId);
                  toast.success('Group deleted successfully');
                  setShowDeleteGroupDialog(false);
                  router.push('/');
                } catch (err) {
                  console.error('Failed to delete group:', err);
                  toast.error('Failed to delete group');
                }
              }}
            >
              Delete Group
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Leave Group AlertDialog */}
      <AlertDialog open={showLeaveGroupDialog} onOpenChange={setShowLeaveGroupDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Leave Group</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to leave this group? You will need to request to join again if you want to rejoin.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (!selectedChatId) return;
                try {
                  await leaveGroup(selectedChatId);
                  toast.success('Left group successfully');
                  setShowLeaveGroupDialog(false);
                  router.push('/');
                } catch (err) {
                  console.error('Failed to leave group:', err);
                  toast.error('Failed to leave group');
                }
              }}
            >
              Leave Group
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ProtectedRoute>
  );
}

// Helper function to format timestamp
function formatTime(timestamp: string): string {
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
}

// Helper function to format message timestamp
function formatMessageTime(timestamp: string): string {
  const date = new Date(timestamp);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);

  // For very recent messages, show relative time
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;

  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  // For older messages, show actual time
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const messageDate = new Date(date);
  messageDate.setHours(0, 0, 0, 0);

  if (messageDate.getTime() === today.getTime()) {
    // Today - show time
    return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
  } else if (messageDate.getTime() === today.getTime() - 86400000) {
    // Yesterday
    return 'Yesterday ' + date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
  } else {
    // Older - show date
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
}

// Helper function to format event time
function formatEventTime(timestamp: string): string {
  const date = new Date(timestamp);
  const now = new Date();

  // Get dates without time for comparison
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const eventDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  // Format time
  const timeStr = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });

  // Determine date label
  if (eventDate.getTime() === today.getTime()) {
    return `Today at ${timeStr}`;
  } else if (eventDate.getTime() === tomorrow.getTime()) {
    return `Tomorrow at ${timeStr}`;
  } else if (date.getTime() > now.getTime() && date.getTime() < now.getTime() + 7 * 24 * 60 * 60 * 1000) {
    // Within next 7 days - show day name
    const dayName = date.toLocaleDateString('en-US', { weekday: 'long' });
    return `${dayName} at ${timeStr}`;
  } else {
    // Show full date
    const dateStr = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    return `${dateStr} at ${timeStr}`;
  }
}