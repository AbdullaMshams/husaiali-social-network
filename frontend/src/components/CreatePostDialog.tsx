'use client';

import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

type Visibility = 'public' | 'followers' | 'private';

interface CreatePostDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPostCreated: () => void;
}

type Follower = {
  id: number;
  first_name?: string;
  last_name?: string;
  nickname?: string;
};

const BACKEND = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8082';

export default function CreatePostDialog({ open, onOpenChange, onPostCreated }: CreatePostDialogProps) {
  const [content, setContent] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('public');
  const [image, setImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [followers, setFollowers] = useState<Follower[]>([]);
  const [allowedFollowerIds, setAllowedFollowerIds] = useState<number[]>([]);

  // Load followers for private posts
  useEffect(() => {
    if (open && visibility === 'private') {
      loadFollowers();
    }
  }, [open, visibility]);

  async function loadFollowers() {
    try {
      const sessionRes = await fetch(`${BACKEND}/api/session`, {
        credentials: 'include',
      });
      if (!sessionRes.ok) return;
      const session = await sessionRes.json();
      const userId = session.id || session.user?.id || session.user?.user_id || session.userId;
      
      if (!userId) return;

      const res = await fetch(`${BACKEND}/api/users/${userId}/followers`, {
        method: 'GET',
        credentials: 'include',
      });
      if (!res.ok) return;
      const data = await res.json();
      setFollowers(data || []);
    } catch (err) {
      console.error('Failed to load followers:', err);
    }
  }

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setImage(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleRemoveImage = () => {
    setImage(null);
    setImagePreview(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim() && !image) {
      setError('Please add some content or an image');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("content", content);
      form.append("visibility", visibility);
      if (image) form.append("image", image);

      if (visibility === 'private' && allowedFollowerIds.length > 0) {
        form.append('allowed_followers', allowedFollowerIds.join(','));
      }

      const res = await fetch(`${BACKEND}/api/posts`, {
        method: "POST",
        body: form,
        credentials: "include",
      });
      if (!res.ok) throw new Error(`Create error: ${res.status}`);
      
      // Reset form
      setContent("");
      setImage(null);
      setImagePreview(null);
      setVisibility("public");
      setAllowedFollowerIds([]);
      setError(null);
      
      onPostCreated();
      onOpenChange(false);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Failed to create post";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto border-4 border-[var(--border)] bg-[var(--foreground)]">
        <DialogHeader>
          <DialogTitle className="text-2xl font-heading text-[var(--text)]">Create a Post</DialogTitle>
          <DialogDescription className="text-[var(--text)]/70 font-base">
            Share what's on your mind with the community
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="p-4 bg-red-100 border-4 border-red-600 rounded-base shadow-[4px_4px_0px_0px_rgba(220,38,38,0.3)]">
              <p className="text-sm font-base text-red-800 font-bold">{error}</p>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="content" className="font-heading text-[var(--text)]">
              Content
            </Label>
            <textarea
              id="content"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="What's on your mind?"
              rows={6}
              className="w-full px-4 py-3 bg-[var(--background)] text-[var(--text)] border-2 border-[var(--border)] rounded-base font-base focus:outline-none focus:ring-2 focus:ring-[var(--main)] resize-none"
            />
          </div>

          <div className="space-y-2">
            <Label className="font-heading text-[var(--text)]">Visibility</Label>
            <select
              value={visibility}
              onChange={(e) => {
                const v = e.target.value as Visibility;
                setVisibility(v);
                if (v !== 'private') {
                  setAllowedFollowerIds([]);
                }
              }}
              className="w-full px-4 py-3 bg-[var(--background)] border-2 border-[var(--border)] rounded-base font-base text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--main)]"
            >
              <option value="public">Public</option>
              <option value="followers">Followers</option>
              <option value="private">Private (selected followers)</option>
            </select>
          </div>

          {visibility === 'private' && (
            <div className="space-y-2">
              <Label className="font-heading text-sm text-[var(--text)]">
                Choose which followers can see this post:
              </Label>
              <div className="max-h-40 overflow-y-auto border-2 border-[var(--border)] rounded-base bg-[var(--background)] p-3">
                {followers.length === 0 ? (
                  <p className="text-xs font-base text-[var(--text)]/70">
                    You have no followers yet.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {followers.map((f) => {
                      const label =
                        f.nickname || `${f.first_name ?? ''} ${f.last_name ?? ''}`.trim() ||
                        `User ${f.id}`;
                      const checked = allowedFollowerIds.includes(f.id);
                      return (
                        <li key={f.id}>
                          <label className="flex items-center gap-2 text-sm font-base text-[var(--text)] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                setAllowedFollowerIds((prev) =>
                                  e.target.checked
                                    ? [...prev, f.id]
                                    : prev.filter((id) => id !== f.id)
                                );
                              }}
                              className="w-4 h-4 border-2 border-[var(--border)] rounded-base"
                            />
                            <span>{label}</span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          )}

          <div className="space-y-2">
            {imagePreview ? (
              <>
                <div className="relative">
                  <img
                    src={imagePreview}
                    alt="Preview"
                    className="w-full max-h-64 object-contain rounded-base border-2 border-[var(--border)]"
                  />
                  <button
                    type="button"
                    onClick={handleRemoveImage}
                    className="absolute top-2 right-2 px-3 py-1 bg-red-500 text-white border-2 border-[var(--border)] rounded-base font-heading text-sm hover:translate-x-0.5 hover:translate-y-0.5 transition-transform shadow-[2px_2px_0px_0px_rgba(0,0,0,0.2)]"
                  >
                    Remove
                  </button>
                </div>
                <Label htmlFor="image" className="font-heading text-[var(--text)] text-sm">
                  Image (optional)
                </Label>
                <label className="inline-block px-4 py-2 bg-[var(--background)] border-2 border-[var(--border)] rounded-base font-heading cursor-pointer hover:translate-x-1 hover:translate-y-1 transition-transform shadow-[2px_2px_0px_0px_rgba(0,0,0,0.2)] hover:shadow-none">
                  <input
                    id="image"
                    type="file"
                    accept="image/png,image/jpeg,image/gif"
                    onChange={handleImageChange}
                    className="hidden"
                  />
                  Change Image
                </label>
              </>
            ) : (
              <>
                <Label htmlFor="image" className="font-heading text-[var(--text)]">
                  Image (optional)
                </Label>
                <label className="inline-block px-4 py-2 bg-[var(--background)] border-2 border-[var(--border)] rounded-base font-heading cursor-pointer hover:translate-x-1 hover:translate-y-1 transition-transform shadow-[2px_2px_0px_0px_rgba(0,0,0,0.2)] hover:shadow-none">
                  <input
                    id="image"
                    type="file"
                    accept="image/png,image/jpeg,image/gif"
                    onChange={handleImageChange}
                    className="hidden"
                  />
                  Add Image
                </label>
              </>
            )}
          </div>

          <div className="flex gap-3 pt-4 border-t-2 border-[var(--border)]/30">
            <Button
              type="button"
              variant="neutral"
              onClick={() => {
                setContent("");
                setImage(null);
                setImagePreview(null);
                setVisibility("public");
                setAllowedFollowerIds([]);
                setError(null);
                onOpenChange(false);
              }}
              disabled={loading}
              className="flex-1"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={loading || (!content.trim() && !image)}
              className="flex-1"
            >
              {loading ? 'Posting...' : 'Post'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
