// API Service for Group Management
const API_BASE = 'http://localhost:8082/api';

export interface Group {
  id: number;
  owner_id: number;
  title: string;
  description: string;
  created_at: string;
}

export interface GroupMember {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
}

export interface GroupDetails {
  group: Group;
  members: GroupMember[];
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

// Get all groups
export async function getAllGroups(): Promise<Group[]> {
  const response = await fetch(`${API_BASE}/groups`);
  if (!response.ok) throw new Error('Failed to fetch groups');
  return response.json();
}

// Create a new group
export async function createGroup(title: string, description: string): Promise<{ success: boolean; group_id: number }> {
  const response = await fetch(`${API_BASE}/groups/create`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, description }),
  });
  if (!response.ok) throw new Error('Failed to create group');
  return response.json();
}

// Get group details with members
export async function getGroupDetails(groupId: number): Promise<GroupDetails> {
  const response = await fetch(`${API_BASE}/groups/details?id=${groupId}`);
  if (!response.ok) throw new Error('Failed to fetch group details');
  return response.json();
}

// Request to join a group
export async function requestJoinGroup(groupId: number): Promise<{ success: boolean; message: string }> {
  const response = await fetch(`${API_BASE}/groups/join-request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ group_id: groupId }),
  });
  if (!response.ok) throw new Error('Failed to send join request');
  return response.json();
}

// Get join requests for a group (owner only)
export async function getGroupRequests(groupId: number): Promise<JoinRequest[]> {
  const response = await fetch(`${API_BASE}/groups/requests?group_id=${groupId}`);
  if (!response.ok) throw new Error('Failed to fetch join requests');
  const data = await response.json();
  return data.requests || [];
}

// Accept join request
export async function acceptJoinRequest(requestId: number): Promise<{ success: boolean }> {
  const response = await fetch(`${API_BASE}/groups/requests/accept`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ request_id: requestId }),
  });
  if (!response.ok) throw new Error('Failed to accept request');
  return response.json();
}

// Decline join request
export async function declineJoinRequest(requestId: number): Promise<{ success: boolean }> {
  const response = await fetch(`${API_BASE}/groups/requests/decline`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ request_id: requestId }),
  });
  if (!response.ok) throw new Error('Failed to decline request');
  return response.json();
}

// Invite user to group
export async function inviteToGroup(groupId: number, userId: number): Promise<{ success: boolean }> {
  const response = await fetch(`${API_BASE}/groups/invite`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ group_id: groupId, user_id: userId }),
  });
  if (!response.ok) throw new Error('Failed to send invitation');
  return response.json();
}

// Get user invitations
export async function getUserInvitations(): Promise<Invitation[]> {
  const response = await fetch(`${API_BASE}/groups/invitations`);
  if (!response.ok) throw new Error('Failed to fetch invitations');
  const data = await response.json();
  return data.invitations || [];
}

// Accept invitation
export async function acceptInvitation(invitationId: number): Promise<{ success: boolean }> {
  const response = await fetch(`${API_BASE}/groups/invitations/accept`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ invitation_id: invitationId }),
  });
  if (!response.ok) throw new Error('Failed to accept invitation');
  return response.json();
}

// Decline invitation
export async function declineInvitation(invitationId: number): Promise<{ success: boolean }> {
  const response = await fetch(`${API_BASE}/groups/invitations/decline`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ invitation_id: invitationId }),
  });
  if (!response.ok) throw new Error('Failed to decline invitation');
  return response.json();
}
