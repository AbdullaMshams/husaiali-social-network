"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import AppSidebar from "@/components/AppSidebar";
import { SidebarProvider, SidebarInset } from "@/components/ui/sidebar";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/AuthContext";
import ProtectedRoute from "@/components/ProtectedRoute";
import FollowersFollowingDialog from "@/components/FollowersFollowingDialog";
import { sendFollowRequest, unfollow } from "@/lib/api/follows";
import { getAvatarUrl } from "@/lib/avatar";
import { ThumbsUp, MessageCircle, X } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";

type ProfileResponse = {
  profile: {
    id: number;
    firstName: string;
    lastName: string;
    nickname?: string | null;
    aboutMe?: string | null;
    avatarPath?: string | null;
    isPublic: boolean;
    followersCount: number;
    followingCount: number;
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

const API_BASE = "http://localhost:8082";

export default function VisitedProfilePage() {
  const params = useParams();
  const router = useRouter();
  const { user: currentUser } = useAuth();
  const profileId = params.id ? parseInt(params.id as string) : null;

  const [data, setData] = useState<ProfileResponse | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [followersDialogOpen, setFollowersDialogOpen] = useState(false);
  const [followingDialogOpen, setFollowingDialogOpen] = useState(false);
  const [imagePreview, setImagePreview] = useState<{ url: string; postId: number } | null>(null);

  useEffect(() => {
    if (!profileId) {
      setError("Invalid profile ID");
      setLoading(false);
      return;
    }

    // Redirect if user tries to visit their own profile
    if (currentUser && currentUser.id === profileId) {
      router.push('/profile');
      return;
    }

    loadProfile();
  }, [profileId, currentUser, router]);

  const loadProfile = async () => {
    if (!profileId) return;
    
    setLoading(true);
    setError(null);
    try {
      const profileRes = await fetch(`${API_BASE}/api/users/profile/${profileId}`, {
        credentials: "include",
      });
      if (!profileRes.ok) throw new Error("Profile fetch failed");
      const profileData = await profileRes.json();
      setData(profileData);

      // Redirect if user is owner (shouldn't happen, but double check)
      if (profileData.context.isOwner) {
        router.push('/profile');
        return;
      }

      const postsRes = await fetch(`${API_BASE}/api/users/${profileId}/posts`, {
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

      setLoading(false);
    } catch (err: any) {
      setError(err.message);
      setLoading(false);
    }
  };

  const handleFollow = async () => {
    if (!data || !profileId) return;
    try {
      await sendFollowRequest(profileId);
      loadProfile(); // Reload to update follow status
    } catch (err) {
      console.error('Failed to follow user:', err);
    }
  };

  const handleUnfollow = async () => {
    if (!data || !profileId) return;
    try {
      await unfollow(profileId);
      loadProfile(); // Reload to update follow status
    } catch (err) {
      console.error('Failed to unfollow user:', err);
    }
  };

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
        const { profile, context } = data;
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
                        <div className="mx-auto w-full max-w-[260px] aspect-square overflow-hidden rounded-base border-4 border-[var(--border)] bg-[var(--secondary-background)] md:w-2/5">
                          <img
                            src={profileImageUrl}
                            alt="Profile"
                            className="w-full h-full object-cover"
                          />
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
                            {/* Follow/Unfollow button */}
                            {context.followStatus === "none" && (
                              <Button 
                                size="sm" 
                                variant="default"
                                onClick={handleFollow}
                              >
                                Follow
                              </Button>
                            )}
                            {context.followStatus === "pending" && (
                              <Button 
                                size="sm" 
                                variant="neutral"
                                disabled
                              >
                                Pending
                              </Button>
                            )}
                            {context.followStatus === "accepted" && (
                              <Button 
                                size="sm" 
                                variant="neutral"
                                onClick={handleUnfollow}
                              >
                                Unfollow
                              </Button>
                            )}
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

                          {context.canView && (
                            <p className="text-sm text-[var(--text-secondary)] font-base">
                              {profile.aboutMe ??
                                "No bio available."}
                            </p>
                          )}
                          {!context.canView && (
                            <p className="text-sm text-[var(--text-secondary)] font-base italic">
                              This profile is private. Follow to see more.
                            </p>
                          )}
                        </div>
                      </CardContent>
                    </Card>

                    {/* Empty space where privacy/pending would be for owner */}
                    <div className="flex flex-col gap-6">
                      <Card className="border-4 border-border shadow-shadow">
                        <CardContent className="p-4">
                          <p className="text-sm text-[var(--text)]/70 font-base text-center">
                            Viewing {profile.nickname ?? profile.firstName}'s profile
                          </p>
                        </CardContent>
                      </Card>
                    </div>
                  </div>

                  {/* Posts Section - 3 Column Grid */}
                  {context.canView && (
                    <div className="mt-6">
                      <h2 className="text-2xl font-heading text-[var(--text)] mb-4">{profile.nickname ?? profile.firstName}'s Posts</h2>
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
                  )}
                </div>
              </div>
            </SidebarInset>

            {/* Dialogs */}
            {profile && (
              <>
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
