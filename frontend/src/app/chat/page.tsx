'use client';

// Disable static prerendering for this page to allow useSearchParams without a Suspense boundary.
export const dynamic = 'force-dynamic';

import { Suspense, useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';

interface Message {
  id: string;
  user_id: number;
  username: string;
  content: string;
  timestamp: string;
  type: 'message' | 'system';
}

// Shape of history messages returned by backend on room join
type RawHistoryMessage = {
  message_id?: number | string;
  from: number;
  content: string;
  timestamp: string;
};

function ChatContent() {
  const searchParams = useSearchParams();
  const groupId = searchParams.get('group_id');
  const groupName = searchParams.get('group_name') || 'Chat Room';

  // Load current user from localStorage (set on groups page)
  const currentUserId = (() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('currentUserId');
      return saved ? parseInt(saved) : 1;
    }
    return 1;
  })();

  const [messages, setMessages] = useState<Message[]>([]);
  const [inputMessage, setInputMessage] = useState('');
  const [ws, setWs] = useState<WebSocket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom when new messages arrive
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // WebSocket connection
  useEffect(() => {
    if (!groupId) return;

    console.log(`🔄 Connecting to WebSocket as User ${currentUserId}...`);

    // Connect to WebSocket
    const websocket = new WebSocket('ws://localhost:8082/ws');

    websocket.onopen = () => {
      console.log(`✅ WebSocket connected as User ${currentUserId}`);
      setIsConnected(true);

      // Join the group room using correct message type
      const joinMessage = {
        type: 'join_room',
        room: `group_${groupId}`,
      };
      websocket.send(JSON.stringify(joinMessage));

      // Add system message
      setMessages(prev => [...prev, {
        id: Date.now().toString(),
        user_id: 0,
        username: 'System',
        content: `Connected to ${groupName}`,
        timestamp: new Date().toISOString(),
        type: 'system',
      }]);
    };

    websocket.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        console.log('Received WebSocket message:', data);

        if (data.type === 'chat_message') {
          // Backend sends chat messages with this type
          setMessages(prev => [...prev, {
            id: data.message_id?.toString() || Date.now().toString(),
            user_id: data.from, // Backend uses 'from' field
            username: `User ${data.from}`,
            content: data.content,
            timestamp: data.timestamp || new Date().toISOString(),
            type: 'message',
          }]);
        } else if (data.type === 'typing_indicator') {
          // Backend sends typing_indicator, not typing
          if (data.from !== currentUserId) {
            setIsTyping(true);
            setTimeout(() => setIsTyping(false), 3000);
          }
        } else if (data.type === 'history') {
          // Backend sends message history when joining room
          console.log('Received chat history:', data);
          if (data.messages && Array.isArray(data.messages)) {
            const historyMessages = data.messages.map((msg: RawHistoryMessage) => ({
              id: (msg.message_id !== undefined ? String(msg.message_id) : Date.now().toString()),
              user_id: msg.from,
              username: `User ${msg.from}`,
              content: msg.content,
              timestamp: msg.timestamp,
              type: 'message' as const,
            }));
            console.log(`Adding ${historyMessages.length} history messages to chat`);
            setMessages(prev => {
              // Remove the "Connected to..." system message before adding history
              const filteredPrev = prev.filter(m => m.type !== 'system');
              return [...historyMessages, ...filteredPrev];
            });
          }
        }
      } catch (err) {
        console.error('Error parsing message:', err);
      }
    };

    websocket.onerror = (error) => {
      console.error('WebSocket error:', error);
      setMessages(prev => [...prev, {
        id: Date.now().toString(),
        user_id: 0,
        username: 'System',
        content: 'Connection error occurred',
        timestamp: new Date().toISOString(),
        type: 'system',
      }]);
    };

    websocket.onclose = () => {
      console.log('WebSocket disconnected');
      setIsConnected(false);
      setMessages(prev => [...prev, {
        id: Date.now().toString(),
        user_id: 0,
        username: 'System',
        content: 'Disconnected from chat',
        timestamp: new Date().toISOString(),
        type: 'system',
      }]);
    };

    setWs(websocket);

    // Cleanup on unmount
    return () => {
      console.log(`🔌 Disconnecting WebSocket for User ${currentUserId}`);
      if (websocket.readyState === WebSocket.OPEN) {
        // Leave the room before closing
        websocket.send(JSON.stringify({
          type: 'leave_room',
          room: `group_${groupId}`,
        }));
        websocket.close();
      }
    };
  }, [groupId, groupName, currentUserId]); // Include currentUserId for lint rule; reconnect if it changes

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputMessage.trim() || !ws || ws.readyState !== WebSocket.OPEN) return;

    const message = {
      type: 'chat_message',
      room: `group_${groupId}`,
      content: inputMessage,
    };

    console.log('Sending message:', message);
    ws.send(JSON.stringify(message));
    setInputMessage('');
  };

  const handleTyping = () => {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({
        type: 'typing',
        room: `group_${groupId}`,
        is_typing: true,
      }));
    }
  };

  const formatTime = (timestamp: string) => {
    try {
      const date = new Date(timestamp);
      return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  };

  if (!groupId) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100">
        <div className="bg-white p-8 rounded-lg shadow-lg text-center">
          <h1 className="text-2xl font-bold text-red-600 mb-4">No Group Selected</h1>
          <p className="text-gray-600 mb-6">Please select a group to join the chat.</p>
          <Link href="/groups" className="bg-blue-500 text-white px-6 py-2 rounded hover:bg-blue-600">
            Go to Groups
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100 flex flex-col">
      {/* Header */}
      <div className="bg-blue-600 text-white p-4 shadow-lg">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link href="/groups" className="hover:bg-blue-700 px-3 py-2 rounded transition">
              ← Back to Groups
            </Link>
            <div>
              <h1 className="text-2xl font-bold">{groupName}</h1>
              <p className="text-sm opacity-90">
                {isConnected ? (
                  <span className="flex items-center gap-2">
                    <span className="w-2 h-2 bg-green-400 rounded-full animate-pulse"></span>
                    Connected
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    <span className="w-2 h-2 bg-red-400 rounded-full"></span>
                    Disconnected
                  </span>
                )}
              </p>
            </div>
          </div>

          {/* Current User Display */}
          <div className="bg-blue-700 px-4 py-2 rounded-lg">
            <span className="text-sm font-semibold">👤 User {currentUserId}</span>
          </div>
        </div>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-hidden flex flex-col max-w-4xl w-full mx-auto bg-white shadow-lg">
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {messages.length === 0 ? (
            <div className="text-center text-gray-500 mt-10">
              <p className="text-lg">No messages yet</p>
              <p className="text-sm">Be the first to say something!</p>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.type === 'system' ? 'justify-center' : msg.user_id === currentUserId ? 'justify-end' : 'justify-start'}`}
              >
                {msg.type === 'system' ? (
                  // System message
                  <div className="bg-gray-200 text-gray-600 px-4 py-2 rounded-full text-sm">
                    {msg.content}
                  </div>
                ) : (
                  // User message
                  <div className={`max-w-xs lg:max-w-md ${msg.user_id === currentUserId ? 'text-right' : 'text-left'}`}>
                    <div className="flex items-baseline gap-2 mb-1">
                      <span className={`text-xs font-semibold ${msg.user_id === currentUserId ? 'text-blue-600' : 'text-gray-600'}`}>
                        {msg.user_id === currentUserId ? 'You' : msg.username}
                      </span>
                      <span className="text-xs text-gray-400">{formatTime(msg.timestamp)}</span>
                    </div>
                    <div
                      className={`inline-block px-4 py-2 rounded-2xl ${
                        msg.user_id === currentUserId
                          ? 'bg-blue-500 text-white rounded-br-none'
                          : 'bg-gray-200 text-gray-900 rounded-bl-none'
                      }`}
                    >
                      {msg.content}
                    </div>
                  </div>
                )}
              </div>
            ))
          )}

          {/* Typing Indicator */}
          {isTyping && (
            <div className="flex justify-start">
              <div className="bg-gray-200 text-gray-600 px-4 py-2 rounded-2xl rounded-bl-none text-sm">
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce"></span>
                  <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0.1s' }}></span>
                  <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0.2s' }}></span>
                </span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Message Input */}
        <div className="border-t border-gray-200 p-4 bg-gray-50">
          <form onSubmit={handleSendMessage} className="flex gap-2">
            <input
              type="text"
              value={inputMessage}
              onChange={(e) => {
                setInputMessage(e.target.value);
                handleTyping();
              }}
              placeholder="Type a message..."
              className="flex-1 px-4 py-3 border border-gray-300 rounded-full focus:outline-none focus:ring-2 focus:ring-blue-500 text-gray-900"
              disabled={!isConnected}
            />
            <button
              type="submit"
              disabled={!isConnected || !inputMessage.trim()}
              className="bg-blue-500 text-white px-6 py-3 rounded-full hover:bg-blue-600 disabled:bg-gray-300 disabled:cursor-not-allowed font-semibold"
            >
              Send
            </button>
          </form>
          {!isConnected && (
            <p className="text-center text-red-500 text-sm mt-2">
              Disconnected - trying to reconnect...
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ChatPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center">Loading chat…</div>}>
      <ChatContent />
    </Suspense>
  );
}
