'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { SidebarProvider, SidebarInset } from '@/components/ui/sidebar';
import AppSidebar from '@/components/AppSidebar';
import { Card, CardContent } from '@/components/ui/card';
import { getSessionUser, type SessionUser } from '@/lib/api/auth';
import ProtectedRoute from '@/components/ProtectedRoute';
import { getUserChats, getPrivateChats, type ChatGroup, type PrivateChat } from '@/services/chatService';
import { getAllGroups, requestJoinGroup, type Group } from '@/services/groupService';
import Link from 'next/link';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { toast } from 'sonner';
import LandingPage from '@/components/AuthPage/LandingPage';
import CreatePostDialog from '@/components/CreatePostDialog';
import { ThumbsUp, ThumbsDown, MessageCircle, X } from 'lucide-react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { getAvatarUrl } from '@/lib/avatar';
import HomeNavbar from '@/components/HomeNavbar';

type Visibility = 'public' | 'followers' | 'private';

type Post = {
  id: number;
  user_id: number;
  content?: string;
  image_path?: string;
  visibility: Visibility;
  created_at: string;
  likes_count?: number;
  dislikes_count?: number;
  viewer_reaction?: "like" | "dislike" | "";
  comments_count?: number;
  user?: {
    id: number;
    first_name: string;
    last_name: string;
    nickname?: string;
    avatar?: string;
  };
};

// Combined chat type for unified display
type CombinedChat = (ChatGroup & { chatType: 'group' }) | (PrivateChat & { chatType: 'private', id: number, title: string });

const BACKEND = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8082';

// Helper function to get initials from group title (max 3 letters)
const getGroupInitials = (title: string): string => {
  return title
    .split(' ')
    .map(word => word.charAt(0).toUpperCase())
    .join('')
    .slice(0, 3);
};

export default function HomePage() {
  const router = useRouter();
  const [posts, setPosts] = useState<Post[]>([]);
  const [currentUser, setCurrentUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [createPostOpen, setCreatePostOpen] = useState(false);
  const [imagePreview, setImagePreview] = useState<{ url: string; postId: number } | null>(null);

  // Recent chats state
  const [recentChats, setRecentChats] = useState<CombinedChat[]>([]);
  const [loadingChats, setLoadingChats] = useState(false);

  // Popular communities state
  const [popularCommunities, setPopularCommunities] = useState<Group[]>([]);
  const [loadingCommunities, setLoadingCommunities] = useState(false);
  const [joiningGroupId, setJoiningGroupId] = useState<number | null>(null);

  // Load recent chats
  async function loadRecentChats() {
    try {
      setLoadingChats(true);
      const [groupData, privateData] = await Promise.all([
        getUserChats(),
        getPrivateChats()
      ]);

      // Combine and sort by last message time
      const combined: CombinedChat[] = [
        ...groupData.map(chat => ({ ...chat, chatType: 'group' as const })),
        ...privateData.map(chat => ({
          ...chat,
          chatType: 'private' as const,
          id: chat.user_id,
          title: chat.nickname || `${chat.first_name} ${chat.last_name}`,
        })),
      ];

      // Sort by last_message_time (most recent first) and limit to 3
      const sorted = combined
        .sort((a, b) => {
          const timeA = a.last_message_time ? new Date(a.last_message_time).getTime() : 0;
          const timeB = b.last_message_time ? new Date(b.last_message_time).getTime() : 0;
          return timeB - timeA;
        })
        .slice(0, 3);

      setRecentChats(sorted);
    } catch (err) {
      console.error('Failed to load recent chats:', err);
    } finally {
      setLoadingChats(false);
    }
  }

  // Load popular communities
  async function loadPopularCommunities() {
    try {
      setLoadingCommunities(true);

      // Fetch both all groups and user's groups in parallel
      const [allGroups, userGroupChats] = await Promise.all([
        getAllGroups(),
        getUserChats()
      ]);

      // Get IDs of groups the user is already a member of
      const userGroupIds = new Set(userGroupChats.map(chat => chat.id));

      // Filter out groups the user is already part of
      const nonMemberGroups = allGroups.filter(group => !userGroupIds.has(group.id));

      // Sort by member_count (most members first) and limit to 4
      const sorted = nonMemberGroups
        .sort((a, b) => b.member_count - a.member_count)
        .slice(0, 4);

      setPopularCommunities(sorted);
    } catch (err) {
      console.error('Failed to load popular communities:', err);
    } finally {
      setLoadingCommunities(false);
    }
  }

  // Handle join request
  async function handleJoinRequest(groupId: number) {
    try {
      setJoiningGroupId(groupId);
      await requestJoinGroup(groupId);

      // Show success message
      toast.success('Join request sent successfully!', {
        description: 'The group owner will review your request.',
      });
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);

      // Check if it's a duplicate request error
      if (errorMessage.includes('already have a pending join request') ||
          errorMessage.includes('already') ||
          errorMessage.includes('pending')) {
        toast.error('Request already sent', {
          description: 'You have already sent a join request to this group.',
        });
      } else if (errorMessage.includes('already a member')) {
        toast.error('Already a member', {
          description: 'You are already a member of this group.',
        });
      } else {
        // Only log unexpected errors
        console.error('Failed to send join request:', err);
        toast.error('Failed to send join request', {
          description: 'Please try again later.',
        });
      }
    } finally {
      setJoiningGroupId(null);
    }
  }

  // Load current user
  useEffect(() => {
    async function loadUser() {
      try {
        const user = await getSessionUser();
        setCurrentUser(user);
        // Load recent chats and popular communities after getting user
        if (user) {
          loadRecentChats();
          loadPopularCommunities();
        }
      } catch (err) {
        console.error('Not authenticated:', err);
        setCurrentUser(null);
      } finally {
        setCheckingAuth(false);
      }
    }
    loadUser();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Shared function to load and enrich posts
  const loadFeed = async () => {
    if (!currentUser) return;
    
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`${BACKEND}/api/posts/feed?limit=50`, {
        method: 'GET',
        cache: 'no-store',
        credentials: 'include',
      });
      if (!res.ok) throw new Error(`Feed error: ${res.status}`);
      const data: Post[] = await res.json();
      
      // Enrich posts with user info (batch fetch unique user IDs)
      const uniqueUserIds = [...new Set(data.map(p => p.user_id).filter(Boolean))];
      const userMap = new Map();
      
      await Promise.all(
        uniqueUserIds.map(async (userId) => {
          try {
            const userRes = await fetch(`${BACKEND}/api/users/profile/${userId}`, {
              method: 'GET',
              credentials: 'include',
            });
            if (userRes.ok) {
              const userData = await userRes.json();
              userMap.set(userId, {
                id: userData.profile.id,
                first_name: userData.profile.firstName,
                last_name: userData.profile.lastName,
                nickname: userData.profile.nickname || undefined,
                avatar: userData.profile.avatarPath || undefined,
              });
            }
          } catch (err) {
            console.error(`Failed to load user info for ${userId}:`, err);
          }
        })
      );
      
      // Attach user info to posts
      const enrichedPosts = data.map(post => ({
        ...post,
        user: post.user || userMap.get(post.user_id),
        comments_count: post.comments_count || 0,
      }));
      
      setPosts(enrichedPosts);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Failed to load feed';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  // Load all posts feed (only when user is authenticated)
  useEffect(() => {
    if (!currentUser || checkingAuth) return;
    loadFeed();
  }, [currentUser, checkingAuth]);

  const handlePostCreated = () => {
    loadFeed();
  };

  async function reactToPost(postId: number, reaction: "like" | "dislike" | "none") {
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
      const res = await fetch(`${BACKEND}/api/posts/${postId}/reactions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ reaction }),
      });
      if (!res.ok) throw new Error(`Reaction error: ${res.status}`);
    } catch (e: unknown) {
      // Revert on error by reloading feed
      loadFeed();
    }
  }

  // Show landing page if not authenticated
  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-[var(--background)] flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-4 border-[var(--main)]"></div>
      </div>
    );
  }

  if (!currentUser) {
    return <LandingPage />;
  }

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <div className="min-h-screen bg-background relative">
          {/* Navbar - Full Width */}
          <HomeNavbar pageName="Home Feed" />
          <div className="max-w-7xl mx-auto">
            <div className="px-6 pb-6">
              {/* Create Post Button */}
              {currentUser && (
                <div className="flex justify-end mb-6">
                  <button 
                    onClick={() => setCreatePostOpen(true)}
                    className="px-6 py-3 bg-[var(--main)] text-[var(--background)] border-2 border-[var(--border)] rounded-base font-heading hover:translate-x-1 hover:translate-y-1 transition-transform shadow-[3px_3px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none"
                  >
                    Create Post
                  </button>
                </div>
              )}

            {/* Two Column Layout - Feed + Recent Chats */}
            <div className="flex gap-6">
              {/* Main Feed Content */}
              <div className="flex-1 max-w-4xl space-y-6">

            {/* Loading State */}
            {loading && (
              <div className="flex items-center justify-center py-12">
                <div className="animate-spin rounded-full h-12 w-12 border-b-4 border-main"></div>
              </div>
            )}

            {/* Error State */}
            {error && (
              <div className="p-6 bg-red-100 border-4 border-red-500 rounded-base shadow-[4px_4px_0px_0px_rgba(220,38,38,0.3)]">
                <p className="text-red-700 font-base">{error}</p>
              </div>
            )}

            {/* Empty State */}
            {!loading && posts.length === 0 && !error && (
              <div className="p-12 text-center bg-[var(--foreground)] border-4 border-[var(--border)] rounded-base shadow-[4px_4px_0px_0px_rgba(0,0,0,0.2)]">
                <p className="text-[var(--text)]/70 font-base text-lg">No posts yet. Be the first to post!</p>
                {currentUser && (
                  <button 
                    onClick={() => setCreatePostOpen(true)}
                    className="mt-6 px-6 py-3 bg-[var(--main)] text-[var(--background)] border-2 border-[var(--border)] rounded-base font-heading hover:translate-x-1 hover:translate-y-1 transition-transform shadow-[3px_3px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none"
                  >
                    Create Your First Post
                  </button>
                )}
              </div>
            )}

            {/* Posts Feed */}
            {!loading && posts.length > 0 && (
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
                                    BACKEND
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
                        <div 
                          className="rounded-base border-2 border-[var(--border)] overflow-hidden shadow-[3px_3px_0px_0px_rgba(0,0,0,0.1)] cursor-pointer hover:opacity-90 transition-opacity"
                          onClick={() => setImagePreview({ url: `${BACKEND}${post.image_path}`, postId: post.id })}
                        >
                          <img
                            src={`${BACKEND}${post.image_path}`}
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
                            onClick={() => reactToPost(post.id, post.viewer_reaction === "like" ? "none" : "like")}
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
                            onClick={() => reactToPost(post.id, post.viewer_reaction === "dislike" ? "none" : "dislike")}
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
                            <span>{post.comments_count ?? 0}</span>
                          </button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
              </div>

              {/* Recent Chats - Separate Column (Hidden on mobile, visible on lg screens) */}
              {currentUser && (
                <div className="hidden lg:block w-80 sticky top-6 self-start space-y-6">
                  {/* Recent Chats Card */}
                  <div className="bg-[var(--foreground)] border-4 border-border rounded-base shadow-[6px_6px_0px_0px_rgba(0,0,0,0.3)] p-4">
                    <div className="flex items-center justify-between mb-4">
                      <h2 className="text-xl font-heading text-[var(--text)]">Recent Chats</h2>
                      <button
                        onClick={() => router.push('/chats')}
                        className="text-xs font-base text-[var(--text-secondary)] hover:text-[var(--text)] underline"
                      >
                        View All
                      </button>
                    </div>

                    {loadingChats ? (
                      <div className="flex justify-center p-4">
                        <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-border"></div>
                      </div>
                    ) : recentChats.length === 0 ? (
                      <p className="text-[var(--text-secondary)] text-center p-4 font-base text-sm">
                        No recent chats
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {recentChats.map((chat) => (
                          <button
                            key={chat.id}
                            onClick={() => {
                              // Navigate to chats page with chat ID and type
                              console.log('🔍 Clicking on chat:', { id: chat.id, title: chat.title, type: chat.chatType });
                              const params = new URLSearchParams({
                                chatId: chat.id.toString(),
                                chatType: chat.chatType
                              });
                              const url = `/chats?${params.toString()}`;
                              console.log('🔍 Navigating to:', url);
                              router.push(url);
                            }}
                            className="w-full flex items-center gap-3 p-3 bg-background border-2 border-border rounded-base hover:translate-x-1 hover:translate-y-1 transition-all shadow-[3px_3px_0px_0px_rgba(0,0,0,0.2)] hover:shadow-none"
                          >
                            {/* Chat Avatar */}
                            <div className="w-10 h-10 rounded-base border-2 border-border/50 overflow-hidden flex-shrink-0">
                              {chat.chatType === 'group' && chat.cover_image ? (
                                <img
                                  src={`http://localhost:8082${chat.cover_image}`}
                                  alt={chat.title}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <div className="w-full h-full bg-gradient-to-br from-cyan-400 to-blue-500 flex items-center justify-center">
                                  <span className="text-white font-heading text-sm">
                                    {chat.title.charAt(0).toUpperCase()}
                                  </span>
                                </div>
                              )}
                            </div>

                            {/* Chat Info */}
                            <div className="flex-1 min-w-0 text-left">
                              <h3 className="font-heading text-sm text-[var(--text)] truncate">
                                {chat.title}
                              </h3>
                              <p className="text-xs font-base text-[var(--text-secondary)] truncate">
                                {chat.last_message || 'No messages'}
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Popular Communities Card */}
                  <div className="bg-[var(--foreground)] border-4 border-border rounded-base shadow-[6px_6px_0px_0px_rgba(0,0,0,0.3)] p-4">
                    <div className="flex items-center justify-between mb-4">
                      <h2 className="text-xl font-heading text-[var(--text)]">Popular Communities</h2>
                      <button
                        onClick={() => router.push('/groups')}
                        className="text-xs font-base text-[var(--text-secondary)] hover:text-[var(--text)] underline"
                      >
                        View All
                      </button>
                    </div>

                    {loadingCommunities ? (
                      <div className="flex justify-center p-4">
                        <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-border"></div>
                      </div>
                    ) : popularCommunities.length === 0 ? (
                      <p className="text-[var(--text-secondary)] text-center p-4 font-base text-sm">
                        No communities yet
                      </p>
                    ) : (
                      <div className="grid grid-cols-2 gap-3">
                        {popularCommunities.map((group) => (
                          <Popover key={group.id}>
                            <PopoverTrigger asChild>
                              <div className="relative cursor-pointer bg-[var(--foreground)] rounded-lg overflow-hidden border-4 border-border shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-[4px] hover:translate-y-[4px] hover:shadow-none transition-all duration-200">
                                {/* Banner Image */}
                                <div className="relative h-[60px] bg-gradient-to-br from-orange-500 to-orange-600">
                                  {group.cover_image && (
                                    <img
                                      src={`http://localhost:8082${group.cover_image}`}
                                      alt={group.title}
                                      className="w-full h-full object-cover"
                                    />
                                  )}
                                </div>

                                {/* Square Icon Overlay */}
                                <div className="absolute top-[36px] left-3 w-10 h-10 rounded-base border-4 border-[var(--foreground)] bg-main flex items-center justify-center overflow-hidden">
                                  {group.logo_image ? (
                                    <img
                                      src={`http://localhost:8082${group.logo_image}`}
                                      alt={group.title}
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <span className="text-[var(--background)] font-heading text-sm">
                                      {getGroupInitials(group.title)}
                                    </span>
                                  )}
                                </div>

                                {/* Content Section */}
                                <div className="p-3 pt-6">
                                  <h3 className="font-heading text-sm text-[var(--text)] mb-1 truncate">
                                    {group.title}
                                  </h3>
                                  <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                                    <div className="flex items-center gap-1">
                                      <div className="w-2 h-2 rounded-full bg-main"></div>
                                      <span>{group.member_count} {group.member_count === 1 ? 'member' : 'members'}</span>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            </PopoverTrigger>
                            <PopoverContent className="w-64 bg-background border-4 border-border rounded-base shadow-[8px_8px_0px_0px_rgba(0,0,0,0.3)] p-4">
                              <div className="space-y-3">
                                <div>
                                  <h3 className="font-heading text-lg text-[var(--text)] mb-1">{group.title}</h3>
                                  <p className="text-xs font-base text-[var(--text-secondary)]">
                                    {group.member_count} {group.member_count === 1 ? 'member' : 'members'}
                                  </p>
                                </div>
                                <p className="text-sm font-base text-[var(--text-secondary)]">
                                  {group.description}
                                </p>
                                <button
                                  onClick={() => handleJoinRequest(group.id)}
                                  disabled={joiningGroupId === group.id}
                                  className="w-full px-4 py-2 bg-main text-[var(--background)] border-2 border-border rounded-base font-heading hover:translate-x-1 hover:translate-y-1 transition-all shadow-[3px_3px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                  {joiningGroupId === group.id ? 'Sending Request...' : 'Request to Join'}
                                </button>
                              </div>
                            </PopoverContent>
                          </Popover>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
        </div>

        {/* Create Post Dialog */}
          <CreatePostDialog 
            open={createPostOpen} 
            onOpenChange={setCreatePostOpen}
            onPostCreated={handlePostCreated}
          />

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
        </SidebarInset>
      </SidebarProvider>
    );
  }