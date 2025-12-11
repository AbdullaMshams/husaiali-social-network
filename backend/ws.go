package main

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"social-network-backend/backend/controllers"
	"social-network-backend/backend/models"
	"strings"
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
	GroupID   int    `json:"group_id,omitempty"`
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
}


// Using shared WebSocket state from controllers package:
// controllers.WSClients, controllers.WScontrollers.WSClientsMutex, controllers.WSRooms

func HandleWS(w http.ResponseWriter, r *http.Request, db *sql.DB) {

	// 0. Authenticate user BEFORE upgrading WebSocket connection
	userID, err := controllers.GetAuthenticatedUserID(db, r)
	if err != nil {
		log.Printf("WebSocket: authentication required: %v", err)
		http.Error(w, "Authentication required", http.StatusUnauthorized)
		return
	}

	// 1. Upgrade connection
	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		log.Printf("WebSocket upgrade error: %v", err)
		http.Error(w, "Failed to upgrade to websocket", http.StatusInternalServerError)
		return
	}
	defer conn.Close()

	// Get user info from database (passed as parameter)
	user, err := models.GetUserByID(db, userID)
	if err != nil {
		log.Printf("User ID %d connected (user data not found: %v)", userID, err)
	} else {
		log.Printf("User %s %s (ID: %d) connected via WebSocket", user.FirstName, user.LastName, userID)
	}

	// 2. Add client to map FIRST
	controllers.WSClientsMutex.Lock()
	controllers.WSClients[userID] = conn
	controllers.WSClientsMutex.Unlock()

	// 3. Always remove client when connection closes
	defer func() {
		controllers.WSClientsMutex.Lock()
		delete(controllers.WSClients, userID)
		controllers.WSClientsMutex.Unlock()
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

	controllers.WSClientsMutex.Lock()

	for clientID, client := range controllers.WSClients {
		if clientID == userID { // Don't send to self
			continue
		}
		_ = client.WriteMessage(websocket.TextMessage, jsonData)
	}

	controllers.WSClientsMutex.Unlock()

	//5. READ LOOP
	for {
		log.Printf("📖 User %d waiting for next message...", userID)
		_, msgBytes, err := conn.ReadMessage()
		if err != nil {
			if websocket.IsUnexpectedCloseError(err, websocket.CloseGoingAway, websocket.CloseAbnormalClosure) {
				log.Printf("Unexpected close error: %v", err)
			} else {
				log.Printf("WebSocket read error for user %d: %v", userID, err)
			}
			break
		}
		log.Printf("📖 User %d received %d bytes", userID, len(msgBytes))

		var IncomingMessage IncomingMessage
		if err := json.Unmarshal(msgBytes, &IncomingMessage); err != nil {
			log.Printf("Error decoding incoming message: %v", err)
			log.Printf("Raw message: %s", string(msgBytes))
			continue
		}

		log.Printf("📨 Received message type: %s from user %d", IncomingMessage.Type, userID)

		//MESSAGES TYPES FOR TESTING
		switch IncomingMessage.Type {
		case "message":
			// For now, let's just echo the message back to test
			response := OutgoingMessage{
				Type:      "message",
				From:      userID,
				To:        IncomingMessage.To,
				Content:   IncomingMessage.Content,
				TimeStamp: time.Now().Format("2006-01-02 15:04:05"),
			}

			responseJSON, _ := json.Marshal(response)

			// Send to specific recipient or broadcast
			controllers.WSClientsMutex.Lock()
			if targetClient, exists := controllers.WSClients[IncomingMessage.To]; exists {
				_ = targetClient.WriteMessage(websocket.TextMessage, responseJSON)
			}
			controllers.WSClientsMutex.Unlock()

		case "typing":
			log.Printf("⌨️ Processing typing indicator from user %d in room %s (typing: %v)", userID, IncomingMessage.Room, IncomingMessage.IsTyping)
			controllers.WSClientsMutex.Lock()
			if members, ok := controllers.WSRooms[IncomingMessage.Room]; ok {
				log.Printf("🏠 Room %s has %d members for typing indicator", IncomingMessage.Room, len(members))
				for memberID := range members {
					if memberID == userID {
						continue
					}

					if conn, ok := controllers.WSClients[memberID]; ok {
						outgoing := OutgoingMessage{
							Type:     "typing_indicator",
							From:     userID,
							Room:     IncomingMessage.Room,
							IsTyping: IncomingMessage.IsTyping,
						}
						responseJSON, _ := json.Marshal(outgoing)
						err := conn.WriteMessage(websocket.TextMessage, responseJSON)
						if err != nil {
							log.Printf("❌ Failed to send typing indicator to user %d: %v", memberID, err)
							delete(controllers.WSClients, memberID)
						}
					}
				}
			} else {
				log.Printf("❌ Room %s not found for typing indicator", IncomingMessage.Room)
			}
			controllers.WSClientsMutex.Unlock()
		case "join_room":
			controllers.WSClientsMutex.Lock()
			controllers.JoinWSRoom(userID, IncomingMessage.Room)
			controllers.WSClientsMutex.Unlock()

			// Send chat history from database when joining room
			if conn, ok := controllers.WSClients[userID]; ok {
				sendChatHistory(db, conn, IncomingMessage.Room, userID)
			}

		case "leave_room":
			controllers.WSClientsMutex.Lock()
			controllers.LeaveWSRoom(userID, IncomingMessage.Room)
			controllers.WSClientsMutex.Unlock()

		case "chat_message":
			processMessage(db, userID, IncomingMessage)

		case "follow_request":
			HandleFollowRequestWS(db, userID, IncomingMessage)

		case "group_invitation":
			HandleGroupInvitationWS(db, userID, IncomingMessage)

		case "join_request":
			HandleJoinRequestWS(db, userID, IncomingMessage)
		}

		log.Printf("🔄 Finished processing message type: %s, returning to read loop...", IncomingMessage.Type)
	}
}

// JoinRoom and LeaveRoom are now in controllers.JoinWSRoom and controllers.LeaveWSRoom


// processMessage handles saving and broadcasting messages for both group and private chats
func processMessage(db *sql.DB, senderID int, msg IncomingMessage) {
	var messageID int64
	var timestamp string

	// Determine message type based on room name
	if strings.HasPrefix(msg.Room, "group_") {
		// Group message: extract group ID from room name like "group_1", "group_2", etc.
		var groupID int
		_, err := fmt.Sscanf(msg.Room, "group_%d", &groupID)
		if err != nil {
			log.Printf("❌ Error parsing group ID from room '%s': %v", msg.Room, err)
			return
		}

		// Save to group_messages table
		messageID, timestamp, err = models.SaveGroupMessage(db, groupID, senderID, msg.Content)
		if err != nil {
			log.Printf("❌ Error saving group message: %v", err)
			return
		}
		log.Printf("✅ Saved group message to group %d", groupID)

	} else if strings.HasPrefix(msg.Room, "private_") {
		// Private message: extract user IDs from room name like "private_1_2"
		var user1, user2 int
		_, err := fmt.Sscanf(msg.Room, "private_%d_%d", &user1, &user2)
		if err != nil {
			log.Printf("❌ Error parsing user IDs from room '%s': %v", msg.Room, err)
			return
		}

		// Determine receiver ID (the other user in the room)
		receiverID := user2
		if senderID == user2 {
			receiverID = user1
		}

		// Verify mutual follow before saving
		isMutual, err := models.CheckMutualFollow(db, senderID, receiverID)
		if err != nil {
			log.Printf("❌ Error checking mutual follow: %v", err)
			return
		}
		if !isMutual {
			log.Printf("❌ Users %d and %d are not mutual followers", senderID, receiverID)
			return
		}

		// Save to private_messages table using new model function
		privateMsg, err := models.CreatePrivateMessage(db, senderID, receiverID, msg.Content)
		if err != nil {
			log.Printf("❌ Error saving private message: %v", err)
			return
		}
		messageID = int64(privateMsg.ID)
		timestamp = privateMsg.CreatedAt.Format("2006-01-02 15:04:05")
		log.Printf("✅ Saved private message from user %d to user %d (ID: %d)", senderID, receiverID, privateMsg.ID)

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
	controllers.WSClientsMutex.Lock()
	if members, ok := controllers.WSRooms[msg.Room]; ok {
		msgBytes, _ := json.Marshal(outgoing)
		for memberID := range members {
			if conn, exists := controllers.WSClients[memberID]; exists {
				err := conn.WriteMessage(websocket.TextMessage, msgBytes)
				if err != nil {
					log.Printf("❌ Failed to send message to user %d: %v", memberID, err)
					delete(controllers.WSClients, memberID)
				} else {
					log.Printf("📤 Message sent to user %d in room %s", memberID, msg.Room)
				}
			}
		}
		log.Printf("✅ Message broadcasted to %d members in room %s", len(members), msg.Room)
	} else {
		log.Printf("❌ Room %s not found for broadcasting", msg.Room)
	}
	controllers.WSClientsMutex.Unlock()

	log.Printf("✅ Message processed: '%s' from user %d (ID: %d)", msg.Content, senderID, messageID)
}

// sendChatHistory fetches and sends recent messages from database when user joins room
func sendChatHistory(db *sql.DB, conn *websocket.Conn, room string, userID int) {
	var messages []models.Message
	var err error

	// Determine room type and fetch appropriate history
	if strings.HasPrefix(room, "group_") {
		// Group chat history: parse group ID from room name
		var groupID int
		_, err := fmt.Sscanf(room, "group_%d", &groupID)
		if err != nil {
			log.Printf("❌ Failed to parse group ID from room '%s': %v", room, err)
			return
		}

		messages, err = models.GetGroupChatHistory(db, groupID, 20)
		if err != nil {
			log.Printf("❌ Failed to fetch group chat history: %v", err)
			return
		}
	} else if strings.HasPrefix(room, "private_") {
		// Parse private room name like "private_1_2" to get both user IDs
		var user1, user2 int
		_, err := fmt.Sscanf(room, "private_%d_%d", &user1, &user2)
		if err != nil {
			log.Printf("❌ Failed to parse user IDs from room '%s': %v", room, err)
			return
		}

		// Determine the other user ID
		otherUserID := user2
		if userID == user2 {
			otherUserID = user1
		}

		// Get private messages using new model function
		privateMessages, err := models.GetPrivateMessages(db, userID, otherUserID, 20)
		if err != nil {
			log.Printf("❌ Failed to fetch private chat history: %v", err)
			return
		}

		// Convert PrivateMessage to Message format
		messages = make([]models.Message, len(privateMessages))
		for i, pm := range privateMessages {
			messages[i] = models.Message{
				MessageID: pm.ID,
				From:      pm.SenderID,
				To:        pm.ReceiverID,
				Content:   pm.Content,
				Timestamp: pm.CreatedAt.Format("2006-01-02 15:04:05"),
			}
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

// HandleFollowRequestWS handles a follow request sent via WebSocket
// Sends real-time notification to recipient if they're online
func HandleFollowRequestWS(db *sql.DB, followerID int, msg IncomingMessage) {
	followedID := msg.To

	if followedID <= 0 {
		log.Printf("❌ Invalid followed user ID in follow request from user %d", followerID)
		return
	}

	// Create the follow request in the database (this also inserts a notification)
	err := models.FollowUser(db, followerID, followedID)
	if err != nil {
		log.Printf("❌ Failed to create follow request from %d to %d: %v", followerID, followedID, err)
		return
	}

	// Fetch follower details for the notification payload
	follower, err := models.GetUserByID(db, followerID)
	if err != nil {
		log.Printf("⚠️ Could not fetch follower info for real-time notification: %v", err)
		return
	}

	// Build notification message
	notifPayload := map[string]interface{}{
		"type":              "follow_request",
		"follower_id":       followerID,
		"follower_name":     follower.FirstName + " " + follower.LastName,
		"timestamp":         time.Now().Format("2006-01-02 15:04:05"),
	}
	if follower.AvatarPath != nil {
		notifPayload["follower_avatar"] = *follower.AvatarPath
	}

	responseJSON, _ := json.Marshal(notifPayload)

	// Send real-time notification if recipient is online
	controllers.WSClientsMutex.Lock()
	if recipientConn, exists := controllers.WSClients[followedID]; exists {
		err := recipientConn.WriteMessage(websocket.TextMessage, responseJSON)
		if err != nil {
			log.Printf("❌ Failed to send real-time follow notification to user %d: %v", followedID, err)
			delete(controllers.WSClients, followedID)
		} else {
			log.Printf("📤 Real-time follow request notification sent to user %d from user %d", followedID, followerID)
		}
	} else {
		log.Printf("ℹ️ User %d is offline; follow request saved to database, will be delivered when online", followedID)
	}
	controllers.WSClientsMutex.Unlock()
}

// HandleGroupInvitationWS sends a real-time invitation notification to the invitee if they're online
func HandleGroupInvitationWS(db *sql.DB, inviterID int, msg IncomingMessage) {
	inviteeID := msg.To
	if inviteeID <= 0 {
		log.Printf("❌ Invalid invitee user ID in group invitation from user %d", inviterID)
		return
	}

	groupID := msg.GroupID
	if groupID <= 0 {
		log.Printf("❌ Invalid group ID in invitation from user %d to user %d", inviterID, inviteeID)
		return
	}

	// Fetch inviter and group info for payload
	inviter, ierr := models.GetUserByID(db, inviterID)
	var inviterName string
	var inviterAvatar *string
	if ierr == nil && inviter != nil {
		inviterName = inviter.FirstName + " " + inviter.LastName
		inviterAvatar = inviter.AvatarPath
	}

	var groupInfo *models.Group
	if g, gerr := models.GetGroupByID(db, groupID); gerr == nil {
		groupInfo = g;
	}

	// Build notification payload
	notifPayload := map[string]interface{}{
		"type":          "group_invitation",
		"inviter_id":    inviterID,
		"inviter_name":  inviterName,
		"group_id":      groupID,
		"timestamp":     time.Now().Format("2006-01-02 15:04:05"),
	}
	if inviterAvatar != nil {
		notifPayload["inviter_avatar"] = *inviterAvatar
	}
	if groupInfo != nil {
		notifPayload["group_name"] = groupInfo.Title
	}

	responseJSON, _ := json.Marshal(notifPayload)

	// Send real-time notification if recipient is online
	controllers.WSClientsMutex.Lock()
	if recipientConn, exists := controllers.WSClients[inviteeID]; exists {
		err := recipientConn.WriteMessage(websocket.TextMessage, responseJSON)
		if err != nil {
			log.Printf("❌ Failed to send real-time group invitation to user %d: %v", inviteeID, err)
			delete(controllers.WSClients, inviteeID)
		} else {
			log.Printf("📤 Real-time group invitation sent to user %d from user %d", inviteeID, inviterID)
		}
	} else {
		log.Printf("ℹ️ User %d is offline; group invitation saved to database, will be delivered when online", inviteeID)
	}
	controllers.WSClientsMutex.Unlock()
}

// HandleJoinRequestWS sends a real-time join request notification to the group owner
// It assumes the persistent join request is created by the HTTP controller; this handler
// only delivers a real-time notification to the owner if they're online.
func HandleJoinRequestWS(db *sql.DB, requesterID int, msg IncomingMessage) {
	// Use msg.To if provided (owner id), otherwise resolve using group_id
	ownerID := msg.To
	groupID := msg.GroupID

	var groupInfo *models.Group
	if groupID > 0 {
		if g, err := models.GetGroupByID(db, groupID); err == nil && g != nil {
			groupInfo = g
			if ownerID == 0 {
				ownerID = g.OwnerID
			}
		}
	}

	if ownerID <= 0 {
		log.Printf("❌ Could not determine owner for join request from %d (group %d)", requesterID, groupID)
		return
	}

	// Build payload using requester and group info
	requester, rerr := models.GetUserByID(db, requesterID)
	var requesterName string
	var requesterAvatar *string
	if rerr == nil && requester != nil {
		requesterName = requester.FirstName + " " + requester.LastName
		requesterAvatar = requester.AvatarPath
	}

	payload := map[string]interface{}{
		"type":          "join_request",
		"requester_id":  requesterID,
		"requester_name": requesterName,
		"group_id":      groupID,
		"timestamp":     time.Now().Format("2006-01-02 15:04:05"),
	}
	if requesterAvatar != nil {
		payload["requester_avatar"] = *requesterAvatar
	}
	if groupInfo != nil {
		payload["group_name"] = groupInfo.Title
	}

	responseJSON, _ := json.Marshal(payload)

	// Send real-time notification to owner if online
	controllers.WSClientsMutex.Lock()
	if conn, exists := controllers.WSClients[ownerID]; exists {
		if err := conn.WriteMessage(websocket.TextMessage, responseJSON); err != nil {
			log.Printf("❌ Failed to send join request notification to owner %d: %v", ownerID, err)
			delete(controllers.WSClients, ownerID)
		} else {
			log.Printf("📤 Real-time join request notification sent to owner %d from user %d", ownerID, requesterID)
		}
	} else {
		log.Printf("ℹ️ Owner %d is offline; join request persisted in DB (owner will see later)", ownerID)
	}
	controllers.WSClientsMutex.Unlock()
}