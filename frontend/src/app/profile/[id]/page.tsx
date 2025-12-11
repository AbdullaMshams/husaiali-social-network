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
import { ThumbsUp, ThumbsDown, MessageCircle, Mail } from "lucide-react";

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
    isMutualFollow: boolean;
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
                            <div className="flex items-center gap-2">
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
                              {/* Message button - only active when mutual follow */}
                              <Button
                                size="sm"
                                variant={context.isMutualFollow ? "default" : "neutral"}
                                disabled={!context.isMutualFollow}
                                onClick={() => router.push(`/chats?userId=${profile.id}`)}
                                title={context.isMutualFollow ? "Send a message" : "You must follow each other to message"}
                              >
                                <Mail className="w-4 h-4 mr-1" />
                                Message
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

                  {/* Posts Section - Full Post Design */}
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
                        <div className="space-y-6">
                          {posts.map((post) => (
                            <Card
                              key={post.id}
                              className="border-4 border-border shadow-[6px_6px_0px_0px_rgba(0,0,0,0.2)] hover:shadow-[8px_8px_0px_0px_rgba(0,0,0,0.3)] hover:translate-x-0.5 hover:translate-y-0.5 transition-all"
                            >
                              <CardContent className="p-6 space-y-4">
                                {/* Post Header */}
                                <div className="flex items-center justify-between pb-4 border-b-2 border-border/30">
                                  <div className="flex items-center gap-4">
                                    {/* User Avatar - Clickable */}
                                    <button
                                      onClick={() => router.push(`/profile/${post.user_id}`)}
                                      className="flex items-center gap-4 hover:opacity-80 transition-opacity"
                                    >
                                      <div className="w-12 h-12 rounded-base border-2 border-[var(--border)] overflow-hidden">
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
                                    className={`px-3 py-1.5 rounded-base border-2 border-[var(--border)] text-xs font-heading shadow-[2px_2px_0px_0px_rgba(0,0,0,0.1)] ${
                                      post.visibility === 'public'
                                        ? 'bg-green-500 text-white'
                                        : post.visibility === 'followers'
                                        ? 'bg-yellow-500 text-white'
                                        : 'bg-purple-500 text-white'
                                    }`}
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
                                          ? 'bg-[var(--main)] text-[var(--background)]'
                                          : 'bg-[var(--background)] text-[var(--text)] hover:bg-[var(--secondary-background)]'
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
                                          : 'bg-[var(--background)] text-[var(--text)] hover:bg-[var(--secondary-background)]'
                                      } hover:translate-x-0.5 hover:translate-y-0.5 shadow-[2px_2px_0px_0px_rgba(0,0,0,0.2)] hover:shadow-none`}
                                    >
                                      <ThumbsDown className="w-4 h-4" />
                                      <span>{post.dislikes_count ?? 0}</span>
                                    </button>

                                    {/* Comments Button */}
                                    <button
                                      onClick={() => router.push(`/posts/${post.id}`)}
                                      className="flex items-center gap-2 px-3 py-2 border-2 border-[var(--border)] rounded-base font-heading text-sm bg-[var(--background)] text-[var(--text)] hover:bg-[var(--secondary-background)] hover:translate-x-0.5 hover:translate-y-0.5 transition-all shadow-[2px_2px_0px_0px_rgba(0,0,0,0.2)] hover:shadow-none"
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
            
          </SidebarProvider>
        );
      })()}
    </ProtectedRoute>
  );
}
