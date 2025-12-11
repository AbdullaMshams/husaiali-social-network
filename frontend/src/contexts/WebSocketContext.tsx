'use client';

import React, { createContext, useContext, useEffect, useRef, useState, useCallback, ReactNode } from 'react';

interface WebSocketContextType {
  ws: WebSocket | null;
  isConnected: boolean;
  sendMessage: (message: any) => void;
  subscribe: (type: string, handler: (data: any) => void) => () => void;
}

const WebSocketContext = createContext<WebSocketContextType | undefined>(undefined);

interface WebSocketProviderProps {
  children: ReactNode;
}

export function WebSocketProvider({ children }: WebSocketProviderProps) {
  const [ws, setWs] = useState<WebSocket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const subscribersRef = useRef<Map<string, Set<(data: any) => void>>>(new Map());
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Subscribe to a specific message type
  const subscribe = useCallback((type: string, handler: (data: any) => void) => {
    if (!subscribersRef.current.has(type)) {
      subscribersRef.current.set(type, new Set());
    }
    subscribersRef.current.get(type)!.add(handler);

    // Return unsubscribe function
    return () => {
      const handlers = subscribersRef.current.get(type);
      if (handlers) {
        handlers.delete(handler);
        if (handlers.size === 0) {
          subscribersRef.current.delete(type);
        }
      }
    };
  }, []);

  // Send a message through the WebSocket
  const sendMessage = useCallback((message: any) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(message));
    } else {
      console.warn('⚠️ WebSocket not ready, cannot send message:', message);
    }
  }, []);

  // Connect to WebSocket
  const connect = useCallback(async () => {
    // Check if user is authenticated first
    try {
      const response = await fetch('http://localhost:8082/api/session', {
        credentials: 'include',
      });

      if (!response.ok) {
        console.log('📵 User not authenticated, skipping WebSocket connection');
        return;
      }
    } catch (error) {
      console.log('📵 Could not check auth for WebSocket');
      return;
    }

    // Close existing connection if any
    if (wsRef.current) {
      wsRef.current.close();
    }

    console.log('🔄 Connecting to WebSocket...');
    const websocket = new WebSocket('ws://localhost:8082/ws');

    websocket.onopen = () => {
      console.log('✅ WebSocket connected (shared)');
      wsRef.current = websocket;
      setWs(websocket);
      setIsConnected(true);

      // Notify subscribers of connection
      const handlers = subscribersRef.current.get('_connected');
      if (handlers) {
        handlers.forEach(handler => handler({ connected: true }));
      }
    };

    websocket.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        console.log('📨 WebSocket received:', data.type, data);

        // Dispatch to all subscribers for this message type
        const handlers = subscribersRef.current.get(data.type);
        if (handlers) {
          handlers.forEach(handler => handler(data));
        }

        // Also dispatch to wildcard subscribers (for debugging/logging)
        const wildcardHandlers = subscribersRef.current.get('*');
        if (wildcardHandlers) {
          wildcardHandlers.forEach(handler => handler(data));
        }
      } catch (err) {
        console.error('Error parsing WebSocket message:', err);
      }
    };

    websocket.onclose = () => {
      console.log('❌ WebSocket disconnected (shared)');
      wsRef.current = null;
      setWs(null);
      setIsConnected(false);

      // Notify subscribers of disconnection
      const handlers = subscribersRef.current.get('_disconnected');
      if (handlers) {
        handlers.forEach(handler => handler({ connected: false }));
      }

      // Attempt to reconnect after 3 seconds
      reconnectTimeoutRef.current = setTimeout(() => {
        console.log('🔄 Attempting to reconnect WebSocket...');
        connect();
      }, 3000);
    };

    websocket.onerror = () => {
      console.log('⚠️ WebSocket connection error');
    };
  }, []);

  // Initial connection
  useEffect(() => {
    connect();

    return () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, [connect]);

  return (
    <WebSocketContext.Provider value={{ ws, isConnected, sendMessage, subscribe }}>
      {children}
    </WebSocketContext.Provider>
  );
}

export function useWebSocket() {
  const context = useContext(WebSocketContext);
  if (context === undefined) {
    throw new Error('useWebSocket must be used within a WebSocketProvider');
  }
  return context;
}
