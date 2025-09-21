package main

import (
	"encoding/json"
	"log"
	"net/http"
	"social-network-backend/backend/ws"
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
}

// data from backend to frontend
type OutgoingMessage struct {
	Type      string `json:"type"`
	MessageID int64  `json:"message_id"`
	From      int    `json:"from"`
	To        int    `json:"to"`
	Content   string `json:"content"`
	TimeStamp string `json:"timestamp"`
}



func HandleWS(w http.ResponseWriter, r *http.Request ){
	// 1. Upgrade connection
	conn,err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		log.Printf("WebSocket upgrade error: %v", err)
		http.Error(w, "Failed to upgrade to websocket", http.StatusInternalServerError)
		return
	}
	defer conn.Close()

	  dummyUserID := 1 // This will come from your authentication later

	// 2. Add client to map FIRST
		ws.ClientsMutex.Lock()
		ws.Clients[dummyUserID] = conn
		ws.ClientsMutex.Unlock()

	// 3. Always remove client when connection closes
		defer func() {
			ws.ClientsMutex.Lock()
			delete(ws.Clients, dummyUserID)
			ws.ClientsMutex.Unlock()
		}()

	//4. notify others about new user
		
		newUser := map[string]any{
			"type":        "new_user",
			// "user_id":     user.ID,			AFTER DB
			// "username":    user.Username,	AFTER DB
			// "profile_pic": user.ProfilePic,  AFTER DB
			"online":      true,
		}

		jsonData, _ := json.Marshal(newUser)

		ws.ClientsMutex.Lock()

		   for userID, client := range ws.Clients {    
          if userID == dummyUserID { // Don't send to self
              continue
          }
          _ = client.WriteMessage(websocket.TextMessage, jsonData)
      }

		ws.ClientsMutex.Unlock()

	//5. READ LOOP
	for {
		_,msgBytes, err:= conn.ReadMessage()
		if err!= nil{
			if websocket.IsUnexpectedCloseError(err, websocket.CloseGoingAway, websocket.CloseAbnormalClosure){
				log.Printf("Unexpected close error: %v", err)
			}else{
				log.Printf("WebSocket read error for user %d: %v", "after db add userID", err)
			}
			break

		}


		var IncomingMessage IncomingMessage
		if err := json.Unmarshal(msgBytes, &IncomingMessage);err!=nil{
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
      ws.ClientsMutex.Lock()
      if targetClient, exists := ws.Clients[IncomingMessage.To]; exists {        
          _ = targetClient.WriteMessage(websocket.TextMessage, responseJSON)
      }
      ws.ClientsMutex.Unlock()

  case "typing":
      // Forward typing indicator to recipient    
      // ... similar logic
  }
	}
}