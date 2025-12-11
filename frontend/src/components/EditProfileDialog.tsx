'use client';

import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Eye, EyeOff } from 'lucide-react';

interface EditProfileDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profile: {
    firstName: string;
    lastName: string;
    nickname?: string | null;
    aboutMe?: string | null;
    email: string;
  };
  onUpdate: () => void;
}

const API_BASE = "http://localhost:8082";

export default function EditProfileDialog({ open, onOpenChange, profile, onUpdate }: EditProfileDialogProps) {
  const [firstName, setFirstName] = useState(profile.firstName);
  const [lastName, setLastName] = useState(profile.lastName);
  const [nickname, setNickname] = useState(profile.nickname || '');
  const [aboutMe, setAboutMe] = useState(profile.aboutMe || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reset form when dialog opens/closes or profile changes
  useEffect(() => {
    if (open) {
      setFirstName(profile.firstName);
      setLastName(profile.lastName);
      setNickname(profile.nickname || '');
      setAboutMe(profile.aboutMe || '');
      setCurrentPassword('');
      setNewPassword('');
      setError(null);
    }
  }, [open, profile]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const updateData: any = {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
      };

      if (nickname.trim() !== (profile.nickname || '')) {
        updateData.nickname = nickname.trim() || null;
      }

      if (aboutMe.trim() !== (profile.aboutMe || '')) {
        updateData.aboutMe = aboutMe.trim() || null;
      }

      if (newPassword) {
        updateData.currentPassword = currentPassword;
        updateData.newPassword = newPassword;
      }

      const res = await fetch(`${API_BASE}/api/users/profile`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(updateData),
      });

      if (!res.ok) {
        let errorMessage = 'Failed to update profile. Please try again.';
        
        try {
          const errorData = await res.json();
          errorMessage = errorData.message || errorMessage;
        } catch {
          // If JSON parsing fails, try to get text response
          try {
            const errorText = await res.text();
            if (errorText) {
              errorMessage = errorText;
            }
          } catch {
            // Use status-based messages
            switch (res.status) {
              case 400:
                errorMessage = 'Invalid information provided. Please check your input and try again.';
                break;
              case 401:
                errorMessage = 'Your current password is incorrect. Please check and try again.';
                break;
              case 409:
                errorMessage = 'This nickname is already taken. Please choose a different one.';
                break;
              case 500:
                errorMessage = 'Server error occurred. Please try again later.';
                break;
              default:
                errorMessage = 'Failed to update profile. Please try again.';
            }
          }
        }
        
        // Make error messages more user-friendly
        if (errorMessage.includes('Current password is required')) {
          errorMessage = 'Please enter your current password to change your password.';
        } else if (errorMessage.includes('Invalid current password')) {
          errorMessage = 'The current password you entered is incorrect. Please try again.';
        } else if (errorMessage.includes('Nickname is already taken')) {
          errorMessage = 'This nickname is already taken by another user. Please choose a different nickname.';
        } else if (errorMessage.includes('Failed to check nickname availability')) {
          errorMessage = 'Unable to verify nickname availability. Please try again.';
        } else if (errorMessage.includes('Failed to update password')) {
          errorMessage = 'Unable to update your password. Please try again.';
        } else if (errorMessage.includes('Failed to update profile')) {
          errorMessage = 'Unable to save your changes. Please try again.';
        } else if (errorMessage.includes('Invalid request body')) {
          errorMessage = 'The information you provided is invalid. Please check all fields and try again.';
        } else if (errorMessage.includes('Unauthorized')) {
          errorMessage = 'You are not authorized to make this change. Please log in again.';
        }
        
        throw new Error(errorMessage);
      }

      onUpdate();
      onOpenChange(false);
    } catch (err: any) {
      setError(err.message || 'Failed to update profile');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto border-4 border-[var(--border)] bg-[var(--foreground)]">
        <DialogHeader>
          <DialogTitle className="text-2xl font-heading text-[var(--text)]">Edit Profile</DialogTitle>
          <DialogDescription className="text-[var(--text-secondary)] font-base">
            Update your profile information. Leave password fields empty if you don't want to change it.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="p-4 bg-red-50 border-4 border-red-600 rounded-base shadow-[4px_4px_0px_0px_rgba(220,38,38,0.3)]">
              <p className="text-sm font-base text-red-800 font-bold">{error}</p>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="firstName" className="font-heading text-[var(--text)]">
                First Name
              </Label>
              <Input
                id="firstName"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                required
                className="border-2 border-[var(--border)] bg-[var(--background)] text-[var(--text)]"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="lastName" className="font-heading text-[var(--text)]">
                Last Name
              </Label>
              <Input
                id="lastName"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                required
                className="border-2 border-[var(--border)] bg-[var(--background)] text-[var(--text)]"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="nickname" className="font-heading text-[var(--text)]">
              Nickname (optional)
            </Label>
            <Input
              id="nickname"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="username"
              className="border-2 border-[var(--border)] bg-[var(--background)] text-[var(--text)]"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="aboutMe" className="font-heading text-[var(--text)]">
              About Me
            </Label>
            <textarea
              id="aboutMe"
              value={aboutMe}
              onChange={(e) => setAboutMe(e.target.value)}
              rows={4}
              className="flex w-full rounded-base border-2 border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm font-base text-[var(--text)] placeholder:text-[var(--text-secondary)] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2"
              placeholder="Tell us about yourself..."
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="email" className="font-heading text-[var(--text)]">
              Email (cannot be changed)
            </Label>
            <Input
              id="email"
              value={profile.email}
              disabled
              className="border-2 border-[var(--border)] bg-[var(--secondary-background)] text-[var(--text)] opacity-50"
            />
          </div>

          <div className="border-t-2 border-[var(--border)] pt-4 space-y-4">
            <h3 className="text-lg font-heading text-[var(--text)]">Change Password</h3>

            <div className="space-y-2">
              <Label htmlFor="currentPassword" className="font-heading text-[var(--text)]">
                Current Password
              </Label>
              <div className="relative">
                <Input
                  id="currentPassword"
                  type={showCurrentPassword ? 'text' : 'password'}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Enter current password"
                  className="border-2 border-[var(--border)] bg-[var(--background)] text-[var(--text)] pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-secondary)] hover:text-[var(--text)]"
                >
                  {showCurrentPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="newPassword" className="font-heading text-[var(--text)]">
                New Password
              </Label>
              <div className="relative">
                <Input
                  id="newPassword"
                  type={showNewPassword ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new password (leave empty to keep current)"
                  className="border-2 border-[var(--border)] bg-[var(--background)] text-[var(--text)] pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword(!showNewPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-secondary)] hover:text-[var(--text)]"
                >
                  {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                {newPassword && 'Password must be at least 8 characters with uppercase, lowercase, and number'}
              </p>
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="neutral"
              onClick={() => onOpenChange(false)}
              disabled={loading}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="default"
              disabled={loading}
            >
              {loading ? 'Saving...' : 'Save Changes'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

