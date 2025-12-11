// API Service for Group Management
const API_BASE = 'http://localhost:8082/api';

export interface Group {
  id: number;
  owner_id: number;
  title: string;
  description: string;
  created_at: string;
  member_count: number;
  cover_image: string;
  logo_image: string;
}

export interface GroupMember {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  nickname?: string;
}

export interface GroupDetails {
  group: Group;
  members: GroupMember[] | null;
}

export interface JoinRequest {
  id: number;
  group_id: number;
  user_id: number;
  status: string;
  created_at: string;
}

export interface Invitation {
  id: number;
  group_id: number;
  inviter_id: number;
  invitee_id: number;
  status: string;
  created_at: string;
  group_title: string;
}

export interface User {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
  date_of_birth?: string;
  avatar?: string;
  nickname?: string;
  about_me?: string;
}

// ✅ Helper for requests with session cookies
async function fetchWithAuth(url: string, options: RequestInit = {}) {
  const response = await fetch(url, {
    ...options,
    credentials: "include", // ✅ CRITICAL FOR AUTH
  });

  if (!response.ok) {
    const text = await response.text();
    // Try to parse JSON error message
    try {
      const errorData = JSON.parse(text);
      throw new Error(errorData.error || text || `Request failed: ${response.status}`);
    } catch (e) {
      // If JSON parsing fails, throw the text as-is
      if (e instanceof SyntaxError) {
        throw new Error(text || `Request failed: ${response.status}`);
      }
      throw e;
    }
  }

  return response.json();
}

// Get all groups
export async function getAllGroups(): Promise<Group[]> {
  return fetchWithAuth(`${API_BASE}/groups`);
}

// Create a new group
export async function createGroup(title: string, description: string, coverImage?: File, logoImage?: File) {
  const formData = new FormData();
  formData.append('title', title);
  formData.append('description', description);
  if (coverImage) {
    formData.append('cover_image', coverImage);
  }
  if (logoImage) {
    formData.append('logo_image', logoImage);
  }

  return fetchWithAuth(`${API_BASE}/groups/create`, {
    method: 'POST',
    // Don't set Content-Type header - browser will set it automatically with boundary
    body: formData,
  });
}

// Get group details
export async function getGroupDetails(groupId: number) {
  return fetchWithAuth(`${API_BASE}/groups/details?id=${groupId}`);
}

// Request to join a group
export async function requestJoinGroup(groupId: number) {
  return fetchWithAuth(`${API_BASE}/groups/join-request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ group_id: groupId }),
  });
}

// Get join requests (owner only)
export async function getGroupRequests(groupId: number): Promise<JoinRequest[]> {
  const data = await fetchWithAuth(`${API_BASE}/groups/requests?group_id=${groupId}`);
  return data.requests || [];
}

// Accept join request
export async function acceptJoinRequest(requestId: number) {
  return fetchWithAuth(`${API_BASE}/groups/requests/accept`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ request_id: requestId }),
  });
}

// Decline join request
export async function declineJoinRequest(requestId: number) {
  return fetchWithAuth(`${API_BASE}/groups/requests/decline`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ request_id: requestId }),
  });
}

// Invite user to group
export async function inviteToGroup(groupId: number, userId: number) {
  const result = await fetchWithAuth(`${API_BASE}/groups/invite`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ group_id: groupId, user_id: userId }),
  });

  // Try to send a real-time WS notification to the invitee (non-blocking)
  try {
    const ws = new WebSocket('ws://localhost:8082/ws');
    ws.onopen = () => {
      ws.send(JSON.stringify({
        type: 'group_invitation',
        to: userId,
        group_id: groupId,
      }));
      ws.close();
    };
  } catch (err) {
    console.warn('Could not send real-time group invitation notification:', err);
  }

  return result;
}

// Get user invitations
export async function getUserInvitations(): Promise<Invitation[]> {
  const data = await fetchWithAuth(`${API_BASE}/groups/invitations`);
  return data.invitations || [];
}

// Accept invitation
export async function acceptInvitation(invitationId: number) {
  return fetchWithAuth(`${API_BASE}/groups/invitations/accept`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ invitation_id: invitationId }),
  });
}

// Decline invitation
export async function declineInvitation(invitationId: number) {
  return fetchWithAuth(`${API_BASE}/groups/invitations/decline`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ invitation_id: invitationId }),
  });
}

// Get users that the current user is following
export async function getFollowing(userId: number): Promise<User[]> {
  return await fetchWithAuth(`${API_BASE}/users/${userId}/following`);
}

// Get users that follow the current user
export async function getFollowers(userId: number): Promise<User[]> {
  return await fetchWithAuth(`${API_BASE}/users/${userId}/followers`);
}

// Get mutual followers (users I follow AND who follow me back)
export async function getMutualFollowers(userId: number): Promise<User[]> {
  const [following, followers] = await Promise.all([
    getFollowing(userId),
    getFollowers(userId)
  ]);

  // Find users who appear in both lists (mutual followers)
  const followerIds = new Set(followers.map(user => user.id));
  const mutualFollowers = following.filter(user => followerIds.has(user.id));

  return mutualFollowers;
}

// Delete a group (owner only)
export async function deleteGroup(groupId: number) {
  return fetchWithAuth(`${API_BASE}/groups/${groupId}`, {
    method: 'DELETE',
  });
}

// Leave a group (member only)
export async function leaveGroup(groupId: number) {
  return fetchWithAuth(`${API_BASE}/groups/${groupId}/leave`, {
    method: 'POST',
  });
}

// Kick a member from group (owner only)
export async function kickMember(groupId: number, userId: number) {
  return fetchWithAuth(`${API_BASE}/groups/${groupId}/kick`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ user_id: userId }),
  });
}
