package controllers

import (
	"fmt"
	"log"
	"sync"

	"github.com/gorilla/websocket"
)

var (
	// WSClients maps user IDs to their WebSocket connections
	WSClients      = make(map[int]*websocket.Conn)
	WSClientsMutex = &sync.Mutex{}

	// WSRooms maps room names to sets of user IDs
	WSRooms = make(map[string]map[int]bool)
)

// SendNotification sends a WebSocket notification to a specific user if they're online
func SendNotification(userID int, payload []byte) {
	fmt.Println("TRYING TO SEND NOTIFS $$$$$$$$$$$$$")
	WSClientsMutex.Lock()
	defer WSClientsMutex.Unlock()

	if conn, exists := WSClients[userID]; exists {
		// payload is already JSON bytes, send directly without re-marshaling
		err := conn.WriteMessage(websocket.TextMessage, payload)
		if err != nil {
			log.Printf("❌ Failed to send notification to user %d: %v", userID, err)
			delete(WSClients, userID)
		} else {
			log.Printf("📤 Notification sent to user %d", userID)
		}
	}
}

// AddWSClient registers a WebSocket client connection
func AddWSClient(userID int, conn *websocket.Conn) {
	WSClientsMutex.Lock()
	WSClients[userID] = conn
	WSClientsMutex.Unlock()
}

// RemoveWSClient removes a WebSocket client connection
func RemoveWSClient(userID int) {
	WSClientsMutex.Lock()
	delete(WSClients, userID)
	WSClientsMutex.Unlock()
}

// GetWSClient returns a WebSocket connection for a user if they're online
func GetWSClient(userID int) (*websocket.Conn, bool) {
	WSClientsMutex.Lock()
	defer WSClientsMutex.Unlock()
	conn, exists := WSClients[userID]
	return conn, exists
}

// JoinWSRoom adds a user to a WebSocket room
func JoinWSRoom(userID int, room string) {
	if WSRooms[room] == nil {
		WSRooms[room] = make(map[int]bool)
	}
	WSRooms[room][userID] = true
}

// LeaveWSRoom removes a user from a WebSocket room
func LeaveWSRoom(userID int, room string) {
	if WSRooms[room] != nil {
		delete(WSRooms[room], userID)
		if len(WSRooms[room]) == 0 {
			delete(WSRooms, room)
		}
	}
}

// GetWSRoomMembers returns the user IDs in a room
func GetWSRoomMembers(room string) map[int]bool {
	return WSRooms[room]
}

// BroadcastToRoom sends a message to all members of a room
func BroadcastToRoom(room string, payload []byte, excludeUserID int) {
	WSClientsMutex.Lock()
	defer WSClientsMutex.Unlock()

	members := WSRooms[room]
	if members == nil {
		log.Printf("⚠️ Room %s has no members for broadcast", room)
		return
	}

	for memberID := range members {
		if memberID == excludeUserID {
			continue // Skip the sender
		}
		if conn, exists := WSClients[memberID]; exists {
			err := conn.WriteMessage(websocket.TextMessage, payload)
			if err != nil {
				log.Printf("❌ Failed to broadcast to user %d: %v", memberID, err)
				delete(WSClients, memberID)
			} else {
				log.Printf("📤 Broadcast sent to user %d in room %s", memberID, room)
			}
		}
	}
}
