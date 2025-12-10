'use client';

import { useFollowNotifications } from '@/hooks/useFollowNotifications';
import { Toaster } from 'sonner';

// Keep toast styling consistent with app layout
const toastOptions = {
  toastOptions: {
    classNames: {
      toast: '!border-4 !border-border !rounded-base !shadow-[8px_8px_0px_0px_rgba(0,0,0,0.3)] !bg-main',
      title: '!font-heading !text-main-foreground',
      description: '!font-base !text-main-foreground/80',
      success: '!bg-main !text-main-foreground',
      error: '!bg-main !text-main-foreground',
      info: '!bg-main !text-main-foreground',
    },
  },
};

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
      <Toaster position="top-right" {...toastOptions} />
    </>
  );
}
