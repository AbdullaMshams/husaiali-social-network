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
  content: string;
  created_at: string;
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
      if (postsRes.ok) setPosts(await postsRes.json());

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
        const profileImageUrl = profile.avatarPath 
          ? `${API_BASE}${profile.avatarPath}` 
          : null;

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
                        <div className="mx-auto w-full max-w-[260px] aspect-square overflow-hidden rounded-base border-4 border-border bg-secondary-background md:w-2/5">
                          {profileImageUrl ? (
                            <img
                              src={profileImageUrl}
                              alt="Profile"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full items-center justify-center text-lg font-heading text-[var(--text)]">
                              {profile.firstName[0]}{profile.lastName[0]}
                            </div>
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

                  {/* Posts Section */}
                  {context.canView && (
                    <div className="mt-6">
                      <h2 className="text-2xl font-heading text-[var(--text)] mb-4">{profile.nickname ?? profile.firstName}'s Posts</h2>
                      <Card className="border-4 border-border shadow-shadow">
                        <CardContent className="p-6">
                          {posts.length === 0 ? (
                            <p className="text-[var(--text-secondary)] text-sm font-base">No posts yet.</p>
                          ) : (
                            <ul className="space-y-3">
                              {posts.map((p) => (
                                <li
                                  key={p.id}
                                  className="text-sm bg-secondary-background border-2 border-border rounded-base p-4 font-base text-[var(--text)]"
                                >
                                  {p.content}
                                </li>
                              ))}
                            </ul>
                          )}
                        </CardContent>
                      </Card>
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
