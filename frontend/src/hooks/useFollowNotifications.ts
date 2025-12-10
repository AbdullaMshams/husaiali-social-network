import { useEffect, useRef } from 'react';
import { toast } from 'sonner';

export function useFollowNotifications() {
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    // Connect to WebSocket
    const ws = new WebSocket('ws://localhost:8082/ws');

    ws.onopen = () => {
      console.log('✅ WebSocket connected for notifications');
    };

    ws.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data) as any;

        if (!message || !message.type) return;

        // Follow request
        if (message.type === 'follow_request') {
          toast.info(`${message.follower_name} sent you a follow request!`, {
            description: `Sent at ${message.timestamp}`,
            action: {
              label: 'View',
              onClick: () => {
                window.location.href = '/profile/' + message.follower_id;
              },
            },
            duration: 5000,
          });
          console.log('📩 Follow request notification received:', message);
          return;
        }

        // Group invitation
        if (message.type === 'group_invitation') {
          const groupName = message.group_name || 'a group';
          const inviter = message.inviter_name || 'Someone';
          toast.info(`${inviter} invited you to join ${groupName}!`, {
            description: `Sent at ${message.timestamp}`,
            action: {
              label: 'View Invites',
              onClick: () => {
                window.location.href = '/groups';
              },
            },
            duration: 7000,
          });
          console.log('📩 Group invitation notification received:', message);
          return;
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
