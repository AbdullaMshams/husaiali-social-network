package main

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"social-network-backend/backend/pkg/db/session"
	"log"
	"net/http"
	"social-network-backend/backend/models"
	"strings"
	"sync"
	"time"

	"github.com/gorilla/websocket"
)

var upgrader = websocket.Upgrader{
	CheckOrigin: func(r *http.Request) bool {
		return true
	},
}

// data from frontend to backend
type IncomingMessage struct {
	Type      string `json:"type"`
	To        int    `json:"to"`
	Content   string `json:"content,omitempty"`
	MessageID int    `json:"message_id,omitempty"`
	IsTyping  bool   `json:"is_typing,omitempty"`
	Room      string `json:"room,omitempty"`
}

// data from backend to frontend
type OutgoingMessage struct {
	Type      string `json:"type"`
	MessageID int64  `json:"message_id"`
	From      int    `json:"from"`
	To        int    `json:"to"`
	Content   string `json:"content"`
	TimeStamp string `json:"timestamp"`
	IsTyping  bool   `json:"is_typing,omitempty"`
	Room      string `json:"room,omitempty"`
	// Notification fields
	NotifTitle   string      `json:"notif_title,omitempty"`
	NotifMessage string      `json:"notif_message,omitempty"`
	NotifData    interface{} `json:"notif_data,omitempty"`
}


var (
	Clients      = make(map[int]*websocket.Conn)
	ClientsMutex = &sync.Mutex{}

	Rooms = make(map[string]map[int]bool)
)

func HandleWS(w http.ResponseWriter, r *http.Request, db *sql.DB) {

	// 1. Upgrade connection
	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		log.Printf("WebSocket upgrade error: %v", err)
		http.Error(w, "Failed to upgrade to websocket", http.StatusInternalServerError)
		return
	}
	defer conn.Close()

	// Determine the connecting user's ID.
	// Prefer the session cookie (secure/authenticated). If not provided, fall back
	// to a `?user_id=` query param used for deterministic testing or a random dummy id for dev.
	selfID := 0
	// Try reading session cookie first
	if sessionUUID, serr := session.GetSessionIDFromRequest(r); serr == nil {
		if sess, serr := models.GetSessionByUUID(db, sessionUUID); serr == nil {
			selfID = sess.UserID
		} else {
			log.Printf("Session cookie present but failed DB lookup: %v", serr)
		}
	}
	if selfID == 0 {
		log.Printf("No user_id provided!")
	}

	// Get user info from database (passed as parameter)
	user, err := models.GetUserByID(db, selfID)
	if err != nil {
		log.Printf("User ID %d connected (user data not found: %v)", selfID, err)
	} else {
		log.Printf("User %s %s (ID: %d) connected via WebSocket", user.FirstName, user.LastName, selfID)
	}

	// 2. Add client to map FIRST
	ClientsMutex.Lock()
	Clients[selfID] = conn
	ClientsMutex.Unlock()

	// 3. Always remove client when connection closes
	defer func() {
		ClientsMutex.Lock()
		delete(Clients, selfID)
		ClientsMutex.Unlock()
	}()

	//4. notify others about new user

	newUser := map[string]any{
		"type": "new_user",
		// "user_id":     user.ID,			AFTER DB
		// "username":    user.Username,	AFTER DB
		// "profile_pic": user.ProfilePic,  AFTER DB
		"online": true,
	}

	jsonData, _ := json.Marshal(newUser)

	ClientsMutex.Lock()

	for userID, client := range Clients {
		if userID == selfID { // Don't send to self
			continue
		}
		_ = client.WriteMessage(websocket.TextMessage, jsonData)
	}

	ClientsMutex.Unlock()

	//5. READ LOOP
	for {
	log.Printf("📖 User %d waiting for next message...", selfID)
		_, msgBytes, err := conn.ReadMessage()
		if err != nil {
			if websocket.IsUnexpectedCloseError(err, websocket.CloseGoingAway, websocket.CloseAbnormalClosure) {
				log.Printf("Unexpected close error: %v", err)
			} else {
				log.Printf("WebSocket read error for user %d: %v", selfID, err)
			}
			break
		}
	log.Printf("📖 User %d received %d bytes", selfID, len(msgBytes))

		var IncomingMessage IncomingMessage
		if err := json.Unmarshal(msgBytes, &IncomingMessage); err != nil {
			log.Printf("Error decoding incoming message: %v", err)
			log.Printf("Raw message: %s", string(msgBytes))
			continue
		}

	log.Printf("📨 Received message type: %s from user %d", IncomingMessage.Type, selfID)

		//MESSAGES TYPES FOR TESTING
		switch IncomingMessage.Type {
		case "message":
			// For now, let's just echo the message back to test
			response := OutgoingMessage{
				Type:      "message",
				From:      selfID,
				To:        IncomingMessage.To,
				Content:   IncomingMessage.Content,
				TimeStamp: time.Now().Format("2006-01-02 15:04:05"),
			}

			responseJSON, _ := json.Marshal(response)

			// Send to specific recipient or broadcast
			ClientsMutex.Lock()
			if targetClient, exists := Clients[IncomingMessage.To]; exists {
				_ = targetClient.WriteMessage(websocket.TextMessage, responseJSON)
			}
			ClientsMutex.Unlock()

		case "typing":
			log.Printf("⌨️ Processing typing indicator from user %d in room %s (typing: %v)", selfID, IncomingMessage.Room, IncomingMessage.IsTyping)
			ClientsMutex.Lock()
			if members, ok := Rooms[IncomingMessage.Room]; ok {
				log.Printf("🏠 Room %s has %d members for typing indicator", IncomingMessage.Room, len(members))
				for memberID := range members {
					if memberID == selfID {
						continue
					}

					if conn, ok := Clients[memberID]; ok {
						outgoing := OutgoingMessage{
							Type:     "typing_indicator",
							From:     selfID,
							Room:     IncomingMessage.Room,
							IsTyping: IncomingMessage.IsTyping,
						}
						responseJSON, _ := json.Marshal(outgoing)
						err := conn.WriteMessage(websocket.TextMessage, responseJSON)
						if err != nil {
							log.Printf("❌ Failed to send typing indicator to user %d: %v", memberID, err)
							delete(Clients, memberID)
						}
					}
				}
			} else {
				log.Printf("❌ Room %s not found for typing indicator", IncomingMessage.Room)
			}
			ClientsMutex.Unlock()
		case "join_room":
		ClientsMutex.Lock()
		JoinRoom(selfID, IncomingMessage.Room)
		ClientsMutex.Unlock()

			// Send chat history from database when joining room
			if conn, ok := Clients[selfID]; ok {
				sendChatHistory(db, conn, IncomingMessage.Room, selfID)
			}

		case "leave_room":
		ClientsMutex.Lock()
		LeaveRoom(selfID, IncomingMessage.Room)
		ClientsMutex.Unlock()

		case "chat_message":
		processMessage(db, selfID, IncomingMessage)

		case "follow_request":
			// Send follow request notification to target user
			HandleFollowRequest(selfID, IncomingMessage.To, db)
		}

		log.Printf("🔄 Finished processing message type: %s, returning to read loop...", IncomingMessage.Type)
	}
}

// Joining room function
func JoinRoom(userID int, room string) {
	if Rooms[room] == nil {
		Rooms[room] = make(map[int]bool)
	}

	Rooms[room][userID] = true
}

// Leaving room function
func LeaveRoom(userID int, room string) {
	if Rooms[room] != nil {
		delete(Rooms[room], userID)
		if len(Rooms[room]) == 0 {
			delete(Rooms, room)
		}
	}
}


// processMessage handles saving and broadcasting messages for both group and private chats
func processMessage(db *sql.DB, senderID int, msg IncomingMessage) {
	var messageID int64
	var timestamp string
	var err error

	// Determine message type based on room name
	if strings.HasPrefix(msg.Room, "group_") {
		// Group message: extract group ID from room name like "group_1"
		groupID := 1 // Default group
		if msg.Room == "group_1" {
			groupID = 1
		}
		// Add more group parsing logic here if needed

		// Save to group_messages table
		messageID, timestamp, err = models.SaveGroupMessage(db, groupID, senderID, msg.Content)
		if err != nil {
			log.Printf("❌ Error saving group message: %v", err)
			return
		}
		log.Printf("✅ Saved group message to group %d", groupID)

	} else if strings.HasPrefix(msg.Room, "private_") {
		// Private message: extract receiver ID from room name like "private_1_2"
		receiverID := msg.To
		if receiverID == 0 {
			receiverID = 2 // Default for testing
		}

		// Save to private_messages table
		err = models.SaveMessage(db, senderID, receiverID, msg.Content)
		if err != nil {
			log.Printf("❌ Error saving private message: %v", err)
			return
		}
		// For private messages, create a simple ID and timestamp
		messageID = int64(senderID*1000 + receiverID) // Simple ID generation
		timestamp = time.Now().Format("2006-01-02 15:04:05")
		log.Printf("✅ Saved private message from user %d to user %d", senderID, receiverID)

	} else {
		log.Printf("❌ Unknown room type: %s", msg.Room)
		return
	}

	// Create outgoing message
	outgoing := OutgoingMessage{
		Type:      "chat_message",
		MessageID: messageID,
		From:      senderID,
		To:        msg.To,
		Content:   msg.Content,
		TimeStamp: timestamp,
	}

	// Broadcast to room members (including sender)
	ClientsMutex.Lock()
	if members, ok := Rooms[msg.Room]; ok {
		msgBytes, _ := json.Marshal(outgoing)
		for memberID := range members {
			if conn, exists := Clients[memberID]; exists {
				err := conn.WriteMessage(websocket.TextMessage, msgBytes)
				if err != nil {
					log.Printf("❌ Failed to send message to user %d: %v", memberID, err)
					delete(Clients, memberID)
				} else {
					log.Printf("📤 Message sent to user %d in room %s", memberID, msg.Room)
				}
			}
		}
		log.Printf("✅ Message broadcasted to %d members in room %s", len(members), msg.Room)
	} else {
		log.Printf("❌ Room %s not found for broadcasting", msg.Room)
	}
	ClientsMutex.Unlock()

	log.Printf("✅ Message processed: '%s' from user %d (ID: %d)", msg.Content, senderID, messageID)
}

// sendChatHistory fetches and sends recent messages from database when user joins room
func sendChatHistory(db *sql.DB, conn *websocket.Conn, room string, userID int) {
	var messages []models.Message
	var err error

	// Determine room type and fetch appropriate history
	if room == "group_1" {
		// Group chat history
		messages, err = models.GetGroupChatHistory(db, 1, 20)
		if err != nil {
			log.Printf("❌ Failed to fetch group chat history: %v", err)
			return
		}
	} else if strings.HasPrefix(room, "private_") {
		// Parse private room name like "private_1_2" to get both user IDs
		// For now, assume it's private chat with user 2 (you can implement proper parsing later)
		otherUserID := 2
		if userID == 2 {
			otherUserID = 1
		}

		messages, err = models.GetPrivateChatHistory(db, userID, otherUserID, 20)
		if err != nil {
			log.Printf("❌ Failed to fetch private chat history: %v", err)
			return
		}
	} else {
		log.Printf("⚠️ Unknown room type: %s", room)
		return
	}

	// Convert models.Message to OutgoingMessage format
	var outgoingMessages []OutgoingMessage
	for _, msg := range messages {
		outgoing := OutgoingMessage{
			Type:      "chat_message",
			MessageID: int64(msg.MessageID),
			From:      msg.From,
			To:        msg.To,
			Content:   msg.Content,
			TimeStamp: msg.Timestamp,
		}
		outgoingMessages = append(outgoingMessages, outgoing)
	}

	// Send history payload
	payload := struct {
		Type     string            `json:"type"`
		Room     string            `json:"room"`
		Messages []OutgoingMessage `json:"messages"`
	}{
		Type:     "history",
		Room:     room,
		Messages: outgoingMessages,
	}

	responseJSON, _ := json.Marshal(payload)
	err = conn.WriteMessage(websocket.TextMessage, responseJSON)
	if err != nil {
		log.Printf("❌ Failed to send chat history: %v", err)
	} else {
		log.Printf("✅ Sent %d chat history messages to user for room %s", len(outgoingMessages), room)
	}
}

// HandleFollowRequest sends a follow request notification via WebSocket
func HandleFollowRequest(followerID int, followedID int, db *sql.DB) {
	// Get follower info from database
	follower, err := models.GetUserByID(db, followerID)
	if err != nil {
		log.Printf("❌ Failed to get follower info: %v", err)
		return
	}

	// Build avatar URL
	avatarURL := ""
	if follower.AvatarPath.Valid {
		avatarURL = follower.AvatarPath.String
	}

	// Create notification payload
	notification := OutgoingMessage{
		Type:      "follow_request",
		From:      followerID,
		To:        followedID,
		TimeStamp: time.Now().Format("2006-01-02 15:04:05"),
		NotifTitle: fmt.Sprintf("%s wants to follow you", follower.FirstName),
		NotifMessage: fmt.Sprintf("%s %s sent you a follow request", follower.FirstName, follower.LastName),
		NotifData: map[string]interface{}{
			"follower_id":   followerID,
			"follower_name": follower.FirstName + " " + follower.LastName,
			"follower_avatar": avatarURL,
		},
	}

	// Ensure follow request / follow row is created in DB (this will also persist notification for pending requests)
	if err := models.FollowUser(db, followerID, followedID); err != nil {
		log.Printf("❌ Failed to create follow relationship for %d -> %d: %v", followerID, followedID, err)
		// continue: still attempt to send WS notification if possible
	}

	// Send to the target user if they're online
	ClientsMutex.Lock()
	if targetClient, exists := Clients[followedID]; exists {
		responseJSON, _ := json.Marshal(notification)
		err := targetClient.WriteMessage(websocket.TextMessage, responseJSON)
		if err != nil {
			log.Printf("❌ Failed to send follow request notification to user %d: %v", followedID, err)
			delete(Clients, followedID)
		} else {
			log.Printf("✅ Follow request notification sent to user %d from user %d", followedID, followerID)
		}
	} else {
		log.Printf("⚠️ User %d is not online, notification will be queued in database", followedID)
		// TODO: Save notification to database for offline users
	}
	ClientsMutex.Unlock()
}

