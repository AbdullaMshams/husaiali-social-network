// API Service for Chat Management
const API_BASE = 'http://localhost:8082/api';

export interface ChatGroup {
  id: number;
  title: string;
  cover_image: string;
  logo_image: string;
  last_message: string;
  last_message_time: string;
  last_sender_id: number;
  member_count: number;
  created_at: string;
  owner_id: number;
}

export interface ChatsResponse {
  success: boolean;
  chats: ChatGroup[];
}

export interface Message {
  message_id: number;
  from: number;
  to: number;
  content: string;
  timestamp: string;
  seen: boolean;
}

export interface MessagesResponse {
  success: boolean;
  messages: Message[];
}

export interface SendMessageResponse {
  success: boolean;
  message_id: number;
  timestamp: string;
}

export interface GroupMember {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  nickname?: string;
}

export interface GroupMembersResponse {
  success: boolean;
  members: GroupMember[];
}

export interface PrivateChat {
  user_id: number;
  first_name: string;
  last_name: string;
  nickname?: string;
  avatar_path?: string;
  last_message: string;
  last_message_time: string;
  last_sender_id: number;
  unread_count: number;
}

export interface PrivateChatsResponse {
  success: boolean;
  private_chats: PrivateChat[];
}

export interface PrivateMessage {
  id: number;
  sender_id: number;
  receiver_id: number;
  content: string;
  is_read: boolean;
  created_at: string;
}

export interface PrivateMessagesResponse {
  success: boolean;
  messages: PrivateMessage[];
}

// Helper for requests with session cookies
async function fetchWithAuth(url: string, options: RequestInit = {}) {
  const response = await fetch(url, {
    ...options,
    credentials: "include", // Important for cookies
  });
  
  if (!response.ok) {
    const text = await response.text();
    throw new Error(text || `Request failed: ${response.status}`);
  }

  // Some endpoints may return an empty body (204 or empty 200). Safely handle that.
  const text = await response.text();
  if (!text) {
    // Return an empty object to callers who expect JSON
    return {} as any;
  }

  try {
    return JSON.parse(text);
  } catch (err) {
    // If JSON parsing fails, throw a helpful error including the raw body
    throw new Error(`Failed to parse JSON response: ${err} - body: ${text}`);
  }
}

// Get user's chats (groups with last messages)
export async function getUserChats(): Promise<ChatGroup[]> {
  const data: ChatsResponse = await fetchWithAuth(`${API_BASE}/chats`);
  return data.chats || [];
}

// Get messages for a specific group
export async function getGroupMessages(groupId: number): Promise<Message[]> {
  const data: MessagesResponse = await fetchWithAuth(
    `${API_BASE}/groups/${groupId}/messages`
  );
  return data.messages || [];
}

// Send a message to a group
export async function sendGroupMessage(
  groupId: number,
  content: string
): Promise<SendMessageResponse> {
  return await fetchWithAuth(`${API_BASE}/groups/${groupId}/messages`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ content }),
  });
}

// Get members of a specific group
export async function getGroupMembers(groupId: number): Promise<GroupMember[]> {
  const data: GroupMembersResponse = await fetchWithAuth(
    `${API_BASE}/groups/${groupId}/members`
  );
  return data.members || [];
}

// Get user's private chats
export async function getPrivateChats(): Promise<PrivateChat[]> {
  const data: PrivateChatsResponse = await fetchWithAuth(`${API_BASE}/chats/private`);
  return data.private_chats || [];
}

// Get private messages with a specific user
export async function getPrivateMessages(userId: number): Promise<PrivateMessage[]> {
  const data: PrivateMessagesResponse = await fetchWithAuth(
    `${API_BASE}/private-messages/${userId}`
  );
  return data.messages || [];
}

// Send a private message to a user
export async function sendPrivateMessage(
  userId: number,
  content: string
): Promise<{ success: boolean; message: PrivateMessage }> {
  return await fetchWithAuth(`${API_BASE}/private-messages/${userId}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ content }),
  });
}