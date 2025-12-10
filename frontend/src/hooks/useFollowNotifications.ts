import { useEffect, useRef } from 'react';
import { toast } from 'sonner';

interface FollowNotification {
  type: string;
  follower_id: number;
  follower_name: string;
  follower_avatar?: string;
  timestamp: string;
}

export function useFollowNotifications() {
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    // Connect to WebSocket
    const ws = new WebSocket('ws://localhost:8082/ws');

    ws.onopen = () => {
      console.log('✅ WebSocket connected for follow notifications');
    };

    ws.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data) as FollowNotification;

        // Check if this is a follow request notification
        if (message.type === 'follow_request') {
          // Show toast notification with option to view/respond
          toast.info(
            `${message.follower_name} sent you a follow request!`,
            {
              description: `Sent at ${message.timestamp}`,
              action: {
                label: 'View',
                onClick: () => {
                  // Navigate to notifications or profile page
                  window.location.href = '/profile/' + message.follower_id;
                },
              },
              duration: 5000,
            }
          );

          // Also log for debugging
          console.log('📩 Follow request notification received:', message);
        }
      } catch (error) {
        console.error('Failed to parse WebSocket message:', error);
      }
    };

    ws.onerror = (error) => {
      console.error('❌ WebSocket error:', error);
    };

    ws.onclose = () => {
      console.log('❌ WebSocket disconnected');
    };

    wsRef.current = ws;

    // Cleanup on unmount
    return () => {
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, []);

  return wsRef.current;
}
