import { useEffect, useRef } from 'react';
import { toast } from 'sonner';

export function useFollowNotifications() {
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    // Check if user is authenticated first
    const checkAuthAndConnect = async () => {
      try {
        const response = await fetch('http://localhost:8082/api/session', {
          credentials: 'include',
        });

        if (!response.ok) {
          // User not authenticated, don't connect WebSocket
          console.log('📵 User not authenticated, skipping notification WebSocket');
          return;
        }

        // User is authenticated, connect WebSocket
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

            // Group event
            if (message.type === 'new_group_event') {
              const groupName = message.group_name || 'a group';
              const inviter = message.from || 'Someone';
              toast.info(`${inviter} created an event in ${groupName}!`, {
                action: {
                  label: 'View event',
                  onClick: () => {
                    window.location.href = '/chats';
                  },
                },
                duration: 7000,
              });
              console.log('📩 event invitation notification received:', message);
              return;
            }

            // Join request notification (for group owners)
            if (message.type === 'join_request') {
              const groupName = message.group_name || 'your group';
              const requester = message.requester_name || `User ${message.requester_id}`;
              toast.info(`${requester} requested to join ${groupName}!`, {
                description: `Received at ${message.timestamp}`,
                action: {
                  label: 'View Requests',
                  onClick: () => {
                    window.location.href = '/chats';
                  },
                },
                duration: 7000,
              });
              console.log('📩 Join request notification received:', message);
              return;
            }
          } catch (error) {
            console.error('Failed to parse WebSocket message:', error);
          }
        };

        ws.onerror = () => {
          // Silently handle error - don't show in console for unauthenticated users
        };

        ws.onclose = () => {
          console.log('📵 Notification WebSocket disconnected');
        };

        wsRef.current = ws;
      } catch (error) {
        // Network error checking auth - silently ignore
        console.log('📵 Could not check auth for notifications');
      }
    };

    checkAuthAndConnect();

    // Cleanup on unmount
    return () => {
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, []);

  return wsRef.current;
}
