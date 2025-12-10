'use client';

import { useFollowNotifications } from '@/hooks/useFollowNotifications';
import { Toaster } from 'sonner';

export default function NotificationWrapper({
  children,
}: {
  children: React.ReactNode;
}) {
  // Initialize follow notifications listener
  useFollowNotifications();

  return (
    <>
      {children}
      <Toaster position="top-right" />
    </>
  );
}
