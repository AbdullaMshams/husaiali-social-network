'use client';

import { useRef, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';

interface RegisterStep3Props {
  formData: any;
  updateField: (field: string, value: any) => void;
  disabled: boolean;
}

export default function RegisterStep3({
  formData,
  updateField,
  disabled,
}: RegisterStep3Props) {
  const [preview, setPreview] = useState<string>(formData.avatarUrl || '');
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const initials = `${formData.firstName?.[0] || 'A'}${formData.lastName?.[0] || 'A'}`.toUpperCase();

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      // Create preview
      const reader = new FileReader();
      reader.onload = (event) => {
        const result = event.target?.result as string;
        setPreview(result);
      };
      reader.readAsDataURL(file);

      // Upload to backend
      const formData = new FormData();
      formData.append('avatar', file);

      const res = await fetch('http://localhost:8082/api/uploads/avatar', {
        method: 'POST',
        body: formData,
        credentials: 'include',
      });

      if (!res.ok) throw new Error('Upload failed');

      const data = await res.json();
      updateField('avatarUrl', data.url);
    } catch (err) {
      console.error('Upload error:', err);
      setPreview('');
    } finally {
      setUploading(false);
    }
  };

  const handleGenerateInitials = async () => {
    setUploading(true);
    try {
      // Get main color from CSS variable
      const mainColor = typeof window !== 'undefined' 
        ? getComputedStyle(document.documentElement).getPropertyValue('--main').trim() || '#EB6D00'
        : '#EB6D00';
      const textColor = typeof window !== 'undefined'
        ? getComputedStyle(document.documentElement).getPropertyValue('--background').trim() || '#1f1f1f'
        : '#1f1f1f';
      
      // Generate initials SVG
      const svg = `
        <svg xmlns="http://www.w3.org/2000/svg" width="256" height="256">
          <rect width="100%" height="100%" fill="${mainColor}"/>
          <text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle"
            font-family="system-ui, -apple-system, Segoe UI" font-size="96" font-weight="bold" fill="${textColor}">${initials}</text>
        </svg>
      `;

      const blob = new Blob([svg], { type: 'image/svg+xml' });
      const file = new File([blob], `${initials}-avatar.svg`, { type: 'image/svg+xml' });

      // Upload
      const formData = new FormData();
      formData.append('avatar', file);

      const res = await fetch('http://localhost:8082/api/uploads/avatar', {
        method: 'POST',
        body: formData,
        credentials: 'include',
      });

      if (!res.ok) throw new Error('Upload failed');

      const data = await res.json();
      updateField('avatarUrl', data.url);

      // Generate preview
      const reader = new FileReader();
      reader.onload = (event) => {
        setPreview(event.target?.result as string);
      };
      reader.readAsDataURL(blob);
    } catch (err) {
      console.error('Generate error:', err);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-5">
      <h2 className="text-2xl font-heading text-[var(--text)]">Add Your Avatar</h2>
      <p className="text-sm text-[var(--text)]/70 font-base">Optional - upload a photo or we'll use your initials</p>

      {/* Avatar Preview */}
      <div className="flex items-center gap-6">
        {/* Preview Box */}
        <div className="relative h-24 w-24 rounded-base border-4 border-[var(--border)] overflow-hidden bg-[var(--secondary-background)] shadow-[4px_4px_0px_0px_rgba(0,0,0,0.2)]">
          {preview ? (
            <img src={preview} alt="Avatar preview" className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-[var(--main)]">
              <span className="text-2xl font-heading font-bold text-[var(--background)]">{initials}</span>
            </div>
          )}
        </div>

        {/* Upload Section */}
        <div className="flex-1 space-y-3">
          <div>
            <Label htmlFor="avatar-file" className="font-heading text-[var(--text)]">
              Choose Image
            </Label>
            <Input
              id="avatar-file"
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileSelect}
              disabled={disabled || uploading}
              className="border-2 border-[var(--border)] rounded-base bg-[var(--background)] px-3 py-2 font-base text-sm mt-2"
              aria-label="Avatar image file"
            />
            <p className="text-xs text-[var(--text)]/60 font-base mt-1">Max 5MB. JPEG, PNG, WebP</p>
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex gap-3 pt-4">
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={disabled || uploading}
          className="flex-1 px-4 py-3 border-2 border-[var(--border)] rounded-base font-heading text-sm font-bold text-[var(--text)] hover:bg-[var(--secondary-background)]/50 transition-colors disabled:opacity-50"
        >
          {uploading ? 'Uploading...' : 'Upload Photo'}
        </button>

        <button
          type="button"
          onClick={handleGenerateInitials}
          disabled={disabled || uploading}
          className="flex-1 px-4 py-3 bg-[var(--main)] text-[var(--background)] border-2 border-[var(--border)] rounded-base font-heading text-sm font-bold hover:translate-x-0.5 hover:translate-y-0.5 transition-transform shadow-[2px_2px_0px_0px_rgba(0,0,0,0.2)] disabled:opacity-50"
        >
          {uploading ? 'Generating...' : 'Use Initials'}
        </button>
      </div>

      {/* Info */}
      <div className="p-4 bg-[var(--background)] border-2 border-[var(--border)]/30 rounded-base">
        <p className="text-xs font-base text-[var(--text)]/70">
          💡 You can always change your avatar later in your profile settings.
        </p>
      </div>
    </div>
  );
}
