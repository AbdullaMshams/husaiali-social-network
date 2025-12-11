"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AppSidebar from "@/components/AppSidebar";
import { SidebarProvider, SidebarInset } from "@/components/ui/sidebar";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { LogOut, ThumbsUp, MessageCircle, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { respondToFollowRequest } from "@/lib/api/follows";
import ProtectedRoute from "@/components/ProtectedRoute";
import EditProfileDialog from "@/components/EditProfileDialog";
import FollowersFollowingDialog from "@/components/FollowersFollowingDialog";
import { getAvatarUrl } from "@/lib/avatar";
import { Dialog, DialogContent } from "@/components/ui/dialog";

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
  const [imagePreview, setImagePreview] = useState<{ url: string; postId: number } | null>(null);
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
                    <Card className="border-4 border-border shadow-shadow">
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
                              className="rounded-base border-2 border-border bg-secondary-background px-4 py-3 text-center hover:bg-background transition-colors cursor-pointer"
                            >
                              <p className="text-xl font-heading text-[var(--text)]">{profile.followersCount}</p>
                              <p className="text-xs text-[var(--text)]/70 font-base">Followers</p>
                            </button>
                            <button
                              onClick={() => setFollowingDialogOpen(true)}
                              className="rounded-base border-2 border-border bg-secondary-background px-4 py-3 text-center hover:bg-background transition-colors cursor-pointer"
                            >
                              <p className="text-xl font-heading text-[var(--text)]">{profile.followingCount}</p>
                              <p className="text-xs text-[var(--text)]/70 font-base">Following</p>
                            </button>
                            <div className="rounded-base border-2 border-border bg-secondary-background px-4 py-3 text-center">
                              <p className="text-xl font-heading text-[var(--text)]">{createdYear}</p>
                              <p className="text-xs text-[var(--text)]/70 font-base">Since</p>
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
                      <Card className="border-4 border-border shadow-shadow">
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
                      <Card className="flex-1 border-4 border-border shadow-shadow">
                        <CardContent className="flex h-full flex-col gap-4 p-4">
                          <div>
                            <p className="text-sm font-heading text-[var(--text)]">Pending</p>
                          </div>
                          <div className="space-y-3">
                            {pendingRequests.length === 0 ? (
                              <p className="text-xs text-[var(--text)]/70 font-base">
                                No pending follow requests at the moment.
                              </p>
                            ) : (
                              pendingRequests.map((req) => (
                                <div
                                  key={req.id}
                                  className="rounded-base border-2 border-border bg-secondary-background p-3 text-sm"
                                >
                                  <div className="mb-3 flex items-center gap-3">
                                    <div className="h-10 w-10 overflow-hidden rounded-full border-2 border-border bg-background flex items-center justify-center">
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

                  {/* My Posts Section - 3 Column Grid */}
                  <div className="mt-6">
                    <h2 className="text-2xl font-heading text-[var(--text)] mb-4">My Posts</h2>
                    {posts.length === 0 ? (
                      <Card className="border-4 border-[var(--border)] shadow-[6px_6px_0px_0px_rgba(0,0,0,0.2)]">
                        <CardContent className="p-6">
                          <p className="text-[var(--text)]/70 text-sm font-base text-center">No posts yet.</p>
                        </CardContent>
                      </Card>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {posts.map((post) => (
                          <Card
                            key={post.id}
                            className="border-4 border-[var(--border)] shadow-[6px_6px_0px_0px_rgba(0,0,0,0.2)] hover:shadow-[8px_8px_0px_0px_rgba(0,0,0,0.3)] hover:translate-x-0.5 hover:translate-y-0.5 transition-all cursor-pointer"
                            onClick={() => router.push(`/posts/${post.id}`)}
                          >
                            <CardContent className="p-0">
                              {/* Post Image or Content Preview */}
                              {post.image_path ? (
                                <div className="relative">
                                  <div className="aspect-square overflow-hidden">
                                    <img
                                      src={`${API_BASE}${post.image_path}`}
                                      alt="Post"
                                      className="w-full h-full object-cover"
                                    />
                                  </div>
                                  {post.content && (
                                    <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-3">
                                      <p className="text-white text-xs font-base line-clamp-2">
                                        {post.content}
                                      </p>
                                    </div>
                                  )}
                                </div>
                              ) : post.content ? (
                                <div className="aspect-square p-4 bg-[var(--secondary-background)] flex flex-col justify-center">
                                  <p className="text-sm font-base text-[var(--text)] line-clamp-8 text-left leading-relaxed">
                                    {post.content}
                                  </p>
                                </div>
                              ) : (
                                <div className="aspect-square bg-[var(--secondary-background)] flex items-center justify-center">
                                  <p className="text-xs text-[var(--text)]/50">No content</p>
                                </div>
                              )}
                              
                              {/* Post Footer - Compact */}
                              <div className="p-3 border-t-2 border-[var(--border)]/30 flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                  <ThumbsUp className="w-3 h-3 text-[var(--text)]/70" />
                                  <span className="text-xs font-base text-[var(--text)]/70">{post.likes_count ?? 0}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <MessageCircle className="w-3 h-3 text-[var(--text)]/70" />
                                  <span className="text-xs font-base text-[var(--text)]/70">0</span>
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
            <Dialog open={!!imagePreview} onOpenChange={() => setImagePreview(null)}>
              <DialogContent className="max-w-4xl border-4 border-[var(--border)] bg-[var(--foreground)] p-0">
                {imagePreview && (
                  <div className="relative">
                    <button
                      onClick={() => setImagePreview(null)}
                      className="absolute top-4 right-4 z-10 w-10 h-10 bg-[var(--main)] text-[var(--background)] border-2 border-[var(--border)] rounded-base flex items-center justify-center hover:translate-x-0.5 hover:translate-y-0.5 transition-transform shadow-[2px_2px_0px_0px_rgba(0,0,0,0.2)]"
                    >
                      <X className="w-5 h-5" />
                    </button>
                    <img
                      src={imagePreview.url}
                      alt="Post preview"
                      className="w-full h-auto max-h-[80vh] object-contain"
                    />
                  </div>
                )}
              </DialogContent>
            </Dialog>
          </SidebarProvider>
        );
      })()}
    </ProtectedRoute>
  );
}
