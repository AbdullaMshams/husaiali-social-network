"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AppSidebar from "@/components/AppSidebar";
import { SidebarProvider, SidebarInset } from "@/components/ui/sidebar";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { LogOut, ThumbsUp, ThumbsDown, MessageCircle } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { respondToFollowRequest } from "@/lib/api/follows";
import ProtectedRoute from "@/components/ProtectedRoute";
import EditProfileDialog from "@/components/EditProfileDialog";
import FollowersFollowingDialog from "@/components/FollowersFollowingDialog";
import { getAvatarUrl } from "@/lib/avatar";

type ProfileResponse = {
  profile: {
    id: number;
    email: string;
    firstName: string;
    lastName: string;
    nickname?: string | null;
    aboutMe?: string | null;
    avatarPath?: string | null;
    isPublic: boolean;
    followersCount: number;
    followingCount: number;
    pendingCount: number;
    postsCount: number;
    created_at?: string;
    createdAt?: string;
  };
  context: {
    isOwner: boolean;
    followStatus: "none" | "pending" | "accepted" | "declined";
    canView: boolean;
  };
};

type Post = {
  id: number;
  user_id: number;
  content?: string;
  image_path?: string;
  visibility: 'public' | 'followers' | 'private';
  created_at: string;
  likes_count?: number;
  dislikes_count?: number;
  viewer_reaction?: "like" | "dislike" | "";
  user?: {
    id: number;
    first_name: string;
    last_name: string;
    nickname?: string;
    avatar?: string;
  };
};

type PendingRequest = {
  id: number;
  firstName: string;
  lastName: string;
  nickname?: string | null;
  avatarPath?: string | null;
};

const API_BASE = "http://localhost:8082";

export default function ProfilePage() {
  const router = useRouter();
  const [data, setData] = useState<ProfileResponse | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [pendingRequests, setPendingRequests] = useState<PendingRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [followersDialogOpen, setFollowersDialogOpen] = useState(false);
  const [followingDialogOpen, setFollowingDialogOpen] = useState(false);
  const { logout, user: currentUser } = useAuth();

  const loadProfile = async () => {
    try {
      const sessionRes = await fetch(`${API_BASE}/api/session`, {
        credentials: "include",
      });
      if (!sessionRes.ok) {
        setError("Not logged in");
        setLoading(false);
        return;
      }
      const session = await sessionRes.json();

      const userId: number | null =
        (session && (session.id ?? session.user?.id ?? session.user?.user_id ?? session.userId)) || null;

      if (!userId) {
        setError("Failed to determine session user id");
        setLoading(false);
        return;
      }

      const profileRes = await fetch(`${API_BASE}/api/users/profile/${userId}`, {
        credentials: "include",
      });
      if (!profileRes.ok) throw new Error("Profile fetch failed");
      const profileData = await profileRes.json();
      setData(profileData);

      const postsRes = await fetch(`${API_BASE}/api/users/${userId}/posts`, {
        credentials: "include",
      });
      if (postsRes.ok) {
        const postsData = await postsRes.json();
        // Enrich posts with user info
        const enrichedPosts = await Promise.all(
          postsData.map(async (post: Post) => {
            if (!post.user && post.user_id) {
              try {
                const userRes = await fetch(`${API_BASE}/api/users/profile/${post.user_id}`, {
                  credentials: 'include',
                });
                if (userRes.ok) {
                  const userData = await userRes.json();
                  post.user = {
                    id: userData.profile.id,
                    first_name: userData.profile.firstName,
                    last_name: userData.profile.lastName,
                    nickname: userData.profile.nickname || undefined,
                    avatar: userData.profile.avatarPath || undefined,
                  };
                }
              } catch (err) {
                console.error('Failed to load user info:', err);
              }
            }
            return post;
          })
        );
        setPosts(enrichedPosts);
      }

      const pendingRes = await fetch(`${API_BASE}/api/users/${userId}/pending`, {
        credentials: "include",
      });
      if (pendingRes.ok) {
        const pending = await pendingRes.json();
        setPendingRequests(pending);
      }

      setLoading(false);
    } catch (err: any) {
      setError(err.message);
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProfile();
  }, []);

  async function togglePrivacy() {
    if (!data) return;
    const res = await fetch(`${API_BASE}/api/users/privacy`, {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isPublic: !data.profile.isPublic }),
    });
    if (res.ok) {
      const updated = await res.json();
      setData((prev) =>
        prev ? { ...prev, profile: { ...prev.profile, isPublic: updated.isPublic } } : prev
      );
    }
  }

  async function handleRespondToRequest(followerId: number, accept: boolean) {
    try {
      await respondToFollowRequest(followerId, accept);
      setPendingRequests((prev) => prev.filter((req) => req.id !== followerId));
      if (data) {
        setData((prev) =>
          prev
            ? {
                ...prev,
                profile: {
                  ...prev.profile,
                  pendingCount: Math.max(0, prev.profile.pendingCount - 1),
                },
              }
            : null
        );
      }
    } catch (err) {
      console.error("Failed to respond to request:", err);
    }
  }

  async function handleReactToPost(postId: number, reaction: "like" | "dislike" | "none") {
    setPosts((prev) =>
      prev.map((p) => {
        if (p.id !== postId) return p;

        let likes = p.likes_count ?? 0;
        let dislikes = p.dislikes_count ?? 0;
        const prevReaction = p.viewer_reaction ?? "";

        if (prevReaction === "like") likes -= 1;
        if (prevReaction === "dislike") dislikes -= 1;

        let nextReaction: Post["viewer_reaction"] = "";
        if (reaction === "like") {
          likes += 1;
          nextReaction = "like";
        } else if (reaction === "dislike") {
          dislikes += 1;
          nextReaction = "dislike";
        }

        return {
          ...p,
          likes_count: likes,
          dislikes_count: dislikes,
          viewer_reaction: nextReaction,
        };
      })
    );

    try {
      const res = await fetch(`${API_BASE}/api/posts/${postId}/reactions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ reaction }),
      });
      if (!res.ok) throw new Error(`Reaction error: ${res.status}`);
      // Reload posts to get accurate counts
      loadProfile();
    } catch (e: unknown) {
      // Revert on error by reloading
      loadProfile();
    }
  }

  return (
    <ProtectedRoute>
      {loading ? (
        <SidebarProvider>
          <AppSidebar />
          <SidebarInset>
            <div className="flex items-center justify-center min-h-screen">
              <p className="text-[var(--text)]">Loading profile…</p>
            </div>
          </SidebarInset>
        </SidebarProvider>
      ) : error ? (
        <SidebarProvider>
          <AppSidebar />
          <SidebarInset>
            <div className="flex items-center justify-center min-h-screen">
              <p className="text-red-500">{error}</p>
            </div>
          </SidebarInset>
        </SidebarProvider>
      ) : !data ? null : (() => {
        const { profile } = data;
        const createdDate = profile.createdAt || profile.created_at;
        const createdYear = createdDate ? new Date(createdDate).getFullYear() : new Date().getFullYear();
        const profileImageUrl = getAvatarUrl(
          profile.avatarPath,
          profile.firstName,
          profile.lastName,
          API_BASE
        );

        return (
          <SidebarProvider>
            <AppSidebar />
            <SidebarInset>
              <div className="min-h-screen bg-background p-6">
                <div className="mx-auto max-w-6xl">
                  {/* Page Title */}
                  <h1 className="text-4xl font-heading text-[var(--text)] mb-6">Profile page</h1>

                  <div className="grid gap-6 md:grid-cols-[2fr_1fr]">
                    {/* Primary profile panel */}
                    <Card className="bg-[var(--foreground)] border-4 border-[var(--border)] shadow-[6px_6px_0px_0px_rgba(0,0,0,1)]">
                      <CardContent className="flex flex-col gap-6 p-6 md:flex-row">
                        {/* Avatar with fixed aspect ratio */}
                        <div className="mx-auto w-full max-w-[260px] aspect-square overflow-hidden rounded-base border-4 border-[var(--border)] bg-[var(--secondary-background)] md:w-2/5 relative group">
                          <img
                            src={profileImageUrl}
                            alt="Profile"
                            className="w-full h-full object-cover"
                          />
                          {/* Upload overlay - only show for owner */}
                          {data.context.isOwner && (
                            <label className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer">
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={async (e) => {
                                  const file = e.target.files?.[0];
                                  if (!file) return;
                                  
                                  const formData = new FormData();
                                  formData.append('avatar', file);
                                  
                                  try {
                                    const res = await fetch(`${API_BASE}/api/uploads/avatar`, {
                                      method: 'POST',
                                      body: formData,
                                      credentials: 'include',
                                    });
                                    
                                    if (res.ok) {
                                      const uploadData = await res.json();
                                      // Update profile with new avatar path
                                      const updateRes = await fetch(`${API_BASE}/api/users/profile`, {
                                        method: 'PATCH',
                                        headers: { 'Content-Type': 'application/json' },
                                        credentials: 'include',
                                        body: JSON.stringify({ avatar: uploadData.url }),
                                      });
                                      
                                      if (updateRes.ok) {
                                        // Reload profile to show new avatar
                                        loadProfile();
                                      }
                                    }
                                  } catch (err) {
                                    console.error('Upload error:', err);
                                  }
                                }}
                              />
                              <span className="text-white font-heading text-sm px-4 py-2 bg-[var(--main)] border-2 border-[var(--border)] rounded-base">
                                Upload Avatar
                              </span>
                            </label>
                          )}
                        </div>

                        <div className="flex w-full flex-col gap-4 md:w-3/5">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <h2 className="text-2xl font-heading text-[var(--text)]">
                                {profile.firstName} {profile.lastName}
                              </h2>
                              <p className="text-sm text-[var(--text)]/70 font-base">
                                @{profile.nickname ?? "username"}
                              </p>
                            </div>
                            <div className="flex gap-2">
                              <Button 
                                size="sm" 
                                variant="neutral"
                                onClick={() => setEditDialogOpen(true)}
                              >
                                Edit
                              </Button>
                              <Button 
                                onClick={logout} 
                                size="sm" 
                                variant="neutral" 
                                className="px-4"
                              >
                                <LogOut className="mr-2 h-4 w-4" />
                                Logout
                              </Button>
                            </div>
                          </div>

                          {/* Clickable stats */}
                          <div className="grid grid-cols-3 gap-3">
                            <button
                              onClick={() => setFollowersDialogOpen(true)}
                              className="rounded-base border-4 border-[var(--border)] bg-[var(--foreground)] px-4 py-3 text-center hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-none transition-all cursor-pointer shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]"
                            >
                              <p className="text-xl font-heading text-[var(--text)]">{profile.followersCount}</p>
                              <p className="text-xs text-[var(--text-secondary)] font-base">Followers</p>
                            </button>
                            <button
                              onClick={() => setFollowingDialogOpen(true)}
                              className="rounded-base border-4 border-[var(--border)] bg-[var(--foreground)] px-4 py-3 text-center hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-none transition-all cursor-pointer shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]"
                            >
                              <p className="text-xl font-heading text-[var(--text)]">{profile.followingCount}</p>
                              <p className="text-xs text-[var(--text-secondary)] font-base">Following</p>
                            </button>
                            <div className="rounded-base border-4 border-[var(--border)] bg-[var(--foreground)] px-4 py-3 text-center shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
                              <p className="text-xl font-heading text-[var(--text)]">{createdYear}</p>
                              <p className="text-xs text-[var(--text-secondary)] font-base">Since</p>
                            </div>
                          </div>

                          <p className="text-sm text-[var(--text-secondary)] font-base">
                            {profile.aboutMe ??
                              "It is a long established fact that a reader will be distracted by the readable content of a page when looking at its layout."}
                          </p>
                        </div>
                      </CardContent>
                    </Card>

                    <div className="flex flex-col gap-6">
                      {/* Privacy toggle */}
                      <Card className="bg-[var(--foreground)] border-4 border-[var(--border)] shadow-[6px_6px_0px_0px_rgba(0,0,0,1)]">
                        <CardContent className="flex flex-col gap-4 p-4">
                          <div className="flex gap-3">
                            <Button
                              onClick={togglePrivacy}
                              className={`flex-1 ${
                                profile.isPublic ? "bg-main text-[var(--background)]" : ""
                              }`}
                              variant={profile.isPublic ? "default" : "neutral"}
                            >
                              Public
                            </Button>
                            <Button
                              onClick={togglePrivacy}
                              className={`flex-1 ${
                                !profile.isPublic ? "bg-main text-[var(--background)]" : ""
                              }`}
                              variant={!profile.isPublic ? "default" : "neutral"}
                            >
                              Private
                            </Button>
                          </div>
                        </CardContent>
                      </Card>

                      {/* Pending list */}
                      <Card className="flex-1 bg-[var(--foreground)] border-4 border-[var(--border)] shadow-[6px_6px_0px_0px_rgba(0,0,0,1)]">
                        <CardContent className="flex h-full flex-col gap-4 p-4">
                          <div>
                            <p className="text-sm font-heading text-[var(--text)]">Pending</p>
                          </div>
                          <div className="space-y-3">
                            {pendingRequests.length === 0 ? (
                              <p className="text-xs text-[var(--text-secondary)] font-base">
                                No pending follow requests at the moment.
                              </p>
                            ) : (
                              pendingRequests.map((req) => (
                                <div
                                  key={req.id}
                                  className="rounded-base border-2 border-[var(--border)] bg-[var(--secondary-background)] p-3 text-sm"
                                >
                                  <div className="mb-3 flex items-center gap-3">
                                    <div className="h-10 w-10 overflow-hidden rounded-base border-2 border-[var(--border)] bg-[var(--background)] flex items-center justify-center shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]">
                                      {req.avatarPath ? (
                                        <img
                                          src={`${API_BASE}${req.avatarPath}`}
                                          alt=""
                                          className="h-full w-full object-cover"
                                        />
                                      ) : (
                                        <span className="text-xs font-heading text-[var(--text)]">
                                          {req.firstName?.[0]}
                                          {req.lastName?.[0]}
                                        </span>
                                      )}
                                    </div>
                                    <div>
                                      <p className="font-heading text-[var(--text)]">
                                        {req.firstName} {req.lastName}
                                      </p>
                                      <p className="text-[11px] text-[var(--text-secondary)] font-base">
                                        @{req.nickname ?? "user"}
                                      </p>
                                    </div>
                                  </div>
                                  <div className="flex gap-2">
                                    <Button
                                      onClick={() => handleRespondToRequest(req.id, true)}
                                      size="sm"
                                      variant="default"
                                      className="flex-1"
                                    >
                                      Accept
                                    </Button>
                                    <Button
                                      onClick={() => handleRespondToRequest(req.id, false)}
                                      size="sm"
                                      variant="neutral"
                                      className="flex-1"
                                    >
                                      Decline
                                    </Button>
                                  </div>
                                </div>
                              ))
                            )}
                          </div>
                        </CardContent>
                      </Card>
                    </div>
                  </div>

                  {/* My Posts Section - Full Post Design */}
                  <div className="mt-6">
                    <h2 className="text-2xl font-heading text-[var(--text)] mb-4">My Posts</h2>
                    {posts.length === 0 ? (
                      <Card className="bg-[var(--foreground)] border-4 border-[var(--border)] shadow-[6px_6px_0px_0px_rgba(0,0,0,1)]">
                        <CardContent className="p-6">
                          <p className="text-[var(--text-secondary)] text-sm font-base text-center">No posts yet.</p>
                        </CardContent>
                      </Card>
                    ) : (
                      <div className="space-y-6">
                        {posts.map((post) => (
                          <Card
                            key={post.id}
                            className="bg-[var(--foreground)] border-4 border-[var(--border)] shadow-[6px_6px_0px_0px_rgba(0,0,0,0.2)] hover:shadow-[8px_8px_0px_0px_rgba(0,0,0,0.3)] hover:translate-x-0.5 hover:translate-y-0.5 transition-all"
                          >
                            <CardContent className="p-6 space-y-4">
                              {/* Post Header */}
                              <div className="flex items-center justify-between pb-4 border-b-2 border-[var(--border)]/30">
                                <div className="flex items-center gap-4">
                                  {/* User Avatar - Clickable */}
                                  <button
                                    onClick={() => router.push(`/profile/${post.user_id}`)}
                                    className="flex items-center gap-4 hover:opacity-80 transition-opacity"
                                  >
                                    <div className="w-12 h-12 rounded-base border-2 border-[var(--border)] overflow-hidden shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]">
                                      {post.user ? (
                                        <img
                                          src={getAvatarUrl(
                                            post.user.avatar,
                                            post.user.first_name || '',
                                            post.user.last_name || '',
                                            API_BASE
                                          )}
                                          alt="User avatar"
                                          className="w-full h-full object-cover"
                                        />
                                      ) : (
                                        <div className="w-full h-full bg-[var(--main)] flex items-center justify-center font-heading font-bold text-[var(--background)]">
                                          {post.user_id.toString()[0]}
                                        </div>
                                      )}
                                    </div>
                                    {/* User Info */}
                                    <div>
                                      <p className="font-heading text-[var(--text)]">
                                        {post.user ? `${post.user.first_name} ${post.user.last_name}` : `User ${post.user_id}`}
                                      </p>
                                      <p className="text-xs font-base text-[var(--text)]/70">
                                        @{post.user?.nickname || `user_${post.user_id}`}
                                      </p>
                                    </div>
                                  </button>
                                </div>
                                {/* Visibility Badge */}
                                <span
                                  className="px-3 py-1.5 rounded-base border-2 border-[var(--border)] text-xs font-heading shadow-[2px_2px_0px_0px_rgba(0,0,0,0.1)] bg-main text-[var(--main-foreground)]"
                                >
                                  {post.visibility === 'public'
                                    ? 'Public'
                                    : post.visibility === 'followers'
                                    ? 'Followers'
                                    : 'Private'}
                                </span>
                              </div>

                              {/* Post Content */}
                              {post.content && (
                                <p className="font-base text-[var(--text)] whitespace-pre-wrap text-base leading-relaxed">
                                  {post.content}
                                </p>
                              )}

                                {/* Post Image */}
                                {post.image_path && (
                                  <div className="rounded-base border-2 border-[var(--border)] overflow-hidden shadow-[3px_3px_0px_0px_rgba(0,0,0,0.1)]">
                                    <img
                                      src={`${API_BASE}${post.image_path}`}
                                      alt="post content"
                                      className="w-full object-contain max-h-96 bg-[var(--secondary-background)]"
                                    />
                                  </div>
                                )}

                              {/* Post Footer - Actions */}
                              <div className="pt-4 border-t-2 border-[var(--border)]/30 flex items-center justify-between">
                                <time className="text-xs font-base text-[var(--text)]/70">
                                  {new Date(post.created_at).toLocaleDateString('en-US', {
                                    year: 'numeric',
                                    month: 'short',
                                    day: 'numeric',
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}
                                </time>
                                
                                <div className="flex items-center gap-3">
                                  {/* Like Button */}
                                  <button
                                    onClick={() => handleReactToPost(post.id, post.viewer_reaction === "like" ? "none" : "like")}
                                    className={`flex items-center gap-2 px-3 py-2 border-2 border-[var(--border)] rounded-base font-heading text-sm transition-all ${
                                      post.viewer_reaction === "like"
                                        ? 'bg-[var(--main)] text-[var(--main-foreground)]'
                                        : 'bg-[var(--foreground)] text-[var(--text)]'
                                    } hover:translate-x-0.5 hover:translate-y-0.5 shadow-[2px_2px_0px_0px_rgba(0,0,0,0.2)] hover:shadow-none`}
                                  >
                                    <ThumbsUp className="w-4 h-4" />
                                    <span>{post.likes_count ?? 0}</span>
                                  </button>

                                  {/* Dislike Button */}
                                  <button
                                    onClick={() => handleReactToPost(post.id, post.viewer_reaction === "dislike" ? "none" : "dislike")}
                                    className={`flex items-center gap-2 px-3 py-2 border-2 border-[var(--border)] rounded-base font-heading text-sm transition-all ${
                                      post.viewer_reaction === "dislike"
                                        ? 'bg-red-500 text-white'
                                        : 'bg-[var(--foreground)] text-[var(--text)]'
                                    } hover:translate-x-0.5 hover:translate-y-0.5 shadow-[2px_2px_0px_0px_rgba(0,0,0,0.2)] hover:shadow-none`}
                                  >
                                    <ThumbsDown className="w-4 h-4" />
                                    <span>{post.dislikes_count ?? 0}</span>
                                  </button>

                                  {/* Comments Button */}
                                  <button
                                    onClick={() => router.push(`/posts/${post.id}`)}
                                    className="flex items-center gap-2 px-3 py-2 border-2 border-[var(--border)] rounded-base font-heading text-sm bg-[var(--foreground)] text-[var(--text)] hover:translate-x-0.5 hover:translate-y-0.5 transition-all shadow-[2px_2px_0px_0px_rgba(0,0,0,0.2)] hover:shadow-none"
                                  >
                                    <MessageCircle className="w-4 h-4" />
                                    <span>0</span>
                                  </button>
                                </div>
                              </div>
                            </CardContent>
                          </Card>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </SidebarInset>

            {/* Dialogs */}
            {profile && (
              <>
                <EditProfileDialog
                  open={editDialogOpen}
                  onOpenChange={setEditDialogOpen}
                  profile={{
                    firstName: profile.firstName,
                    lastName: profile.lastName,
                    nickname: profile.nickname,
                    aboutMe: profile.aboutMe,
                    email: profile.email,
                  }}
                  onUpdate={loadProfile}
                />
                <FollowersFollowingDialog
                  open={followersDialogOpen}
                  onOpenChange={setFollowersDialogOpen}
                  userId={profile.id}
                  type="followers"
                  onUpdate={loadProfile}
                />
                <FollowersFollowingDialog
                  open={followingDialogOpen}
                  onOpenChange={setFollowingDialogOpen}
                  userId={profile.id}
                  type="following"
                  onUpdate={loadProfile}
                />
              </>
            )}
            
            {/* Image Preview Dialog */}
          </SidebarProvider>
        );
      })()}
    </ProtectedRoute>
  );
}
