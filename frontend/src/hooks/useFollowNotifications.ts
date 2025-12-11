import { useEffect } from 'react';
import { toast } from 'sonner';
import { useWebSocket } from '@/contexts/WebSocketContext';

export function useFollowNotifications() {
  const { subscribe, isConnected } = useWebSocket();

  useEffect(() => {
    if (!isConnected) {
      console.log('📵 WebSocket not connected, notifications will start when connected');
      return;
    }

    console.log('✅ Setting up notification handlers on shared WebSocket');

    // Subscribe to follow_request notifications
    const unsubFollowRequest = subscribe('follow_request', (message) => {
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
    });

    // Subscribe to group_invitation notifications
    const unsubGroupInvitation = subscribe('group_invitation', (message) => {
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
    });

    // Subscribe to new_group_event notifications
    const unsubGroupEvent = subscribe('new_group_event', (message) => {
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
      console.log('📩 Event invitation notification received:', message);
    });

    // Subscribe to join_request notifications (for group owners)
    const unsubJoinRequest = subscribe('join_request', (message) => {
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
    });

    // Cleanup: unsubscribe when component unmounts or isConnected changes
    return () => {
      console.log('🔌 Cleaning up notification subscriptions');
      unsubFollowRequest();
      unsubGroupInvitation();
      unsubGroupEvent();
      unsubJoinRequest();
    };
  }, [subscribe, isConnected]);
}
