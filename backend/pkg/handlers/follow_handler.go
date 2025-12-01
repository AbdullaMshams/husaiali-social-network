package handlers

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"social-network-backend/backend/models"
	"strconv"
	"sync"
	"time"

	"github.com/gorilla/websocket"
)

// Global WebSocket clients and mutex (exported for use across packages)
var (
	WSClients      = make(map[int]*websocket.Conn)
	WSClientsMutex = &sync.Mutex{}
)

func FollowUserHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		followerID := 1 // get from auth middleware later
		followedID, _ := strconv.Atoi(r.URL.Query().Get("id"))

		err := models.FollowUser(db, followerID, followedID)
		if err != nil {
			http.Error(w, err.Error(), 400)
			return
		}

		// Send follow request notification via WebSocket
		SendFollowRequestNotification(followerID, followedID, db)

		json.NewEncoder(w).Encode(map[string]string{"status": "ok"})
	}
}

// SendFollowRequestNotification sends a follow request notification via WebSocket
func SendFollowRequestNotification(followerID int, followedID int, db *sql.DB) {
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
	notification := map[string]interface{}{
		"type":                  "follow_request",
		"from":                  followerID,
		"to":                    followedID,
		"timestamp":             time.Now().Format("2006-01-02 15:04:05"),
		"notification_title":    fmt.Sprintf("%s wants to follow you", follower.FirstName),
		"notification_message":  fmt.Sprintf("%s %s sent you a follow request", follower.FirstName, follower.LastName),
		"notification_data": map[string]interface{}{
			"follower_id":     followerID,
			"follower_name":   follower.FirstName + " " + follower.LastName,
			"follower_avatar": avatarURL,
		},
	}

	// Send to the target user if they're online
	WSClientsMutex.Lock()
	if targetClient, exists := WSClients[followedID]; exists {
		responseJSON, _ := json.Marshal(notification)
		err := targetClient.WriteMessage(websocket.TextMessage, responseJSON)
		if err != nil {
			log.Printf("❌ Failed to send follow request notification to user %d: %v", followedID, err)
			delete(WSClients, followedID)
		} else {
			log.Printf("✅ Follow request notification sent to user %d from user %d", followedID, followerID)
		}
	} else {
		log.Printf("⚠️ User %d is not online, notification will be queued in database", followedID)
		// TODO: Save notification to database for offline users
	}
	WSClientsMutex.Unlock()
}
