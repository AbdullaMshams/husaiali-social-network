'use client';

import { useState, useEffect, useRef } from 'react';
import { getUserChats, getGroupMembers, type ChatGroup, type Message, type GroupMember } from '@/services/chatService';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

export default function ChatsPage() {
  const [chats, setChats] = useState<ChatGroup[]>([]);
  const [selectedChatId, setSelectedChatId] = useState<number | null>(null);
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
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [groupMembers, setGroupMembers] = useState<GroupMember[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(false);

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
          const messageGroupRoom = `group_${data.to}`;
          if (currentRoomRef.current === messageGroupRoom) {
            const newMsg: Message = {
              message_id: data.MessageID || data.message_id,
              from: data.from,
              to: data.to,
              content: data.content,
              timestamp: data.TimeStamp || data.timestamp,
              seen: false,
            };
            setMessages(prev => [...prev, newMsg]);
            setLoadingMessages(false);
          }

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

  const loadChats = async () => {
    try {
      setLoading(true);
      const data = await getUserChats();
      setChats(data);

      // Join all group rooms for real-time notifications
      if (ws && isConnected) {
        data.forEach(chat => {
          const joinMessage = {
            type: 'join_room',
            room: `group_${chat.id}`,
          };
          console.log('🚪 Joining room for notifications:', `group_${chat.id}`);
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

    if (selectedChatId) {
      const roomName = `group_${selectedChatId}`;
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
  }, [selectedChatId, ws, isConnected]);

  // Scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedChatId || !newMessage.trim() || sending || !ws || !isConnected) return;

    try {
      setSending(true);

      // Send via WebSocket instead of HTTP
      const message = {
        type: 'chat_message',
        room: `group_${selectedChatId}`,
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

  // Get the selected chat object
  const selectedChat = chats.find(chat => chat.id === selectedChatId);

  return (
    <div className="min-h-screen bg-background">
      {/* Two-Panel Layout using CSS Grid */}
      <div className="h-screen grid grid-cols-[350px_1fr]">
        
        {/* LEFT PANEL - Chat List */}
        <div className="border-r-4 border-border overflow-y-auto bg-background">
          <div className="p-4 border-b-4 border-border">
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
            <div>
              {chats.length === 0 ? (
                <p className="text-foreground/60 text-center p-4 font-base">No chats yet</p>
              ) : (
                chats.map(chat => (
                  <div
                    key={chat.id}
                    onClick={() => setSelectedChatId(chat.id)}
                    className={`
                      flex items-center gap-3 p-4
                      cursor-pointer transition-colors
                      border-t-4 border-border
                      ${selectedChatId === chat.id
                        ? 'bg-main text-main-foreground'
                        : 'bg-background hover:bg-secondary-background'
                      }
                    `}
                  >
                    {/* Group Avatar */}
                    <div className="w-12 h-12 rounded-base border-4 border-border overflow-hidden flex-shrink-0">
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
                    <div className="flex-1 min-w-0">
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
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* RIGHT PANEL - Chat View */}
        <div className="flex flex-col bg-background">
          {selectedChat ? (
            <>
              {/* Chat Header */}
              <div className="p-4 border-b-4 border-border">
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-heading text-foreground">{selectedChat.title}</h2>
                  <button
                    onClick={() => {
                      setIsSheetOpen(true);
                      if (selectedChatId) loadGroupMembers(selectedChatId);
                    }}
                    className="px-4 py-2 bg-background border-4 border-border rounded-base font-heading hover:translate-x-1 transition-transform"
                  >
                    Members
                  </button>
                </div>
              </div>

              {/* Messages Area */}
              <div className="flex-1 p-4 overflow-y-auto">
                {loadingMessages ? (
                  <div className="flex items-center justify-center h-full">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-4 border-border"></div>
                  </div>
                ) : messages.length === 0 ? (
                  <div className="flex items-center justify-center h-full">
                    <p className="text-foreground/60 font-base text-center">
                      No messages yet. Be the first to send a message!
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {messages.map((message) => (
                      <div
                        key={message.message_id}
                        className="flex flex-col gap-1"
                      >
                        <div className="flex items-baseline gap-2">
                          <span className="font-heading text-sm text-foreground">
                            User {message.from}
                          </span>
                          <span className="text-xs text-foreground/40 font-base">
                            {formatMessageTime(message.timestamp)}
                          </span>
                        </div>
                        <div className="bg-secondary-background border-2 border-border rounded-base p-3 max-w-[70%]">
                          <p className="text-foreground font-base text-sm whitespace-pre-wrap break-words">
                            {message.content}
                          </p>
                        </div>
                      </div>
                    ))}
                    <div ref={messagesEndRef} />
                  </div>
                )}
              </div>

              {/* Message Input */}
              <div className="p-4 border-t-4 border-border">
                <form onSubmit={handleSendMessage} className="flex gap-2">
                  <input
                    type="text"
                    placeholder={isConnected ? "Type a message..." : "Connecting..."}
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    className="flex-1 px-4 py-3 bg-background border-4 border-border rounded-base text-foreground font-base focus:ring-2 focus:ring-ring outline-none"
                    disabled={sending || !isConnected}
                  />
                  <button
                    type="submit"
                    disabled={sending || !newMessage.trim() || !isConnected}
                    className="px-6 py-3 bg-main text-main-foreground border-4 border-border rounded-base font-heading hover:translate-x-1 hover:translate-y-1 transition-transform disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {!isConnected ? 'Offline' : sending ? 'Sending...' : 'Send'}
                  </button>
                </form>
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center">
              <div className="text-center">
                <p className="text-foreground/40 font-heading text-xl mb-2">Select a chat</p>
                <p className="text-foreground/60 font-base text-sm">Choose a group from the left to start messaging</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Members Sheet */}
      <Sheet open={isSheetOpen} onOpenChange={setIsSheetOpen}>
        <SheetContent side="right" className="w-[400px]">
          <SheetHeader>
            <SheetTitle className="font-heading text-2xl">Group Members</SheetTitle>
          </SheetHeader>

          {loadingMembers && (
            <div className="flex justify-center p-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-4 border-border"></div>
            </div>
          )}

          {!loadingMembers && (
            <div className="mt-6 space-y-3">
              {groupMembers.map((member) => (
                <div key={member.id} className="flex items-center justify-between p-3 border-4 border-border rounded-base bg-background">
                  <div className="flex items-center gap-3">
                    <Avatar>
                      <AvatarImage src={`/api/avatar/${member.id}`} alt={member.firstName} />
                      <AvatarFallback className="bg-gradient-to-br from-cyan-400 to-blue-500 text-white font-heading">
                        {member.firstName.charAt(0)}{member.lastName.charAt(0)}
                      </AvatarFallback>
                    </Avatar>

                    <div>
                      <p className="font-heading text-foreground">{member.firstName} {member.lastName}</p>
                      <p className="text-sm text-foreground/60 font-base">{member.email}</p>
                    </div>
                  </div>

                  <button
                    onClick={() => window.location.href = `/profile/${member.id}`}
                    className="px-3 py-1 bg-main text-main-foreground border-2 border-border rounded-base font-base text-sm hover:translate-x-1 transition-transform"
                  >
                    Profile
                  </button>
                </div>
              ))}
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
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