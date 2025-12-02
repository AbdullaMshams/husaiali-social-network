package controllers

import (
	"database/sql"
	"encoding/json"
	"log"
	"net/http"
	"social-network-backend/backend/models"
	"social-network-backend/backend/pkg/db/session"
	"strings"
)

// NotificationResponse represents what we send to frontend
type NotificationResponse struct {
	ID        int         `json:"id"`
	ActorID   int         `json:"actor_id"`
	Type      string      `json:"type"`
	Payload   interface{} `json:"payload"`
	IsRead    int         `json:"is_read"`
	CreatedAt string      `json:"created_at"`
}

// HandleGetNotifications returns notifications for current session user
func HandleGetNotifications(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")

		// Ensure GET
		if r.Method != http.MethodGet {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}

		// Get user from session
		sid, err := session.GetSessionIDFromRequest(r)
		if err != nil {
			http.Error(w, "Not authenticated", http.StatusUnauthorized)
			return
		}
		sess, err := models.GetSessionByUUID(db, sid)
		if err != nil {
			log.Printf("GetNotifications: session lookup failed: %v", err)
			http.Error(w, "Not authenticated", http.StatusUnauthorized)
			return
		}

		rows, err := db.Query(`SELECT id, actor_id, type, payload, is_read, created_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC`, sess.UserID)
		if err != nil {
			log.Printf("HandleGetNotifications query error: %v", err)
			http.Error(w, "Failed to query notifications", http.StatusInternalServerError)
			return
		}
		defer rows.Close()

		var notifs []NotificationResponse
		for rows.Next() {
			var id int
			var actorID sql.NullInt64
			var ntype string
			var payload sql.NullString
			var isRead int
			var createdAt string
			if err := rows.Scan(&id, &actorID, &ntype, &payload, &isRead, &createdAt); err != nil {
				log.Printf("HandleGetNotifications scan error: %v", err)
				continue
			}
			var payloadObj interface{}
			if payload.Valid && strings.TrimSpace(payload.String) != "" {
				json.Unmarshal([]byte(payload.String), &payloadObj)
			}
			notifs = append(notifs, NotificationResponse{
				ID:        id,
				ActorID:   int(actorID.Int64),
				Type:      ntype,
				Payload:   payloadObj,
				IsRead:    isRead,
				CreatedAt: createdAt,
			})
		}

		json.NewEncoder(w).Encode(map[string]any{"notifications": notifs})
	}
}

// HandleMarkNotificationsRead marks given notification ids as read for the current user
func HandleMarkNotificationsRead(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		if r.Method != http.MethodPost {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}

		sid, err := session.GetSessionIDFromRequest(r)
		if err != nil {
			http.Error(w, "Not authenticated", http.StatusUnauthorized)
			return
		}
		sess, err := models.GetSessionByUUID(db, sid)
		if err != nil {
			log.Printf("HandleMarkNotificationsRead: session lookup failed: %v", err)
			http.Error(w, "Not authenticated", http.StatusUnauthorized)
			return
		}

		var payload struct{
			IDs []int `json:"ids"`
		}
		if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
			http.Error(w, "Invalid request body", http.StatusBadRequest)
			return
		}

		if len(payload.IDs) == 0 {
			json.NewEncoder(w).Encode(map[string]string{"status":"ok"})
			return
		}

		// Build query: UPDATE notifications SET is_read = 1 WHERE user_id = ? AND id IN (...)
		placeholders := strings.TrimRight(strings.Repeat("?,", len(payload.IDs)), ",")
		query := "UPDATE notifications SET is_read = 1 WHERE user_id = ? AND id IN (" + placeholders + ")"
		args := make([]interface{}, 0, len(payload.IDs)+1)
		args = append(args, sess.UserID)
		for _, id := range payload.IDs { args = append(args, id) }

		if _, err := db.Exec(query, args...); err != nil {
			log.Printf("HandleMarkNotificationsRead update error: %v", err)
			http.Error(w, "Failed to mark notifications", http.StatusInternalServerError)
			return
		}

		json.NewEncoder(w).Encode(map[string]string{"status":"ok"})
	}
}
