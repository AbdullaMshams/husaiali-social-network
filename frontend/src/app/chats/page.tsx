'use client';

import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import { getUserChats, getGroupMembers, getPrivateChats, type ChatGroup, type Message, type GroupMember, type PrivateChat } from '@/services/chatService';
import { getGroupEvents, createEvent, respondToEvent, deleteEvent, type Event } from '@/services/eventService';
import { getMutualFollowers, inviteToGroup, getGroupRequests, acceptJoinRequest, declineJoinRequest, type User, type JoinRequest } from '@/services/groupService';
import { getSessionUser, type SessionUser } from '@/lib/api/auth';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { PanelGroup, Panel, PanelResizeHandle } from 'react-resizable-panels';
import ProtectedRoute from '@/components/ProtectedRoute';

// Combined chat type for unified display
type CombinedChat = (ChatGroup & { chatType: 'group' }) | (PrivateChat & { chatType: 'private', id: number, title: string });

export default function ChatsPage() {
  const searchParams = useSearchParams();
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
  const [ws, setWs] = useState<WebSocket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const currentRoomRef = useRef<string | null>(null);
  const [groupMembers, setGroupMembers] = useState<GroupMember[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(false);

  // Events state
  const [isEventsSheetOpen, setIsEventsSheetOpen] = useState(false);
  const [events, setEvents] = useState<Event[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [isCreateEventOpen, setIsCreateEventOpen] = useState(false);
  const [newEventTitle, setNewEventTitle] = useState('');
  const [newEventDescription, setNewEventDescription] = useState('');
  const [newEventTime, setNewEventTime] = useState('');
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

  // WebSocket connection
  useEffect(() => {
    console.log('🔄 Connecting to WebSocket...');
    const websocket = new WebSocket('ws://localhost:8082/ws');

    websocket.onopen = () => {
      console.log('✅ WebSocket connected');
      setIsConnected(true);
      setWs(websocket);
    };

    websocket.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        console.log('📨 Received WebSocket message:', data);

        if (data.type === 'chat_message') {
          // New message received - add to messages if in the same room
          // The backend sends the room name in the data, so we can just check if we're in that room
          const newMsg: Message = {
            message_id: data.MessageID || data.message_id,
            from: data.from,
            to: data.to,
            content: data.content,
            timestamp: data.TimeStamp || data.timestamp,
            seen: false,
          };

          // Add to messages if we're in the same room (works for both group and private)
          setMessages(prev => [...prev, newMsg]);
          setLoadingMessages(false);

          // Always reload chats list to update order and last message
          loadChats();
        } else if (data.type === 'history') {
          // Chat history received when joining room
          console.log('📜 Received chat history:', data.messages?.length || 0, 'messages');
          if (data.messages && Array.isArray(data.messages)) {
            const historyMessages: Message[] = data.messages.map((msg: any) => ({
              message_id: msg.MessageID || msg.message_id,
              from: msg.From || msg.from,
              to: msg.To || msg.to,
              content: msg.Content || msg.content,
              timestamp: msg.TimeStamp || msg.timestamp,
              seen: false,
            }));
            setMessages(historyMessages);
          }
          setLoadingMessages(false);
        }
      } catch (err) {
        console.error('Error parsing WebSocket message:', err);
      }
    };

    websocket.onclose = () => {
      console.log('❌ WebSocket disconnected');
      setIsConnected(false);
    };

    websocket.onerror = (error) => {
      console.error('WebSocket error:', error);
    };

    setWs(websocket);

    return () => {
      console.log('🔌 Closing WebSocket connection');
      websocket.close();
    };
  }, []);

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

  // Load group members and events when GROUP chat is selected (not for private chats)
  useEffect(() => {
    if (selectedChatId && selectedChatType === 'group') {
      loadGroupMembers(selectedChatId);
      loadGroupEvents(selectedChatId);
    }
  }, [selectedChatId, selectedChatType]);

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

      // Join all rooms for real-time notifications
      if (ws && isConnected) {
        groupData.forEach(chat => {
          const joinMessage = {
            type: 'join_room',
            room: `group_${chat.id}`,
          };
          console.log('🚪 Joining group room:', `group_${chat.id}`);
          ws.send(JSON.stringify(joinMessage));
        });

        // Join private chat rooms
        privateData.forEach(chat => {
          const currentUserId = currentUser?.id || 0;
          const room = `private_${Math.min(currentUserId, chat.user_id)}_${Math.max(currentUserId, chat.user_id)}`;
          const joinMessage = {
            type: 'join_room',
            room: room,
          };
          console.log('🚪 Joining private room:', room);
          ws.send(JSON.stringify(joinMessage));
        });
      }
    } catch (err) {
      setError('Failed to load chats');
      console.error('Load chats error:', err);
    } finally {
      setLoading(false);
    }
  };

  // Update current room and load messages when selecting a chat
  useEffect(() => {
    if (!ws || !isConnected) return;

    if (selectedChatId && selectedChatType) {
      let roomName: string;

      if (selectedChatType === 'group') {
        roomName = `group_${selectedChatId}`;
      } else {
        // Private chat: room format is private_{lower_id}_{higher_id}
        const currentUserId = currentUser?.id || 0;
        const user1 = Math.min(currentUserId, selectedChatId);
        const user2 = Math.max(currentUserId, selectedChatId);
        roomName = `private_${user1}_${user2}`;
      }

      currentRoomRef.current = roomName;

      // Request chat history for this room
      const joinMessage = {
        type: 'join_room',
        room: roomName,
      };
      console.log('📜 Requesting history for room:', roomName);
      ws.send(JSON.stringify(joinMessage));

      // Clear messages, they will be loaded from WebSocket history
      setMessages([]);
      setLoadingMessages(true);

      // Set a timeout to stop loading if no history comes
      setTimeout(() => {
        setLoadingMessages(false);
      }, 2000);
    } else {
      currentRoomRef.current = null;
      setMessages([]);
    }
  }, [selectedChatId, selectedChatType, ws, isConnected, currentUser]);

  // Scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedChatId || !newMessage.trim() || sending || !ws || !isConnected) return;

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
      ws.send(JSON.stringify(message));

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
    if (!selectedChatId || !newEventTitle.trim() || !newEventTime) return;

    try {
      setCreatingEvent(true);
      await createEvent(selectedChatId, newEventTitle, newEventDescription, newEventTime);

      // Reset form
      setNewEventTitle('');
      setNewEventDescription('');
      setNewEventTime('');
      setIsCreateEventOpen(false);

      // Reload events
      await loadGroupEvents(selectedChatId);
    } catch (err) {
      console.error('Failed to create event:', err);
      alert('Failed to create event');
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
      alert('Invitation sent successfully!');
      // Remove the invited user from the list
      setInvitableUsers(prev => prev.filter(user => user.id !== userId));
    } catch (err) {
      console.error('Failed to invite user:', err);
      alert('Failed to send invitation');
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
      alert('Failed to load join requests');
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
      alert('Request accepted!');
    } catch (err) {
      console.error('Failed to accept request:', err);
      alert('Failed to accept request');
    }
  };

  // Decline a join request
  const handleDeclineRequest = async (requestId: number) => {
    try {
      await declineJoinRequest(requestId);
      setJoinRequests(prev => prev.filter(req => req.id !== requestId));
      alert('Request declined');
    } catch (err) {
      console.error('Failed to decline request:', err);
      alert('Failed to decline request');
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
      <div className="h-screen overflow-hidden bg-background">
      {/* Three-Panel Resizable Layout */}
      <PanelGroup direction="horizontal" className="h-full">

        {/* LEFT PANEL - Chat List + Messages (Side by Side) */}
        <Panel defaultSize={60}>
          <PanelGroup direction="horizontal">
            {/* Groups List */}
            <Panel defaultSize={35}>
              <div className="h-full border-r-2 border-border bg-background flex flex-col overflow-hidden">
                <div className="p-4">
                  <div className="flex items-center justify-between">
                    <h1 className="text-2xl font-heading text-foreground">Chats</h1>
                    <div className="flex items-center gap-2">
                      <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500' : 'bg-red-500'}`}></div>
                      <span className="text-xs font-base text-foreground/60">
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
                    ? 'bg-background text-foreground border-2 border-border shadow-[2px_2px_0px_0px_rgba(0,0,0,0.3)]'
                    : 'bg-transparent text-main-foreground hover:bg-main-foreground/10'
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
                    ? 'bg-background text-foreground border-2 border-border shadow-[2px_2px_0px_0px_rgba(0,0,0,0.3)]'
                    : 'bg-transparent text-main-foreground hover:bg-main-foreground/10'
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
                    ? 'bg-background text-foreground border-2 border-border shadow-[2px_2px_0px_0px_rgba(0,0,0,0.3)]'
                    : 'bg-transparent text-main-foreground hover:bg-main-foreground/10'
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
              <p className="text-foreground/60 mt-2 font-base text-sm">Loading chats...</p>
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
                      <p className="text-foreground/60 text-center p-4 font-base">
                        {activeTab === 'groups' ? 'No groups yet' : activeTab === 'private' ? 'No private chats yet' : 'No chats yet'}
                      </p>
                    ) : (
                      filteredChats.map(chat => (
                        <div key={chat.id} className="px-4 py-2">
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
                                ? 'bg-main text-main-foreground translate-x-1 translate-y-1 shadow-none'
                                : 'bg-background hover:translate-x-1 hover:translate-y-1 shadow-[3px_3px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none'
                              }
                            `}
                          >
                            {/* Group Avatar */}
                            <div className="w-12 h-12 rounded-base border-2 border-border/50 overflow-hidden flex-shrink-0">
                              {chat.cover_image ? (
                                <img
                                  src={`http://localhost:8082${chat.cover_image}`}
                                  alt={chat.title}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <div className="w-full h-full bg-gradient-to-br from-cyan-400 to-blue-500 flex items-center justify-center">
                                  <span className="text-white font-heading text-lg">
                                    {chat.title.charAt(0).toUpperCase()}
                                  </span>
                                </div>
                              )}
                            </div>

                            {/* Chat Info */}
                            <div className="flex-1 min-w-0 text-left">
                              <h3 className={`font-heading text-sm truncate ${
                                selectedChatId === chat.id ? 'text-main-foreground' : 'text-foreground'
                              }`}>
                                {chat.title}
                              </h3>
                              <p className={`text-xs font-base truncate ${
                                selectedChatId === chat.id ? 'text-main-foreground/80' : 'text-foreground/60'
                              }`}>
                                {chat.last_message || 'No messages yet'}
                              </p>
                            </div>

                            {/* Time */}
                            {chat.last_message_time && (
                              <div className={`text-xs font-base ${
                                selectedChatId === chat.id ? 'text-main-foreground/70' : 'text-foreground/40'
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
            <Panel defaultSize={65}>
              <div className="h-full flex flex-col bg-background">
                {selectedChat && (
                  <>
                    {/* Messages Header */}
                    <div className="p-4 border-b-2 border-border bg-secondary-background flex-shrink-0">
                      <h2 className="font-heading text-lg text-foreground">{selectedChat.title}</h2>
                      {selectedChat.chatType === 'group' && (
                        <p className="text-xs font-base text-foreground/60">{selectedChat.member_count} members</p>
                      )}
                      {selectedChat.chatType === 'private' && (
                        <p className="text-xs font-base text-foreground/60">Private conversation</p>
                      )}
                    </div>

                    {/* Messages Area */}
                    <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {loadingMessages ? (
                  <div className="flex justify-center items-center h-full">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-border"></div>
                  </div>
                ) : messages.length === 0 ? (
                  <div className="flex items-center justify-center h-full">
                    <p className="text-foreground/60 font-base text-sm">No messages yet. Start the conversation!</p>
                  </div>
                ) : (
                  messages.map((msg, index) => (
                    <div
                      key={msg.message_id || index}
                      className={`flex ${msg.from === currentUser?.id ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[70%] p-3 rounded-base border-2 border-border ${
                          msg.from === currentUser?.id
                            ? 'bg-main text-main-foreground'
                            : 'bg-secondary-background text-foreground'
                        }`}
                      >
                        <p className="font-base text-sm break-words">{msg.content}</p>
                        <p className={`text-xs mt-1 ${
                          msg.from === currentUser?.id ? 'text-main-foreground/70' : 'text-foreground/60'
                        }`}>
                          {formatMessageTime(msg.timestamp)}
                        </p>
                      </div>
                    </div>
                  ))
                )}
                      <div ref={messagesEndRef} />
                    </div>

                    {/* Message Input - Fixed at bottom */}
                    <form onSubmit={handleSendMessage} className="p-4 border-t-2 border-border bg-secondary-background flex-shrink-0">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={newMessage}
                          onChange={(e) => setNewMessage(e.target.value)}
                          placeholder="Type a message..."
                          className="flex-1 px-4 py-3 bg-background text-foreground border-2 border-border rounded-base font-base focus:outline-none focus:ring-2 focus:ring-ring"
                          disabled={!isConnected || sending}
                        />
                        <button
                          type="submit"
                          disabled={!isConnected || sending || !newMessage.trim()}
                          className="px-6 py-3 bg-main text-main-foreground border-2 border-border rounded-base font-heading hover:translate-x-1 hover:translate-y-1 transition-transform shadow-[3px_3px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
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
                      <p className="text-foreground/40 font-heading text-xl mb-2">No Chat Selected</p>
                      <p className="text-foreground/60 font-base text-sm">Select a group to start chatting</p>
                    </div>
                  </div>
                )}
              </div>
            </Panel>
          </PanelGroup>
        </Panel>

        <PanelResizeHandle className="w-2 bg-border hover:bg-border/80 transition-colors" />

        {/* RIGHT PANELS Container */}
        <Panel defaultSize={40}>
          <PanelGroup direction="vertical">
            {/* TOP RIGHT PANEL - Chat Info */}
            <Panel defaultSize={50}>
              <div className="h-full border-b-2 border-border overflow-y-auto bg-background p-6">
          {selectedChat && selectedChat.chatType === 'group' ? (
            <div className="space-y-6">
              {/* Group Header */}
              <div>
                <h2 className="text-3xl font-heading text-foreground mb-2">{selectedChat.title}</h2>
                <p className="text-sm font-base text-foreground/60">
                  Created {new Date(selectedChat.created_at).toLocaleDateString()}
                </p>
              </div>

              {/* Stats Grid */}
              <div className="grid grid-cols-2 gap-4">
                <div className="p-4 bg-main border-2 border-border rounded-base">
                  <div className="text-2xl font-heading text-main-foreground">{messages.length}</div>
                  <div className="text-sm font-base text-main-foreground/80">Messages</div>
                </div>
                <div className="p-4 bg-accent border-2 border-border rounded-base">
                  <div className="text-2xl font-heading text-accent-foreground">{events.length}</div>
                  <div className="text-sm font-base text-accent-foreground/80">Events</div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="space-y-3">
                <button
                  onClick={() => {
                    setIsEventsSheetOpen(true);
                    if (selectedChatId) loadGroupEvents(selectedChatId);
                  }}
                  className="w-full px-4 py-3 bg-main text-main-foreground border-2 border-border rounded-base font-heading hover:translate-x-1 hover:translate-y-1 transition-transform shadow-[3px_3px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none"
                >
                  + Create Event
                </button>
                <button
                  onClick={() => {
                    setIsInviteDialogOpen(true);
                    loadInvitableUsers();
                  }}
                  className="w-full px-4 py-3 bg-accent text-accent-foreground border-2 border-border rounded-base font-heading hover:translate-x-1 hover:translate-y-1 transition-transform shadow-[3px_3px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none"
                >
                  Invite Members
                </button>
                {currentUser && selectedChat.owner_id === currentUser.id && (
                  <button
                    onClick={() => {
                      setShowRequestsDialog(true);
                      loadJoinRequests(selectedChatId);
                    }}
                    className="w-full px-4 py-3 bg-secondary text-secondary-foreground border-2 border-border rounded-base font-heading hover:translate-x-1 hover:translate-y-1 transition-transform shadow-[3px_3px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none"
                  >
                    View Join Requests
                  </button>
                )}
              </div>
            </div>
          ) : selectedChat && selectedChat.chatType === 'private' ? (
            <div className="space-y-6">
              {/* Private Chat Header */}
              <div>
                <h2 className="text-3xl font-heading text-foreground mb-2">{selectedChat.title}</h2>
                <p className="text-sm font-base text-foreground/60">Private conversation</p>
              </div>

              {/* Stats */}
              <div className="p-4 bg-main border-2 border-border rounded-base">
                <div className="text-2xl font-heading text-main-foreground">{messages.length}</div>
                <div className="text-sm font-base text-main-foreground/80">Messages</div>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-center h-full">
              <div className="text-center">
                <p className="text-foreground/40 font-heading text-xl mb-2">No Chat Selected</p>
                <p className="text-foreground/60 font-base text-sm">Choose a chat to see details</p>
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
                  <h3 className="text-2xl font-heading text-foreground">Members</h3>
                  <span className="px-3 py-1 bg-main text-main-foreground border-2 border-border rounded-base font-heading text-sm">
                    {selectedChat.member_count}
                  </span>
                </div>
              </div>

              {/* Admin Section */}
              <div>
                <p className="text-xs font-base text-foreground/60 uppercase mb-2">Admin</p>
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
                            <AvatarFallback className="bg-accent text-accent-foreground font-heading">
                              {groupMembers.find(m => m.id === selectedChat.owner_id)?.firstName.charAt(0)}
                              {groupMembers.find(m => m.id === selectedChat.owner_id)?.lastName.charAt(0)}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <p className="font-heading text-foreground">
                              {groupMembers.find(m => m.id === selectedChat.owner_id)?.firstName}{' '}
                              {groupMembers.find(m => m.id === selectedChat.owner_id)?.lastName}
                            </p>
                            <p className="text-sm font-base text-foreground/60">Group Creator</p>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="p-3 bg-accent/20 border-2 border-border rounded-base">
                        <p className="text-sm font-base text-foreground/60">Loading admin...</p>
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Members List (excluding admin) */}
              <div>
                <p className="text-xs font-base text-foreground/60 uppercase mb-2">Members</p>
                {loadingMembers ? (
                  <div className="flex justify-center p-8">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-4 border-border"></div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {groupMembers.filter(m => m.id !== selectedChat.owner_id).length === 0 ? (
                      <p className="text-foreground/60 text-center p-4 font-base text-sm">No other members yet</p>
                    ) : (
                      groupMembers.filter(m => m.id !== selectedChat.owner_id).map((member) => (
                        <div key={member.id} className="p-3 bg-secondary-background border-2 border-border rounded-base hover:translate-x-1 transition-transform">
                          <div className="flex items-center gap-3">
                            <Avatar className="h-10 w-10">
                              <AvatarImage src={`/api/avatar/${member.id}`} alt={member.firstName} />
                              <AvatarFallback className="bg-main text-main-foreground font-heading text-sm">
                                {member.firstName.charAt(0)}{member.lastName.charAt(0)}
                              </AvatarFallback>
                            </Avatar>
                            <div className="flex-1">
                              <p className="font-heading text-sm text-foreground">{member.firstName} {member.lastName}</p>
                              <p className="text-xs font-base text-foreground/60">{member.email}</p>
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : selectedChat && selectedChat.chatType === 'private' ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-center">
                <p className="text-foreground/40 font-heading text-xl mb-2">Private Chat</p>
                <p className="text-foreground/60 font-base text-sm">This is a 1-on-1 conversation</p>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-center h-full">
              <div className="text-center">
                <p className="text-foreground/40 font-heading text-xl mb-2">No Chat Selected</p>
                <p className="text-foreground/60 font-base text-sm">Choose a chat to see details</p>
              </div>
            </div>
          )}
              </div>
            </Panel>
          </PanelGroup>
        </Panel>
      </PanelGroup>

      {/* Events Dialog */}
      <Dialog open={isEventsSheetOpen} onOpenChange={setIsEventsSheetOpen}>
        <DialogContent className="sm:max-w-[600px] max-h-[80vh] overflow-y-auto bg-background rounded-base p-6">
          <DialogHeader>
            <DialogTitle className="font-heading text-2xl text-foreground">Group Events</DialogTitle>
          </DialogHeader>

          {/* Create Event Button */}
          <div className="mt-6">
            {!isCreateEventOpen ? (
              <button
                onClick={() => setIsCreateEventOpen(true)}
                className="w-full px-4 py-3 bg-main text-main-foreground border-2 border-border rounded-base font-heading hover:translate-x-1 hover:translate-y-1 transition-transform shadow-[3px_3px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none"
              >
                + Create Event
              </button>
            ) : (
              <form onSubmit={handleCreateEvent} className="space-y-4 p-4 rounded-base bg-secondary-background border-2 border-border">
                <h3 className="font-heading text-lg text-foreground">New Event</h3>

                <div>
                  <label className="block text-sm font-base text-foreground mb-2">Title *</label>
                  <input
                    type="text"
                    value={newEventTitle}
                    onChange={(e) => setNewEventTitle(e.target.value)}
                    placeholder="Event title"
                    className="w-full px-3 py-2 bg-background border-2 border-border rounded-base text-foreground font-base focus:outline-none focus:ring-2 focus:ring-ring"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-base text-foreground mb-2">Description</label>
                  <textarea
                    value={newEventDescription}
                    onChange={(e) => setNewEventDescription(e.target.value)}
                    placeholder="Event description (optional)"
                    rows={3}
                    className="w-full px-3 py-2 bg-background border-2 border-border rounded-base text-foreground font-base focus:outline-none focus:ring-2 focus:ring-ring resize-none"
                  />
                </div>

                <div>
                  <label className="block text-sm font-base text-foreground mb-2">Date & Time *</label>
                  <input
                    type="datetime-local"
                    value={newEventTime}
                    onChange={(e) => setNewEventTime(e.target.value)}
                    className="w-full px-3 py-2 bg-background border-2 border-border rounded-base text-foreground font-base focus:outline-none focus:ring-2 focus:ring-ring"
                    required
                  />
                </div>

                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={creatingEvent}
                    className="flex-1 px-4 py-2 bg-main text-main-foreground border-2 border-border rounded-base font-heading hover:translate-x-1 hover:translate-y-1 transition-transform shadow-[3px_3px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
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
                <p className="text-foreground/60 text-center p-4 font-base">No events yet. Create the first one!</p>
              ) : (
                events.map((event) => (
                  <div key={event.id} className="p-4 rounded-base bg-secondary-background border-2 border-border space-y-3 shadow-[3px_3px_0px_0px_rgba(0,0,0,0.2)]">
                    {/* Event Header */}
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <h3 className="font-heading text-lg text-foreground">{event.title}</h3>
                        <p className="text-sm font-base text-foreground/60 mt-1">
                          {formatEventTime(event.event_time)}
                        </p>
                      </div>
                    </div>

                    {/* Event Description */}
                    {event.description && (
                      <p className="text-sm font-base text-foreground/80">{event.description}</p>
                    )}

                    {/* Response Counts */}
                    <div className="flex gap-3 text-sm font-base">
                      <span className="text-green-600">
                        ✓ Going: {event.going_count}
                      </span>
                      <span className="text-red-600">
                        ✗ Not Going: {event.not_going_count}
                      </span>
                      <span className="text-yellow-600">
                        ? Maybe: {event.maybe_count}
                      </span>
                    </div>

                    {/* RSVP Buttons */}
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleRSVP(event.id, 'going')}
                        className={`flex-1 px-3 py-2 rounded-base border-2 border-border font-heading text-sm transition-all hover:translate-x-0.5 hover:translate-y-0.5 ${
                          event.user_response === 'going'
                            ? 'bg-green-500 text-white shadow-[2px_2px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none'
                            : 'bg-background text-foreground shadow-[2px_2px_0px_0px_rgba(0,0,0,0.2)] hover:shadow-none hover:bg-green-100'
                        }`}
                      >
                        {event.user_response === 'going' ? '✓ Going' : 'Going'}
                      </button>
                      <button
                        onClick={() => handleRSVP(event.id, 'maybe')}
                        className={`flex-1 px-3 py-2 rounded-base border-2 border-border font-heading text-sm transition-all hover:translate-x-0.5 hover:translate-y-0.5 ${
                          event.user_response === 'maybe'
                            ? 'bg-yellow-500 text-white shadow-[2px_2px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none'
                            : 'bg-background text-foreground shadow-[2px_2px_0px_0px_rgba(0,0,0,0.2)] hover:shadow-none hover:bg-yellow-100'
                        }`}
                      >
                        {event.user_response === 'maybe' ? '? Maybe' : 'Maybe'}
                      </button>
                      <button
                        onClick={() => handleRSVP(event.id, 'not_going')}
                        className={`flex-1 px-3 py-2 rounded-base border-2 border-border font-heading text-sm transition-all hover:translate-x-0.5 hover:translate-y-0.5 ${
                          event.user_response === 'not_going'
                            ? 'bg-red-500 text-white shadow-[2px_2px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none'
                            : 'bg-background text-foreground shadow-[2px_2px_0px_0px_rgba(0,0,0,0.2)] hover:shadow-none hover:bg-red-100'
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
        <DialogContent className="sm:max-w-[500px] bg-background rounded-base p-0">
          <DialogHeader className="p-6 pb-4">
            <DialogTitle className="font-heading text-2xl text-foreground">Invite to Group</DialogTitle>
            <p className="text-sm font-base text-foreground/60 mt-2">
              Invite mutual followers to this group. You can only invite users you follow and who follow you back.
            </p>
          </DialogHeader>

          <div className="px-6 pb-6">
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
                  <p className="text-foreground/60 text-center p-8 font-base">
                    No mutual followers available to invite.
                  </p>
                ) : (
                  invitableUsers.map((user) => (
                    <div
                      key={user.id}
                      className="flex items-center justify-between p-4 bg-secondary-background border-2 border-border rounded-base shadow-[3px_3px_0px_0px_rgba(0,0,0,0.2)]"
                    >
                      <div className="flex items-center gap-3">
                        <Avatar className="h-12 w-12">
                          <AvatarImage src={user.avatar} />
                          <AvatarFallback className="bg-main text-main-foreground font-heading border-2 border-border">
                            {user.first_name?.[0] || '?'}{user.last_name?.[0] || '?'}
                          </AvatarFallback>
                        </Avatar>
                        <div>
                          <p className="font-heading text-foreground">
                            {user.first_name || 'Unknown'} {user.last_name || 'User'}
                          </p>
                          <p className="text-sm font-base text-foreground/60">{user.email}</p>
                        </div>
                      </div>
                      <button
                        onClick={() => handleInviteUser(user.id)}
                        disabled={inviting === user.id}
                        className="px-4 py-2 bg-main text-main-foreground border-2 border-border rounded-base font-heading hover:translate-x-0.5 hover:translate-y-0.5 transition-transform shadow-[3px_3px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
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
        <DialogContent className="sm:max-w-[600px] max-h-[80vh] overflow-y-auto bg-background rounded-base p-6">
          <DialogHeader>
            <DialogTitle className="font-heading text-2xl text-foreground">Join Requests</DialogTitle>
            <DialogDescription className="text-sm font-base text-foreground/60 mt-2">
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
                  <p className="text-foreground/60 text-center p-8 font-base">
                    No pending join requests.
                  </p>
                ) : (
                  joinRequests.map((request) => (
                    <div
                      key={request.id}
                      className="p-4 bg-secondary-background border-2 border-border rounded-base shadow-[3px_3px_0px_0px_rgba(0,0,0,0.2)]"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3 flex-1">
                          <Avatar className="h-12 w-12">
                            <AvatarFallback className="bg-main text-main-foreground font-heading border-2 border-border">
                              U
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <p className="font-heading text-foreground">
                              User ID: {request.user_id}
                            </p>
                            <p className="text-sm font-base text-foreground/60">
                              {new Date(request.created_at).toLocaleDateString()}
                            </p>
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <button
                            onClick={() => handleAcceptRequest(request.id)}
                            className="px-4 py-2 bg-green-500 text-white border-2 border-border rounded-base font-heading hover:translate-x-0.5 hover:translate-y-0.5 transition-transform shadow-[3px_3px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none"
                          >
                            Accept
                          </button>
                          <button
                            onClick={() => handleDeclineRequest(request.id)}
                            className="px-4 py-2 bg-red-500 text-white border-2 border-border rounded-base font-heading hover:translate-x-0.5 hover:translate-y-0.5 transition-transform shadow-[3px_3px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none"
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
    </div>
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