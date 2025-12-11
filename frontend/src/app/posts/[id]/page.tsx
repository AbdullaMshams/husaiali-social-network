'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { SidebarProvider, SidebarInset } from '@/components/ui/sidebar';
import AppSidebar from '@/components/AppSidebar';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ThumbsUp, ThumbsDown, ArrowLeft } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import ProtectedRoute from '@/components/ProtectedRoute';
import { getAvatarUrl } from '@/lib/avatar';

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
  user?: {
    id: number;
    first_name: string;
    last_name: string;
    nickname?: string;
    avatar?: string;
  };
};

type Comment = {
  id: number;
  post_id: number;
  user_id: number;
  content: string;
  created_at: string;
  author_first_name?: string;
  author_last_name?: string;
  author_nickname?: string;
  author_avatar?: string;
};

const BACKEND = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8082';

export default function PostDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { user: currentUser } = useAuth();
  const postId = params.id ? parseInt(params.id as string) : null;

  const [post, setPost] = useState<Post | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [commentInput, setCommentInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submittingComment, setSubmittingComment] = useState(false);
  const [reacting, setReacting] = useState(false);

  useEffect(() => {
    if (!postId) {
      setError('Invalid post ID');
      setLoading(false);
      return;
    }
    loadPost();
    loadComments();
  }, [postId]);

  async function loadPost() {
    if (!postId) return;
    try {
      const res = await fetch(`${BACKEND}/api/posts/${postId}`, {
        method: 'GET',
        credentials: 'include',
      });
      if (!res.ok) throw new Error(`Post error: ${res.status}`);
      const data: Post = await res.json();
      
      // Ensure viewer_reaction is properly set (handle null, undefined, and empty string)
      const postData: Post = {
        ...data,
        viewer_reaction: (data.viewer_reaction === "like" || data.viewer_reaction === "dislike") 
          ? data.viewer_reaction 
          : "",
        likes_count: data.likes_count ?? 0,
        dislikes_count: data.dislikes_count ?? 0,
      };
      
      // Fetch user info if not included
      if (!postData.user && postData.user_id) {
        try {
          const userRes = await fetch(`${BACKEND}/api/users/profile/${postData.user_id}`, {
            method: 'GET',
            credentials: 'include',
          });
          if (userRes.ok) {
            const userData = await userRes.json();
            postData.user = {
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
      
      setPost(postData);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Failed to load post';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }

  async function loadComments() {
    if (!postId) return;
    try {
      const res = await fetch(`${BACKEND}/api/posts/${postId}/comments?limit=100`, {
        method: 'GET',
        credentials: 'include',
      });
      if (!res.ok) throw new Error(`Comments error: ${res.status}`);
      const data: Comment[] = await res.json();
      
      // Comments already include author_first_name and author_last_name from backend
      // Enrich with avatar if needed
      const enrichedComments = await Promise.all(
        data.map(async (comment) => {
          if (!comment.author_avatar && comment.user_id) {
            try {
              const userRes = await fetch(`${BACKEND}/api/users/profile/${comment.user_id}`, {
                method: 'GET',
                credentials: 'include',
              });
              if (userRes.ok) {
                const userData = await userRes.json();
                return {
                  ...comment,
                  author_nickname: userData.profile.nickname || undefined,
                  author_avatar: userData.profile.avatarPath || undefined,
                };
              }
            } catch (err) {
              // Silently fail - we have name info already
            }
          }
          return comment;
        })
      );
      
      setComments(enrichedComments);
    } catch (e: unknown) {
      console.error('Failed to load comments:', e);
    }
  }

  async function reactToPost(reaction: "like" | "dislike" | "none") {
    if (!post || !postId) {
      console.error('Cannot react: post or postId is missing', { post: !!post, postId });
      return;
    }
    
    if (reacting) {
      console.log('Already reacting, ignoring click');
      return;
    }

    console.log('Reacting to post:', { postId, reaction });
    setReacting(true);
    
    try {
      const res = await fetch(`${BACKEND}/api/posts/${postId}/reactions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ reaction }),
      });
      
      if (!res.ok) {
        const errorText = await res.text();
        console.error('Reaction API error:', res.status, errorText);
        throw new Error(`Reaction error: ${res.status} - ${errorText}`);
      }
      
      // The backend returns the updated post, but we'll reload to ensure consistency
      // Reload post to get updated counts and reaction state from backend
      const updatedRes = await fetch(`${BACKEND}/api/posts/${postId}`, {
        method: 'GET',
        credentials: 'include',
      });
      
      if (updatedRes.ok) {
        const updatedData: Post = await updatedRes.json();
        
        // Preserve user info from current post if not in updated data
        const userInfo = updatedData.user || post.user;
        
        // If user info is missing, fetch it
        let finalUserInfo = userInfo;
        if (!finalUserInfo && updatedData.user_id) {
          try {
            const userRes = await fetch(`${BACKEND}/api/users/profile/${updatedData.user_id}`, {
              method: 'GET',
              credentials: 'include',
            });
            if (userRes.ok) {
              const userData = await userRes.json();
              finalUserInfo = {
                id: userData.profile.id,
                first_name: userData.profile.firstName,
                last_name: userData.profile.lastName,
                nickname: userData.profile.nickname || undefined,
                avatar: userData.profile.avatarPath || undefined,
              };
            }
          } catch (err) {
            console.error('Failed to load user info:', err);
            // Fallback to existing user info
            finalUserInfo = post.user;
          }
        }
        
        setPost({
          ...updatedData,
          user: finalUserInfo, // Preserve user info
          viewer_reaction: (updatedData.viewer_reaction === "like" || updatedData.viewer_reaction === "dislike") 
            ? updatedData.viewer_reaction 
            : "",
          likes_count: updatedData.likes_count ?? 0,
          dislikes_count: updatedData.dislikes_count ?? 0,
        });
        console.log('Post updated successfully after reaction');
      } else {
        console.error('Failed to reload post after reaction:', updatedRes.status);
        // Still reload the post even if the second fetch fails
        await loadPost();
      }
    } catch (e: unknown) {
      const errorMsg = e instanceof Error ? e.message : 'Unknown error';
      console.error('Error reacting to post:', errorMsg, e);
      // Revert on error by reloading
      await loadPost();
    } finally {
      setReacting(false);
    }
  }

  async function submitComment() {
    if (!commentInput.trim() || !postId) return;
    setSubmittingComment(true);
    try {
      const res = await fetch(`${BACKEND}/api/posts/${postId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ content: commentInput.trim() }),
      });
      if (!res.ok) throw new Error(`Comment error: ${res.status}`);
      const created: Comment = await res.json();
      setComments((prev) => [created, ...prev]);
      setCommentInput("");
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Failed to add comment";
      setError(msg);
    } finally {
      setSubmittingComment(false);
    }
  }

  async function deleteComment(commentId: number) {
    if (!postId) return;
    try {
      const res = await fetch(`${BACKEND}/api/posts/${postId}/comments/${commentId}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok && res.status !== 204) throw new Error(`Delete error: ${res.status}`);
      setComments((prev) => prev.filter((c) => c.id !== commentId));
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Failed to delete comment";
      setError(msg);
    }
  }

  if (loading) {
    return (
      <ProtectedRoute>
        <SidebarProvider>
          <AppSidebar />
          <SidebarInset>
            <div className="min-h-screen flex items-center justify-center bg-[var(--background)]">
              <div className="animate-spin rounded-full h-12 w-12 border-b-4 border-[var(--main)]"></div>
            </div>
          </SidebarInset>
        </SidebarProvider>
      </ProtectedRoute>
    );
  }

  if (error && !post) {
    return (
      <ProtectedRoute>
        <SidebarProvider>
          <AppSidebar />
          <SidebarInset>
            <div className="min-h-screen flex items-center justify-center bg-[var(--background)] p-6">
              <Card className="border-4 border-[var(--border)] shadow-[6px_6px_0px_0px_rgba(0,0,0,0.2)]">
                <CardContent className="p-6 text-center">
                  <p className="text-red-600 font-base mb-4">{error}</p>
                  <Button onClick={() => router.push('/')} variant="default">
                    <ArrowLeft className="w-4 h-4 mr-2" />
                    Back to Home
                  </Button>
                </CardContent>
              </Card>
            </div>
          </SidebarInset>
        </SidebarProvider>
      </ProtectedRoute>
    );
  }

  if (!post) return null;

  return (
    <ProtectedRoute>
      <SidebarProvider>
        <AppSidebar />
        <SidebarInset>
          <div className="min-h-screen bg-[var(--background)] p-6">
            <div className="max-w-7xl mx-auto">
              {/* Back Button */}
              <Button
                onClick={() => router.push('/')}
                variant="neutral"
                className="mb-6"
              >
                <ArrowLeft className="w-4 h-4 mr-2" />
                Back to Home
              </Button>

              {/* Two Column Layout */}
              <div className="grid grid-cols-1 lg:grid-cols-[3fr_2fr] gap-6">
                {/* Post Container (3/5) */}
                <div>
                  <Card className="border-4 border-[var(--border)] shadow-[6px_6px_0px_0px_rgba(0,0,0,0.2)]">
                    <CardContent className="p-6 space-y-4">
                      {/* Post Header */}
                      <div className="flex items-center justify-between pb-4 border-b-2 border-[var(--border)]/30">
                        <div className="flex items-center gap-4">
                          {/* User Avatar */}
                          <div className="w-12 h-12 rounded-base border-2 border-[var(--border)] overflow-hidden">
                            <img
                              src={getAvatarUrl(
                                post.user?.avatar,
                                post.user?.first_name || '',
                                post.user?.last_name || '',
                                BACKEND
                              )}
                              alt="User avatar"
                              className="w-full h-full object-cover"
                            />
                          </div>
                          {/* User Info */}
                          <div>
                            <p className="font-heading text-[var(--text)]">
                              {post.user?.first_name} {post.user?.last_name}
                            </p>
                            <p className="text-xs font-base text-[var(--text)]/70">
                              @{post.user?.nickname || `user_${post.user_id}`}
                            </p>
                          </div>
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
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              const newReaction = post.viewer_reaction === "like" ? "none" : "like";
                              reactToPost(newReaction);
                            }}
                            disabled={reacting || !post}
                            className={`flex items-center gap-2 px-3 py-2 border-2 border-[var(--border)] rounded-base font-heading text-sm transition-all ${
                              post.viewer_reaction === "like"
                                ? 'bg-[var(--main)] text-[var(--background)]'
                                : 'bg-[var(--background)] text-[var(--text)] hover:bg-[var(--secondary-background)]'
                            } hover:translate-x-0.5 hover:translate-y-0.5 shadow-[2px_2px_0px_0px_rgba(0,0,0,0.2)] hover:shadow-none disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:translate-x-0 disabled:hover:translate-y-0`}
                          >
                            <ThumbsUp className="w-4 h-4" />
                            <span>{post.likes_count ?? 0}</span>
                          </button>

                          {/* Dislike Button */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              const newReaction = post.viewer_reaction === "dislike" ? "none" : "dislike";
                              reactToPost(newReaction);
                            }}
                            disabled={reacting || !post}
                            className={`flex items-center gap-2 px-3 py-2 border-2 border-[var(--border)] rounded-base font-heading text-sm transition-all ${
                              post.viewer_reaction === "dislike"
                                ? 'bg-red-500 text-white'
                                : 'bg-[var(--background)] text-[var(--text)] hover:bg-[var(--secondary-background)]'
                            } hover:translate-x-0.5 hover:translate-y-0.5 shadow-[2px_2px_0px_0px_rgba(0,0,0,0.2)] hover:shadow-none disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:translate-x-0 disabled:hover:translate-y-0`}
                          >
                            <ThumbsDown className="w-4 h-4" />
                            <span>{post.dislikes_count ?? 0}</span>
                          </button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </div>

                {/* Comments Container (2/5) */}
                <div>
                  <Card className="border-4 border-[var(--border)] shadow-[6px_6px_0px_0px_rgba(0,0,0,0.2)] sticky top-6">
                    <CardContent className="p-6 space-y-4">
                      <h2 className="text-xl font-heading text-[var(--text)] mb-4">
                        Comments ({comments.length})
                      </h2>

                      {/* Comment Input */}
                      <div className="space-y-2 pb-4 border-b-2 border-[var(--border)]/30">
                        <Input
                          placeholder="Add a comment..."
                          value={commentInput}
                          onChange={(e) => setCommentInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault();
                              submitComment();
                            }
                          }}
                          className="border-2 border-[var(--border)] rounded-base"
                        />
                        <Button
                          onClick={submitComment}
                          disabled={!commentInput.trim() || submittingComment}
                          className="w-full"
                        >
                          {submittingComment ? 'Posting...' : 'Post Comment'}
                        </Button>
                      </div>

                      {/* Comments List */}
                      <div className="space-y-3 max-h-[600px] overflow-y-auto">
                        {comments.length === 0 ? (
                          <p className="text-sm font-base text-[var(--text)]/70 text-center py-8">
                            No comments yet. Be the first to comment!
                          </p>
                        ) : (
                          comments.map((comment) => {
                            const isCommentOwner = currentUser?.id === comment.user_id;
                            return (
                              <div
                                key={comment.id}
                                className="p-4 bg-[var(--secondary-background)] border-2 border-[var(--border)] rounded-base space-y-2"
                              >
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-2">
                                    <div className="w-8 h-8 rounded-base border-2 border-[var(--border)] overflow-hidden">
                                      <img
                                        src={getAvatarUrl(
                                          comment.author_avatar,
                                          comment.author_first_name || '',
                                          comment.author_last_name || '',
                                          BACKEND
                                        )}
                                        alt="Commenter avatar"
                                        className="w-full h-full object-cover"
                                      />
                                    </div>
                                    <div>
                                      <p className="text-sm font-heading text-[var(--text)]">
                                        {comment.author_first_name
                                          ? `${comment.author_first_name} ${comment.author_last_name || ''}`.trim()
                                          : `User ${comment.user_id}`}
                                      </p>
                                      <p className="text-xs font-base text-[var(--text)]/70">
                                        {new Date(comment.created_at).toLocaleDateString('en-US', {
                                          month: 'short',
                                          day: 'numeric',
                                          hour: '2-digit',
                                          minute: '2-digit',
                                        })}
                                      </p>
                                    </div>
                                  </div>
                                  {isCommentOwner && (
                                    <button
                                      onClick={() => deleteComment(comment.id)}
                                      className="px-2 py-1 text-xs font-heading text-red-600 border-2 border-red-500 rounded-base hover:bg-red-50 transition-colors"
                                    >
                                      Delete
                                    </button>
                                  )}
                                </div>
                                <p className="text-sm font-base text-[var(--text)] whitespace-pre-wrap">
                                  {comment.content}
                                </p>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </div>
            </div>

          </div>
        </SidebarInset>
      </SidebarProvider>
    </ProtectedRoute>
  );
}
