package controllers

import (
	"database/sql"
	"encoding/json"
	"log"
	"net/http"
	"social-network-backend/backend/models"
	"strconv"
	"strings"
)

// HandleGetNotifications returns all notifications for the logged-in user
func HandleGetNotifications(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")

		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusOK)
			return
		}

		if r.Method != http.MethodGet {
			http.Error(w, `{"error":"method not allowed"}`, http.StatusMethodNotAllowed)
			return
		}

		// Get user ID from session
		userID, err := GetAuthenticatedUserID(db, r)
		if err != nil {
			http.Error(w, `{"error":"unauthorized"}`, http.StatusUnauthorized)
			return
		}

		notifications, err := models.GetUserNotifications(db, userID)
		if err != nil {
			log.Printf("Error getting notifications: %v", err)
			http.Error(w, `{"error":"failed to get notifications"}`, http.StatusInternalServerError)
			return
		}

		json.NewEncoder(w).Encode(notifications)
	}
}

// HandleGetUnreadCount returns the count of unread notifications
func HandleGetUnreadCount(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")

		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusOK)
			return
		}

		if r.Method != http.MethodGet {
			http.Error(w, `{"error":"method not allowed"}`, http.StatusMethodNotAllowed)
			return
		}

		userID, err := GetAuthenticatedUserID(db, r)
		if err != nil {
			http.Error(w, `{"error":"unauthorized"}`, http.StatusUnauthorized)
			return
		}

		count, err := models.GetUnreadNotificationCount(db, userID)
		if err != nil {
			log.Printf("Error getting unread count: %v", err)
			http.Error(w, `{"error":"failed to get unread count"}`, http.StatusInternalServerError)
			return
		}

		json.NewEncoder(w).Encode(map[string]int{"count": count})
	}
}

// HandleMarkNotificationRead marks a single notification as read
func HandleMarkNotificationRead(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")

		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusOK)
			return
		}

		if r.Method != http.MethodPut && r.Method != http.MethodPatch {
			http.Error(w, `{"error":"method not allowed"}`, http.StatusMethodNotAllowed)
			return
		}

		userID, err := GetAuthenticatedUserID(db, r)
		if err != nil {
			http.Error(w, `{"error":"unauthorized"}`, http.StatusUnauthorized)
			return
		}

		// Extract notification ID from path: /api/notifications/123/read
		path := strings.TrimPrefix(r.URL.Path, "/api/notifications/")
		parts := strings.Split(path, "/")
		if len(parts) < 1 {
			http.Error(w, `{"error":"invalid path"}`, http.StatusBadRequest)
			return
		}

		notificationID, err := strconv.Atoi(parts[0])
		if err != nil {
			http.Error(w, `{"error":"invalid notification ID"}`, http.StatusBadRequest)
			return
		}

		err = models.MarkNotificationAsRead(db, notificationID, userID)
		if err != nil {
			log.Printf("Error marking notification as read: %v", err)
			http.Error(w, `{"error":"failed to mark as read"}`, http.StatusInternalServerError)
			return
		}

		json.NewEncoder(w).Encode(map[string]string{"status": "ok"})
	}
}

// HandleMarkAllRead marks all notifications as read for the user
func HandleMarkAllRead(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")

		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusOK)
			return
		}

		if r.Method != http.MethodPut && r.Method != http.MethodPatch {
			http.Error(w, `{"error":"method not allowed"}`, http.StatusMethodNotAllowed)
			return
		}

		userID, err := GetAuthenticatedUserID(db, r)
		if err != nil {
			http.Error(w, `{"error":"unauthorized"}`, http.StatusUnauthorized)
			return
		}

		err = models.MarkAllNotificationsAsRead(db, userID)
		if err != nil {
			log.Printf("Error marking all as read: %v", err)
			http.Error(w, `{"error":"failed to mark all as read"}`, http.StatusInternalServerError)
			return
		}

		json.NewEncoder(w).Encode(map[string]string{"status": "ok"})
	}
}

// HandleDeleteNotification deletes a single notification
func HandleDeleteNotification(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")

		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusOK)
			return
		}

		if r.Method != http.MethodDelete {
			http.Error(w, `{"error":"method not allowed"}`, http.StatusMethodNotAllowed)
			return
		}

		userID, err := GetAuthenticatedUserID(db, r)
		if err != nil {
			http.Error(w, `{"error":"unauthorized"}`, http.StatusUnauthorized)
			return
		}

		// Extract notification ID from path: /api/notifications/123
		path := strings.TrimPrefix(r.URL.Path, "/api/notifications/")
		notificationID, err := strconv.Atoi(strings.TrimSuffix(path, "/"))
		if err != nil {
			http.Error(w, `{"error":"invalid notification ID"}`, http.StatusBadRequest)
			return
		}

		err = models.DeleteNotification(db, notificationID, userID)
		if err != nil {
			if err == sql.ErrNoRows {
				http.Error(w, `{"error":"notification not found"}`, http.StatusNotFound)
				return
			}
			log.Printf("Error deleting notification: %v", err)
			http.Error(w, `{"error":"failed to delete notification"}`, http.StatusInternalServerError)
			return
		}

		json.NewEncoder(w).Encode(map[string]string{"status": "deleted"})
	}
}

// HandleDeleteAllNotifications deletes all notifications for the user
func HandleDeleteAllNotifications(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")

		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusOK)
			return
		}

		if r.Method != http.MethodDelete {
			http.Error(w, `{"error":"method not allowed"}`, http.StatusMethodNotAllowed)
			return
		}

		userID, err := GetAuthenticatedUserID(db, r)
		if err != nil {
			http.Error(w, `{"error":"unauthorized"}`, http.StatusUnauthorized)
			return
		}

		err = models.DeleteAllNotifications(db, userID)
		if err != nil {
			log.Printf("Error deleting all notifications: %v", err)
			http.Error(w, `{"error":"failed to delete notifications"}`, http.StatusInternalServerError)
			return
		}

		json.NewEncoder(w).Encode(map[string]string{"status": "deleted"})
	}
}
