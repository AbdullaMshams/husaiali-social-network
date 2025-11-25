// API Service for Chat Management
const API_BASE = 'http://localhost:8082/api';

export interface ChatGroup {
  id: number;
  title: string;
  cover_image: string;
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
}

export interface GroupMembersResponse {
  success: boolean;
  members: GroupMember[];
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

  return response.json();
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