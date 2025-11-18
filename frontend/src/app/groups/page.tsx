'use client';

import { useState, useEffect } from 'react';
import * as groupService from '@/services/groupService';
import type { Group, GroupDetails, JoinRequest, Invitation } from '@/services/groupService';
import { useAuth } from '@/context/AuthContext';

export default function GroupsPage() {
  // Load current user from localStorage (read-only)

const { user } = useAuth();
const currentUserId = user?.id;

  // const [groups, setGroups] = useState<Group[]>([]);
  const [groups, setGroups] = useState<Group[] | null>(null);

  const [selectedGroup, setSelectedGroup] = useState<GroupDetails | null>(null);
  const [joinRequests, setJoinRequests] = useState<JoinRequest[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newGroupTitle, setNewGroupTitle] = useState('');
  const [newGroupDescription, setNewGroupDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Load groups on mount
  useEffect(() => {
    loadGroups();
    loadInvitations();
  }, []);

  const loadGroups = async () => {
    try {
      const data = await groupService.getAllGroups();
      setGroups(data);
    } catch (err) {
      setError('Failed to load groups');
    }
  };

  const loadInvitations = async () => {
    try {
      const data = await groupService.getUserInvitations();
      setInvitations(data.filter(inv => inv.status === 'pending'));
    } catch (err) {
      console.error('Failed to load invitations');
    }
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess('');

    try {
      await groupService.createGroup(newGroupTitle, newGroupDescription);
      setSuccess('Group created successfully!');
      setNewGroupTitle('');
      setNewGroupDescription('');
      setShowCreateForm(false);
      loadGroups();
    } catch (err) {
      setError('Failed to create group');
    } finally {
      setLoading(false);
    }
  };

  const handleViewGroup = async (groupId: number) => {
    setError('');
    try {
      const details = await groupService.getGroupDetails(groupId);
      setSelectedGroup(details);

      // If user is owner, load join requests
      if (details.group.owner_id === currentUserId) {
        try {
          const requests = await groupService.getGroupRequests(groupId);
          setJoinRequests(requests.filter(req => req.status === 'pending'));
        } catch (err) {
          console.error('Failed to load requests');
          setJoinRequests([]);
        }
      } else {
        setJoinRequests([]);
      }
    } catch (err) {
      setError('Failed to load group details');
    }
  };

  const handleJoinGroup = async (groupId: number) => {
    setError('');
    setSuccess('');
    try {
      await groupService.requestJoinGroup(groupId);
      setSuccess('Join request sent!');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('already a member')) {
        setError('You are already a member of this group');
      } else {
        setError('Failed to send join request. You may have already requested to join.');
      }
    }
  };

  const handleAcceptRequest = async (requestId: number) => {
    setError('');
    setSuccess('');
    try {
      await groupService.acceptJoinRequest(requestId);
      setSuccess('Request accepted!');
      if (selectedGroup) handleViewGroup(selectedGroup.group.id);
    } catch (err) {
      setError('Failed to accept request');
    }
  };

  const handleDeclineRequest = async (requestId: number) => {
    setError('');
    setSuccess('');
    try {
      await groupService.declineJoinRequest(requestId);
      setSuccess('Request declined');
      if (selectedGroup) handleViewGroup(selectedGroup.group.id);
    } catch (err) {
      setError('Failed to decline request');
    }
  };

  const handleAcceptInvitation = async (invitationId: number) => {
    setError('');
    setSuccess('');
    try {
      await groupService.acceptInvitation(invitationId);
      setSuccess('Invitation accepted!');
      loadInvitations();
      loadGroups();
    } catch (err) {
      setError('Failed to accept invitation');
    }
  };

  const handleDeclineInvitation = async (invitationId: number) => {
    setError('');
    setSuccess('');
    try {
      await groupService.declineInvitation(invitationId);
      setSuccess('Invitation declined');
      loadInvitations();
    } catch (err) {
      setError('Failed to decline invitation');
    }
  };

  const isOwner = (group: Group) => group.owner_id === currentUserId;
  const isMemberOfSelectedGroup = () => {
    if (!selectedGroup) return false;
    return selectedGroup.members?.some(m => m.id === currentUserId) || false;
  };

  return (
    <div className="min-h-screen bg-gray-100 p-8">
      <div className="max-w-6xl mx-auto">
        {/* Current User Display */}
        <div className="bg-purple-600 text-white rounded-lg p-4 mb-6">
          <h2 className="text-2xl font-bold">👤 Current User: User {currentUserId}</h2>
          <p className="text-sm opacity-90">
            {currentUserId === 1 ? '(Admin/Owner - can create groups)' : '(Regular User - can join groups)'}
          </p>
        </div>

        <h1 className="text-4xl font-bold mb-8 text-gray-900">Group Management</h1>

        {/* Notifications */}
        {error && (
          <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
            {error}
          </div>
        )}
        {success && (
          <div className="bg-green-100 border border-green-400 text-green-700 px-4 py-3 rounded mb-4">
            {success}
          </div>
        )}

        {/* Invitations Section */}
        {invitations.length > 0 && (
          <div className="bg-blue-50 border-2 border-blue-200 rounded-lg p-6 mb-6">
            <h2 className="text-xl font-bold mb-4 text-gray-900">📩 Your Invitations ({invitations.length})</h2>
            <div className="space-y-3">
              {invitations.map(inv => (
                <div key={inv.id} className="bg-white p-4 rounded-lg shadow flex justify-between items-center">
                  <div>
                    <h3 className="font-semibold text-gray-900">{inv.group_title}</h3>
                    <p className="text-sm text-gray-600">Invited on {new Date(inv.created_at).toLocaleDateString()}</p>
                  </div>
                  <div className="space-x-2">
                    <button
                      onClick={() => handleAcceptInvitation(inv.id)}
                      className="bg-green-500 text-white px-4 py-2 rounded hover:bg-green-600"
                    >
                      Accept
                    </button>
                    <button
                      onClick={() => handleDeclineInvitation(inv.id)}
                      className="bg-red-500 text-white px-4 py-2 rounded hover:bg-red-600"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Left Column: Groups List */}
          <div>
            <div className="bg-white rounded-lg shadow p-6 mb-6">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-2xl font-bold text-gray-900">All Groups</h2>
                <button
                  onClick={() => setShowCreateForm(!showCreateForm)}
                  className="bg-blue-500 text-white px-4 py-2 rounded hover:bg-blue-600"
                >
                  {showCreateForm ? 'Cancel' : '+ Create Group'}
                </button>
              </div>

              {/* Create Group Form */}
              {showCreateForm && (
                <form onSubmit={handleCreateGroup} className="mb-6 p-4 bg-gray-50 rounded-lg">
                  <div className="mb-4">
                    <label className="block text-gray-700 font-semibold mb-2">Group Title</label>
                    <input
                      type="text"
                      value={newGroupTitle}
                      onChange={(e) => setNewGroupTitle(e.target.value)}
                      className="w-full px-3 py-2 border rounded text-gray-900"
                      required
                    />
                  </div>
                  <div className="mb-4">
                    <label className="block text-gray-700 font-semibold mb-2">Description</label>
                    <textarea
                      value={newGroupDescription}
                      onChange={(e) => setNewGroupDescription(e.target.value)}
                      className="w-full px-3 py-2 border rounded text-gray-900"
                      rows={3}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="bg-green-500 text-white px-6 py-2 rounded hover:bg-green-600 disabled:bg-gray-400"
                  >
                    {loading ? 'Creating...' : 'Create Group'}
                  </button>
                </form>
              )}

              {/* Groups List */}
              <div className="space-y-3">
                {groups === null ? (
  <p className="text-gray-600">Loading groups...</p>
) : groups.length === 0 ? (
  <p className="text-gray-600">No groups yet. Create one!</p>
) : (
  groups.map(group => (
                    <div
                      key={group.id}
                      className="border-2 border-gray-200 p-4 rounded-lg hover:border-blue-400 cursor-pointer transition relative"
                      onClick={() => handleViewGroup(group.id)}
                    >
                      {/* Owner Badge */}
                      {isOwner(group) && (
                        <span className="absolute top-2 right-2 bg-yellow-400 text-yellow-900 text-xs px-2 py-1 rounded font-semibold">
                          👑 YOU OWN THIS
                        </span>
                      )}
                      <h3 className="font-bold text-lg text-gray-900">{group.title}</h3>
                      <p className="text-gray-600 text-sm">{group.description}</p>
                      <div className="flex justify-between items-center mt-2">
                        <p className="text-xs text-gray-500">Created {new Date(group.created_at).toLocaleDateString()}</p>
                        <p className="text-xs text-gray-500">Owner ID: {group.owner_id}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Right Column: Group Details */}
          <div>
            {selectedGroup ? (
              <div className="bg-white rounded-lg shadow p-6">
                <div className="flex justify-between items-start mb-4">
                  <h2 className="text-2xl font-bold text-gray-900">{selectedGroup.group.title}</h2>
                  {isOwner(selectedGroup.group) && (
                    <span className="bg-yellow-100 text-yellow-800 px-3 py-1 rounded-full text-sm font-semibold">
                      👑 Your Group
                    </span>
                  )}
                </div>
                <p className="text-gray-700 mb-6">{selectedGroup.group.description}</p>

                <div className="mb-6">
                  <h3 className="text-xl font-semibold mb-3 text-gray-900">
                    👥 Members ({selectedGroup.members?.length || 0})
                  </h3>
                  <div className="space-y-2">
                    {selectedGroup.members && selectedGroup.members.length > 0 ? (
                      selectedGroup.members.map(member => (
                        <div key={member.id} className="bg-gray-50 p-3 rounded flex justify-between items-center">
                          <div>
                            <p className="font-semibold text-gray-900">
                              {member.first_name} {member.last_name}
                              {member.id === currentUserId && (
                                <span className="ml-2 text-xs bg-blue-500 text-white px-2 py-1 rounded">YOU</span>
                              )}
                              {member.id === selectedGroup.group.owner_id && (
                                <span className="ml-2 text-xs bg-yellow-400 text-yellow-900 px-2 py-1 rounded">OWNER</span>
                              )}
                            </p>
                            <p className="text-sm text-gray-600">{member.email}</p>
                          </div>
                        </div>
                      ))
                    ) : (
                      <p className="text-gray-500 text-sm">No members yet</p>
                    )}
                  </div>
                </div>

                {/* Join Requests (for owner only) */}
                {isOwner(selectedGroup.group) && joinRequests.length > 0 && (
                  <div className="mb-6">
                    <h3 className="text-xl font-semibold mb-3 text-gray-900">📝 Join Requests ({joinRequests.length})</h3>
                    <div className="space-y-2">
                      {joinRequests.map(request => (
                        <div key={request.id} className="bg-yellow-50 p-3 rounded flex justify-between items-center">
                          <div>
                            <p className="text-gray-900 font-semibold">User ID: {request.user_id}</p>
                            <p className="text-xs text-gray-600">{new Date(request.created_at).toLocaleDateString()}</p>
                          </div>
                          <div className="space-x-2">
                            <button
                              onClick={() => handleAcceptRequest(request.id)}
                              className="bg-green-500 text-white px-3 py-1 rounded text-sm hover:bg-green-600"
                            >
                              Accept
                            </button>
                            <button
                              onClick={() => handleDeclineRequest(request.id)}
                              className="bg-red-500 text-white px-3 py-1 rounded text-sm hover:bg-red-600"
                            >
                              Decline
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Action Buttons */}
                {!isOwner(selectedGroup.group) && (
                  <>
                    {isMemberOfSelectedGroup() ? (
                      // Member: Show Chat Room Button
                      <a
                        href={`/chat?group_id=${selectedGroup.group.id}&group_name=${encodeURIComponent(selectedGroup.group.title)}`}
                        className="bg-green-500 text-white px-6 py-3 rounded hover:bg-green-600 w-full flex items-center justify-center gap-2 font-semibold text-lg"
                      >
                        💬 Go to Group Chat Room
                      </a>
                    ) : (
                      // Non-member: Show Join Button
                      <button
                        onClick={() => handleJoinGroup(selectedGroup.group.id)}
                        className="bg-blue-500 text-white px-6 py-2 rounded hover:bg-blue-600 w-full"
                      >
                        Request to Join This Group
                      </button>
                    )}
                  </>
                )}

                {/* Owner: Show Chat Room Button */}
                {isOwner(selectedGroup.group) && (
                  <a
                    href={`/chat?group_id=${selectedGroup.group.id}&group_name=${encodeURIComponent(selectedGroup.group.title)}`}
                    className="bg-green-500 text-white px-6 py-3 rounded hover:bg-green-600 w-full flex items-center justify-center gap-2 font-semibold text-lg"
                  >
                    💬 Go to Group Chat Room
                  </a>
                )}
              </div>
            ) : (
              <div className="bg-white rounded-lg shadow p-6 text-center text-gray-500">
                <p>Select a group to view details</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
