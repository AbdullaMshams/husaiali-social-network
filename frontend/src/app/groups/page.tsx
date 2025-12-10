'use client';

import { useState, useEffect } from 'react';
import * as groupService from '@/services/groupService';
import type { Group, GroupDetails, JoinRequest, Invitation } from '@/services/groupService';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/button';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { Command, CommandGroup, CommandItem, CommandList } from '@/components/ui/command';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Input } from '@/components/ui/input';
import { CheckCircle2, XCircle, ChevronsUpDown, Check, Search } from 'lucide-react';
import { toast } from 'sonner';
import ProtectedRoute from '@/components/ProtectedRoute';

export default function GroupsPage() {
  // Load current user from localStorage (read-only)

const { user } = useAuth();
const currentUserId = user?.id;

  // Helper function to get initials from group title (max 3 letters)
  const getGroupInitials = (title: string): string => {
    return title
      .split(' ')
      .map(word => word.charAt(0).toUpperCase())
      .join('')
      .slice(0, 3);
  };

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
  const [filterOpen, setFilterOpen] = useState(false);
  const [filterValue, setFilterValue] = useState('latest');
  const [searchQuery, setSearchQuery] = useState('');
  const [coverImage, setCoverImage] = useState<File | null>(null);
  const [coverImagePreview, setCoverImagePreview] = useState<string | null>(null);
  const [logoImage, setLogoImage] = useState<File | null>(null);
  const [logoImagePreview, setLogoImagePreview] = useState<string | null>(null);

  //Filter options
  const filters = [
    {value: 'latest', label: 'Latest Created'},
    {value: 'popular', label: 'Most Popular'}
  ]

  //Filter and sort groups based on search query and filter
  const sortedGroups = groups ? [...groups]
    .filter(group => {
      // Filter by search query
      if (!searchQuery) return true;
      return group.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
             group.description.toLowerCase().includes(searchQuery.toLowerCase());
    })
    .sort((a, b) => {
      console.log('🔍 Sorting with filter:', filterValue);
      if (filterValue === 'latest'){
        // Sort by created_at DESC (newest first)
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      } else if (filterValue === 'popular') {
        // Sort by member_count DESC (most members first)
        console.log(`Comparing: Group "${a.title}" (${a.member_count} members) vs Group "${b.title}" (${b.member_count} members)`);
        return b.member_count - a.member_count;
      }
      return 0;
    }) : null;

  // Load groups on mount
  useEffect(() => {
    loadGroups();
    loadInvitations();
  }, []);

  const loadGroups = async () => {
    try {
      const data = await groupService.getAllGroups();
      console.log('📦 Groups data from backend:', data);
      console.log('📊 Member counts:', data.map(g => ({ title: g.title, member_count: g.member_count })));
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

  const handleCoverImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setCoverImage(file);
      // Create preview URL
      const previewUrl = URL.createObjectURL(file);
      setCoverImagePreview(previewUrl);
    }
  };

  const handleLogoImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setLogoImage(file);
      // Create preview URL
      const previewUrl = URL.createObjectURL(file);
      setLogoImagePreview(previewUrl);
    }
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess('');

    try {
      await groupService.createGroup(newGroupTitle, newGroupDescription, coverImage || undefined, logoImage || undefined);
      toast.success('Group created successfully!', {
        description: 'Your new group is now live.',
      });
      setNewGroupTitle('');
      setNewGroupDescription('');
      setCoverImage(null);
      setCoverImagePreview(null);
      setLogoImage(null);
      setLogoImagePreview(null);
      setShowCreateForm(false);
      loadGroups();
    } catch (err) {
      toast.error('Failed to create group', {
        description: 'Please try again later.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleViewGroup = async (groupId: number) => {
    setError('');
    try {
      const details = await groupService.getGroupDetails(groupId);
      console.log('📊 Group Details:', details);
      console.log('👥 Members:', details.members);
      console.log('👤 Current User ID:', currentUserId);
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
      // Send a short-lived WebSocket message to notify owner in real-time
      try {
        const ownerId = groups?.find(g => g.id === groupId)?.owner_id || selectedGroup?.group.owner_id || 0;
        if (ownerId && currentUserId) {
          const ws = new WebSocket('ws://localhost:8082/ws');
          ws.onopen = () => {
            ws.send(JSON.stringify({ type: 'join_request', to: ownerId, group_id: groupId }));
            ws.close();
          };
        }
      } catch (err) {
        console.warn('Could not send real-time join_request WS message', err);
      }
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
    <ProtectedRoute>
      <div className="min-h-screen bg-background p-8">
      <div className="max-w-7xl mx-auto">
        {/* Header Section */}
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-4xl font-heading text-foreground mb-2">Discover Groups</h1>
            <p className="text-foreground/60 font-base">Find and join communities that interest you</p>
          </div>

          {/* Filter Combobox and Create Button */}
          <div className="flex items-center gap-4">
            <Popover open={filterOpen} onOpenChange={setFilterOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant="neutral"
                  role="combobox"
                  aria-expanded={filterOpen}
                  className="w-[200px] justify-between"
                >
                  {filters.find(f => f.value === filterValue)?.label || "Select filter..."}
                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[200px] p-0">
                <Command>
                  <CommandList>
                    <CommandGroup>
                      {filters.map((filter) => (
                        <CommandItem
                          key={filter.value}
                          value={filter.value}
                          onSelect={(currentValue) => {
                            setFilterValue(currentValue);
                            setFilterOpen(false);
                          }}
                        >
                          <Check
                            className={filterValue === filter.value ? "opacity-100" : "opacity-0"}
                          />
                          {filter.label}
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>

            <button
              onClick={() => setShowCreateForm(!showCreateForm)}
              className="bg-main text-main-foreground px-6 py-3 rounded-base font-base border-2 border-border shadow-shadow hover:translate-x-boxShadowX hover:translate-y-boxShadowY hover:shadow-none transition-all"
            >
              {showCreateForm ? '✕ Cancel' : '+ Create Group'}
            </button>
          </div>
        </div>

        {/* Search Bar */}
        <div className="mb-6">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-foreground/50" />
            <Input
              type="text"
              placeholder="Search groups by name or description..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10 shadow-shadow"
            />
          </div>
        </div>

        {/* Notifications */}
        {error && (
          <Alert variant="destructive" className="mb-6">
            <XCircle />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {success && (
          <Alert className="mb-6 bg-green-400">
            <CheckCircle2 />
            <AlertDescription>{success}</AlertDescription>
          </Alert>
        )}

        {/* Create Group Form */}
        {showCreateForm && (
          <div className="bg-main border-4 border-border rounded-base p-6 mb-6 shadow-[8px_8px_0px_0px_rgba(0,0,0,1)]">
            <h2 className="text-2xl font-heading text-main-foreground mb-6">Create New Group</h2>
            <form onSubmit={handleCreateGroup} className="space-y-6">
              <div>
                <label className="block text-main-foreground font-heading mb-3 text-lg">Group Name</label>
                <input
                  type="text"
                  value={newGroupTitle}
                  onChange={(e) => setNewGroupTitle(e.target.value)}
                  className="w-full px-4 py-3 bg-background border-4 border-border rounded-base text-foreground font-base
                           shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]
                           focus:translate-x-[2px] focus:translate-y-[2px] focus:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]
                           outline-none transition-all"
                  placeholder="Enter group name..."
                  required
                />
              </div>
              <div>
                <label className="block text-main-foreground font-heading mb-3 text-lg">Description</label>
                <textarea
                  value={newGroupDescription}
                  onChange={(e) => setNewGroupDescription(e.target.value)}
                  className="w-full px-4 py-3 bg-background border-4 border-border rounded-base text-foreground font-base
                           shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]
                           focus:translate-x-[2px] focus:translate-y-[2px] focus:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]
                           outline-none transition-all resize-none"
                  rows={3}
                  placeholder="What's this group about?"
                />
              </div>

              {/* Cover Image Upload */}
              <div>
                <label className="block text-main-foreground font-heading mb-3 text-lg">Cover Image (Optional)</label>
                <p className="text-xs text-main-foreground/80 font-base mb-3">Banner image displayed at the top of the group card</p>
                <div className="relative">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleCoverImageChange}
                    className="w-full cursor-pointer bg-background border-4 border-border rounded-base
                             shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]
                             file:mr-4 file:px-6 file:py-3 file:border-0 file:bg-main file:text-main-foreground
                             file:font-heading file:cursor-pointer file:transition-all
                             hover:file:bg-main/90
                             text-foreground font-base"
                  />
                </div>

                {/* Image Preview */}
                {coverImagePreview && (
                  <div className="mt-4 relative w-full h-48 border-4 border-border rounded-base overflow-hidden shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
                    <img
                      src={coverImagePreview}
                      alt="Cover preview"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setCoverImage(null);
                        setCoverImagePreview(null);
                      }}
                      className="absolute top-3 right-3 bg-red-500 text-white px-4 py-2 rounded-base font-heading text-sm
                               border-4 border-border shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]
                               hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]
                               transition-all"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>

              {/* Logo Image Upload */}
              <div>
                <label className="block text-main-foreground font-heading mb-3 text-lg">Logo Image (Optional)</label>
                <p className="text-xs text-main-foreground/80 font-base mb-3">Circular icon displayed on the group card (replaces initials)</p>
                <div className="relative">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleLogoImageChange}
                    className="w-full cursor-pointer bg-background border-4 border-border rounded-base
                             shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]
                             file:mr-4 file:px-6 file:py-3 file:border-0 file:bg-main file:text-main-foreground
                             file:font-heading file:cursor-pointer file:transition-all
                             hover:file:bg-main/90
                             text-foreground font-base"
                  />
                </div>

                {/* Logo Preview */}
                {logoImagePreview && (
                  <div className="mt-4 relative w-32 h-32 border-4 border-border rounded-full overflow-hidden shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
                    <img
                      src={logoImagePreview}
                      alt="Logo preview"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setLogoImage(null);
                        setLogoImagePreview(null);
                      }}
                      className="absolute top-1 right-1 bg-red-500 text-white px-3 py-1 rounded-base font-heading text-xs
                               border-2 border-border shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]
                               hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-[1px_1px_0px_0px_rgba(0,0,0,1)]
                               transition-all"
                    >
                      ✕
                    </button>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-background text-foreground px-8 py-4 rounded-base font-heading text-lg
                         border-4 border-border shadow-[6px_6px_0px_0px_rgba(0,0,0,1)]
                         hover:translate-x-[3px] hover:translate-y-[3px] hover:shadow-[3px_3px_0px_0px_rgba(0,0,0,1)]
                         active:translate-x-[6px] active:translate-y-[6px] active:shadow-none
                         transition-all disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:translate-x-0 disabled:hover:translate-y-0"
              >
                {loading ? '⏳ Creating Group...' : '✨ Create Group'}
              </button>
            </form>
          </div>
        )}

        {/* Invitations Section */}
        {invitations.length > 0 && (
          <div className="bg-yellow-100 border-2 border-border rounded-base p-6 mb-6 shadow-shadow">
            <h2 className="text-xl font-heading mb-4 text-foreground flex items-center gap-2">
              📩 Pending Invitations
              <span className="bg-main text-main-foreground text-sm px-2 py-1 rounded-base border-2 border-border">{invitations.length}</span>
            </h2>
            <div className="space-y-3">
              {invitations.map(inv => (
                <div key={inv.id} className="bg-background p-4 rounded-base border-2 border-border flex justify-between items-center">
                  <div>
                    <h3 className="font-heading text-foreground">{inv.group_title}</h3>
                    <p className="text-sm text-foreground/60 font-base">Invited {new Date(inv.created_at).toLocaleDateString()}</p>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      onClick={() => handleAcceptInvitation(inv.id)}
                      size="sm"
                      className="bg-green-400"
                    >
                      Accept
                    </Button>
                    <Button
                      onClick={() => handleDeclineInvitation(inv.id)}
                      size="sm"
                      variant="neutral"
                    >
                      Decline
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Groups Grid - Neobrutalism Style */}
        <div className="mb-8">
          <h2 className="text-2xl font-heading text-foreground mb-6">All Groups</h2>
          {sortedGroups === null ? (
            <div className="text-center py-12">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-border mx-auto"></div>
              <p className="text-foreground/60 mt-4 font-base">Loading groups...</p>
            </div>
          ) : sortedGroups.length === 0 ? (
            <div className="text-center py-12 bg-background border-2 border-border rounded-base">
              <p className="text-foreground font-base text-lg">No groups yet. Be the first to create one!</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {sortedGroups.map(group => (
                <Popover key={group.id} onOpenChange={(open) => { if (open) handleViewGroup(group.id) }}>
                  <PopoverTrigger asChild>
                    <div className="relative group">
                      {/* Discord-style Server Card with Neobrutalism */}
                      <div
                        className="relative cursor-pointer bg-[#2b2d31] rounded-lg overflow-hidden
                                   border-4 border-border
                                   shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]
                                   hover:translate-x-[4px] hover:translate-y-[4px] hover:shadow-none
                                   transition-all duration-200"
                      >
                        {/* Banner Image */}
                        <div className="relative h-[120px] bg-gradient-to-br from-orange-500 to-orange-600">
                          {group.cover_image ? (
                            <img
                              src={`http://localhost:8082${group.cover_image}`}
                              alt={group.title}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full bg-gradient-to-br from-orange-500 to-orange-600"></div>
                          )}

                          {/* Server Icon Overlay - Square with Neobrutalism */}
                          <div className="absolute -bottom-6 left-4">
                            <div className="relative">
                              <div className="w-16 h-16 rounded-base border-[5px] border-[#2b2d31] bg-[#2b2d31] overflow-hidden
                                            shadow-[3px_3px_0px_0px_rgba(0,0,0,1)]">
                                {group.logo_image ? (
                                  <img
                                    src={`http://localhost:8082${group.logo_image}`}
                                    alt={group.title}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <div className="w-full h-full bg-main flex items-center justify-center">
                                    <span className="text-2xl font-heading font-bold text-main-foreground">
                                      {getGroupInitials(group.title)}
                                    </span>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>

                        </div>

                        {/* Content Section */}
                        <div className="p-4 pt-8">
                          {/* Group Name */}
                          <h3 className="font-heading font-semibold text-white text-base truncate mb-1">
                            {group.title}
                          </h3>

                          {/* Description */}
                          <p className="text-[#b5bac1] text-xs font-base leading-relaxed line-clamp-2 min-h-[2.5rem] mb-3">
                            {group.description || 'Join this group to connect with others!'}
                          </p>

                          {/* Stats Row */}
                          <div className="flex items-center gap-3 text-xs font-base text-[#b5bac1]">
                            <div className="flex items-center gap-1.5">
                              <div className="w-2 h-2 bg-main rounded-full"></div>
                              <span className="font-medium text-white">{group.member_count}</span>
                              <span>Members</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </PopoverTrigger>

                  <PopoverContent className="w-96 p-0" align="start" sideOffset={8}>
                    {selectedGroup?.group.id === group.id ? (
                      <div className="p-6 space-y-4">
                        {/* Group Title */}
                        <div>
                          <h3 className="text-2xl font-heading text-foreground mb-2">{selectedGroup.group.title}</h3>
                          <p className="text-foreground/70 font-base text-sm">{selectedGroup.group.description}</p>
                        </div>

                        {/* Members List */}
                        <div>
                          <h4 className="font-heading text-foreground mb-2 text-sm">
                            Members ({selectedGroup.members?.length || 0})
                          </h4>
                          <div className="space-y-1 max-h-32 overflow-y-auto border-2 border-border rounded-base p-2 bg-background">
                            {selectedGroup.members && selectedGroup.members.length > 0 ? (
                              selectedGroup.members.map((member, index) => {
                                console.log(`Member ${index + 1}:`, member);
                                return (
                                  <div key={member.id} className="text-xs font-base text-foreground flex items-center gap-2 py-1">
                                    <span>• {member.firstName || 'Unknown'} {member.lastName || 'User'} (ID: {member.id})</span>
                                    {member.id === currentUserId && <span className="bg-main text-main-foreground px-1 rounded text-[10px]">You</span>}
                                  </div>
                                );
                              })
                            ) : (
                              <p className="text-foreground/40 text-xs">No members yet</p>
                            )}
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="flex gap-2 pt-2 border-t-2 border-border">
                          {(() => {
                            const isGroupOwner = isOwner(selectedGroup.group);
                            const isMember = isMemberOfSelectedGroup();

                            if (isGroupOwner || isMember) {
                              return (
                                <Button asChild className="flex-1" size="sm">
                                  <a href={`/chats?group_id=${selectedGroup.group.id}`}>
                                    💬 {isGroupOwner ? 'Open Chat' : 'Go to Chat'}
                                  </a>
                                </Button>
                              );
                            } else {
                              return (
                                <Button onClick={() => handleJoinGroup(selectedGroup.group.id)} className="flex-1" size="sm">
                                  Join Group
                                </Button>
                              );
                            }
                          })()}
                        </div>
                      </div>
                    ) : (
                      <div className="p-6 text-center">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-foreground mx-auto mb-2"></div>
                        <p className="text-foreground/60 text-sm font-base">Loading...</p>
                      </div>
                    )}
                  </PopoverContent>
                </Popover>
              ))}
            </div>
          )}
        </div>

      </div>
    </div>
    </ProtectedRoute>
  );
}
