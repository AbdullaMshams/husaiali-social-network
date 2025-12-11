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

// Group post types
export interface GroupPost {
  id: number;
  group_id: number;
  user_id: number;
  content: string;
  image_path?: string;
  created_at: string;
  likes_count: number;
  viewer_reaction?: string;
}

export interface GroupPostComment {
  id: number;
  group_post_id: number;
  user_id: number;
  content: string;
  created_at: string;
  author_first_name: string;
  author_last_name: string;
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

// =========================
// Group posts
// =========================

// Create a new post in a group
export async function createGroupPost(
  groupId: number,
  content: string,
  image?: File
): Promise<GroupPost> {
  const formData = new FormData();
  formData.append('content', content);
  if (image) {
    formData.append('image', image);
  }

  return fetchWithAuth(`${API_BASE}/groups/${groupId}/posts`, {
    method: 'POST',
    body: formData,
  });
}

// List posts for a group
export async function getGroupPosts(
  groupId: number,
  limit = 20,
  offset = 0
): Promise<GroupPost[]> {
  return fetchWithAuth(
    `${API_BASE}/groups/${groupId}/posts?limit=${limit}&offset=${offset}`
  );
}

// React (like/unlike) to a group post
export async function reactToGroupPost(
  groupId: number,
  postId: number,
  reaction: string
): Promise<GroupPost> {
  return fetchWithAuth(
    `${API_BASE}/groups/${groupId}/posts/${postId}/reactions`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reaction }),
    }
  );
}

// Add a comment to a group post
export async function addGroupPostComment(
  groupId: number,
  postId: number,
  content: string
): Promise<GroupPostComment> {
  return fetchWithAuth(
    `${API_BASE}/groups/${groupId}/posts/${postId}/comments`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content }),
    }
  );
}

// List comments for a group post
export async function getGroupPostComments(
  groupId: number,
  postId: number,
  limit = 20,
  offset = 0
): Promise<GroupPostComment[]> {
  return fetchWithAuth(
    `${API_BASE}/groups/${groupId}/posts/${postId}/comments?limit=${limit}&offset=${offset}`
  );
}
