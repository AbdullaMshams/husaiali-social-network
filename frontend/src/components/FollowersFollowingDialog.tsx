'use client';

import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { getFollowers, getFollowing, sendFollowRequest, unfollow } from '@/lib/api/follows';
import { useAuth } from '@/context/AuthContext';

interface User {
  id: number;
  firstName: string;
  lastName: string;
  nickname?: string | null;
  avatarPath?: string | null;
}

interface FollowersFollowingDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: number;
  type: 'followers' | 'following';
  onUpdate?: () => void;
}

const API_BASE = "http://localhost:8082";

export default function FollowersFollowingDialog({
  open,
  onOpenChange,
  userId,
  type,
  onUpdate,
}: FollowersFollowingDialogProps) {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [followStatuses, setFollowStatuses] = useState<Record<number, 'none' | 'pending' | 'accepted'>>({});
  const { user: currentUser } = useAuth();

  useEffect(() => {
    if (open) {
      loadUsers();
    } else {
      setUsers([]);
      setFollowStatuses({});
    }
  }, [open, userId, type]);

  const loadUsers = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = type === 'followers' 
        ? await getFollowers(userId)
        : await getFollowing(userId);
      setUsers(data);

      // Check follow status for each user (if current user is viewing)
      if (currentUser) {
        const statuses: Record<number, 'none' | 'pending' | 'accepted'> = {};
        for (const user of data) {
          if (user.id !== currentUser.id) {
            // Get follow status from profile endpoint
            try {
              const profileRes = await fetch(`${API_BASE}/api/users/profile/${user.id}`, {
                credentials: 'include',
              });
              if (profileRes.ok) {
                const profileData = await profileRes.json();
                const status = profileData.context.followStatus;
                if (status === 'accepted' || status === 'pending') {
                  statuses[user.id] = status;
                } else {
                  statuses[user.id] = 'none';
                }
              }
            } catch {
              statuses[user.id] = 'none';
            }
          }
        }
        setFollowStatuses(statuses);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load users');
    } finally {
      setLoading(false);
    }
  };

  const handleFollow = async (targetId: number) => {
    try {
      await sendFollowRequest(targetId);
      setFollowStatuses((prev) => ({ ...prev, [targetId]: 'pending' }));
      onUpdate?.();
    } catch (err) {
      console.error('Failed to follow user:', err);
    }
  };

  const handleUnfollow = async (targetId: number) => {
    try {
      await unfollow(targetId);
      setFollowStatuses((prev) => ({ ...prev, [targetId]: 'none' }));
      onUpdate?.();
    } catch (err) {
      console.error('Failed to unfollow user:', err);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto border-4 border-border bg-secondary-background">
        <DialogHeader>
          <DialogTitle className="text-2xl font-heading text-foreground">
            {type === 'followers' ? 'Followers' : 'Following'}
          </DialogTitle>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-8">
            <p className="text-foreground/70">Loading...</p>
          </div>
        ) : error ? (
          <div className="p-3 bg-red-100 border-2 border-red-500 rounded-base">
            <p className="text-sm font-base text-red-700">{error}</p>
          </div>
        ) : users.length === 0 ? (
          <div className="flex items-center justify-center py-8">
            <p className="text-foreground/70">No {type} yet.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {users.map((user) => {
              const status = followStatuses[user.id] || 'none';
              const isCurrentUser = currentUser?.id === user.id;
              const avatarUrl = user.avatarPath ? `${API_BASE}${user.avatarPath}` : null;

              return (
                <div
                  key={user.id}
                  className="flex items-center justify-between p-4 border-2 border-border bg-background rounded-base"
                >
                  <div className="flex items-center gap-3 flex-1">
                    <div className="w-12 h-12 rounded-base border-2 border-border bg-secondary-background overflow-hidden flex items-center justify-center flex-shrink-0 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]">
                      {avatarUrl ? (
                        <img
                          src={avatarUrl}
                          alt={`${user.firstName} ${user.lastName}`}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-sm font-heading text-foreground">
                          {user.firstName?.[0]}{user.lastName?.[0]}
                        </span>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-heading text-foreground truncate">
                        {user.firstName} {user.lastName}
                      </p>
                      <p className="text-sm text-foreground/70 truncate">
                        @{user.nickname || 'username'}
                      </p>
                    </div>
                  </div>
                  {!isCurrentUser && currentUser && (
                    <div className="ml-4 flex-shrink-0">
                      {status === 'none' ? (
                        <Button
                          size="sm"
                          variant="default"
                          onClick={() => handleFollow(user.id)}
                          className="min-w-[80px]"
                        >
                          Follow
                        </Button>
                      ) : status === 'pending' ? (
                        <Button
                          size="sm"
                          variant="neutral"
                          disabled
                          className="min-w-[80px]"
                        >
                          Pending
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="neutral"
                          onClick={() => handleUnfollow(user.id)}
                          className="min-w-[80px]"
                        >
                          Unfollow
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

