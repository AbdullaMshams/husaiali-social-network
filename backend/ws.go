package main

import (
	"encoding/json"
	"log"
	"math/rand"
	"net/http"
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
}

// StoredMessage used for history (exported fields so JSON marshals)
type StoredMessage struct {
	Content   string `json:"content"`
	From      int    `json:"from"`
	Room      string `json:"room"`
	Timestamp string `json:"timestamp"`
}

const MaxMessagesPerRoom = 10

var (
	Clients      = make(map[int]*websocket.Conn)
	ClientsMutex = &sync.Mutex{}

	RoomMessages   = make(map[string][]StoredMessage)
	roomMessagesMu sync.RWMutex

	Rooms = make(map[string]map[int]bool)
)

func HandleWS(w http.ResponseWriter, r *http.Request) {

	// 1. Upgrade connection
	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		log.Printf("WebSocket upgrade error: %v", err)
		http.Error(w, "Failed to upgrade to websocket", http.StatusInternalServerError)
		return
	}
	defer conn.Close()

	dummyUserID := rand.Intn(1000) + 1 // Generate random user ID for testing
	log.Printf("New user connected with ID: %d", dummyUserID)

	// 2. Add client to map FIRST
	ClientsMutex.Lock()
	Clients[dummyUserID] = conn
	ClientsMutex.Unlock()

	// 3. Always remove client when connection closes
	defer func() {
		ClientsMutex.Lock()
		delete(Clients, dummyUserID)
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
		if userID == dummyUserID { // Don't send to self
			continue
		}
		_ = client.WriteMessage(websocket.TextMessage, jsonData)
	}

	ClientsMutex.Unlock()

	//5. READ LOOP
	for {
		_, msgBytes, err := conn.ReadMessage()
		if err != nil {
			if websocket.IsUnexpectedCloseError(err, websocket.CloseGoingAway, websocket.CloseAbnormalClosure) {
				log.Printf("Unexpected close error: %v", err)
			} else {
				log.Printf("WebSocket read error for user %d: %v", "after db add userID", err)
			}
			break

		}

		var IncomingMessage IncomingMessage
		if err := json.Unmarshal(msgBytes, &IncomingMessage); err != nil {
			log.Printf("Error decoding incoming message: %v", err)
			continue
		}

		//MESSAGES TYPES FOR TESTING
		switch IncomingMessage.Type {
		case "message":
			// For now, let's just echo the message back to test
			response := OutgoingMessage{
				Type:      "message",
				From:      dummyUserID,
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
			ClientsMutex.Lock()
			if members, ok := Rooms[IncomingMessage.Room]; ok {
				for memberID := range members {
					if memberID == dummyUserID {
						continue
					}

					if conn, ok := Clients[memberID]; ok {
						outgoing := OutgoingMessage{
							Type:     "typing_indicator",
							From:     dummyUserID,
							Room:     IncomingMessage.Room,
							IsTyping: IncomingMessage.IsTyping,
						}
						responseJSON, _ := json.Marshal(outgoing)
						conn.WriteMessage(websocket.TextMessage, responseJSON)
					}
				}
			}
			ClientsMutex.Unlock()
		case "join_room":
			ClientsMutex.Lock()
			JoinRoom(dummyUserID, IncomingMessage.Room)
			if conn, ok := Clients[dummyUserID]; ok {
				history := getRecentMessages(IncomingMessage.Room)

				payload := struct {
					Type     string          `json:"type"`
					Room     string          `json:"room"`
					Messages []StoredMessage `json:"messages"`
				}{
					Type:     "history",
					Room:     IncomingMessage.Room,
					Messages: history,
				}
				responseJSON, _ := json.Marshal(payload)
				conn.WriteMessage(websocket.TextMessage, responseJSON)
			}
			ClientsMutex.Unlock()

		case "leave_room":
			ClientsMutex.Lock()
			LeaveRoom(dummyUserID, IncomingMessage.Room)
			ClientsMutex.Unlock()

		case "chat_message":
			ClientsMutex.Lock()
			if members, ok := Rooms[IncomingMessage.Room]; ok {
				for memberID := range members {
					if memberID == dummyUserID {
						continue
					}
					if conn, ok := Clients[memberID]; ok {
						outgoing := OutgoingMessage{
							Type:      "chat_message",
							Content:   IncomingMessage.Content,
							From:      dummyUserID,
							Room:      IncomingMessage.Room,
							TimeStamp: time.Now().Format("2006-01-02 15:04:05"),
						}
						responseJSON, _ := json.Marshal(outgoing)
						conn.WriteMessage(websocket.TextMessage, responseJSON)
					}
				}

				// Store message only if room exists
				stored := StoredMessage{
					Content:   IncomingMessage.Content,
					From:      dummyUserID,
					Room:      IncomingMessage.Room,
					Timestamp: time.Now().UTC().Format(time.RFC3339),
				}
				addMessageToRoom(stored)
			}
			ClientsMutex.Unlock()
		}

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

// store new message
func addMessageToRoom(m StoredMessage) {
	roomMessagesMu.Lock()
	defer roomMessagesMu.Unlock()

	msgs := RoomMessages[m.Room]
	msgs = append(msgs, m)

	if len(msgs) > MaxMessagesPerRoom {
		msgs = msgs[len(msgs)-MaxMessagesPerRoom:]
	}

	RoomMessages[m.Room] = msgs
}

// fetch last messages safely for a client
func getRecentMessages(room string) []StoredMessage {
	roomMessagesMu.RLock()
	defer roomMessagesMu.RUnlock()

	msgs := RoomMessages[room]
	if len(msgs) == 0 {
		return nil
	}

	copyMsgs := make([]StoredMessage, len(msgs))
	copy(copyMsgs, msgs)
	return copyMsgs
}
