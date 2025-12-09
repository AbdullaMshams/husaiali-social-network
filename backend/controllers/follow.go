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

// POST /api/follows/{id}
func FollowUserHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {

		if r.Method != http.MethodPost {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}

		currentUserId, err := GetAuthenticatedUserID(db, r)
		if err != nil {
			log.Printf("authentication required: %v", err)
			http.Error(w, "Unauthorized", http.StatusUnauthorized)
			return
		}

		parts := strings.Split(r.URL.Path, "/")
		if len(parts) < 3 {
			http.Error(w, "Invalid URL", http.StatusBadRequest)
			return
		}

		followeeID, err := strconv.Atoi(parts[len(parts)-1])
		if err != nil {
			http.Error(w, "Invalid user ID", http.StatusBadRequest)
			return
		}

		if currentUserId == followeeID {
			http.Error(w, "You cannot follow yourself!", http.StatusBadRequest)
			return
		}

		err = models.FollowUser(db, currentUserId, followeeID)
		if err != nil {
			log.Printf("FollowUserHandler: failed to follow user %d -> %d: %v", currentUserId, followeeID, err)
			http.Error(w, "Internal server error", http.StatusInternalServerError)

			return
		}

		var status string

		err = db.QueryRow(`SELECT status FROM follows WHERE follower_id = ? AND followee_id = ?`, currentUserId, followeeID).Scan(&status)
		if err != nil {
			http.Error(w, "Follow relationship not found", http.StatusInternalServerError)
			return
		}

		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]string{
			"status": status,
		})
	}
}

// RespondToFollowHandler: POST /api/follows/{id}/respond
// Body: { "accept": true|false }
func RespondToFollowHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}

		currentUserId, err := GetAuthenticatedUserID(db, r)
		if err != nil {
			log.Printf("authentication required: %v", err)
			http.Error(w, "Unauthorized", http.StatusUnauthorized)
			return
		}

		parts := strings.Split(r.URL.Path, "/")
		if len(parts) < 4 {
			http.Error(w, "Invalid URL", http.StatusBadRequest)
			return
		}

		followerID, err := strconv.Atoi(parts[len(parts)-2])
		if err != nil {
			http.Error(w, "Invalid user ID", http.StatusBadRequest)
			return
		}

		if !strings.HasPrefix(r.Header.Get("Content-Type"), "application/json") {
			http.Error(w, "Expected application/json content type", http.StatusUnsupportedMediaType)
			return
		}

		var body struct {
			Accept bool `json:"accept"`
		}

		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			http.Error(w, "Invalid JSON body", http.StatusBadRequest)
			return
		}

		var status string
		err = db.QueryRow(`
    SELECT status FROM follows
    WHERE follower_id = ? AND followee_id = ?`,
			followerID, currentUserId,
		).Scan(&status)

		if err == sql.ErrNoRows {
			http.Error(w, "No follow request found", http.StatusNotFound)
			return
		}
		if err != nil {
			log.Printf("RespondToFollowHandler: DB error while checking follow status: %v", err)
			http.Error(w, "Database error", http.StatusInternalServerError)
			return
		}

		if status != "pending" {
			http.Error(w, "Request already processed", http.StatusBadRequest)
			return
		}

		err = models.RespondToFollowRequest(db, followerID, currentUserId, body.Accept)
		if err != nil {
			http.Error(w, "Failed to update follow request", http.StatusInternalServerError)
			return
		}

		resp := map[string]string{
			"status": map[bool]string{true: "accepted", false: "declined"}[body.Accept],
		}

		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(resp)

	}
}

// UnfollowHandler: DELETE /api/follows/{id}
func UnfollowHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodDelete {
			http.Error(w, "Method Not Allowed", http.StatusMethodNotAllowed)
			return
		}

		currentUserId, err := GetAuthenticatedUserID(db, r)
		if err != nil {
			log.Printf("authentication required: %v", err)
			http.Error(w, "Unauthorized", http.StatusUnauthorized)
			return
		}

		parts := strings.Split(r.URL.Path, "/")
		if len(parts) < 3 {
			http.Error(w, "Invalid URL", http.StatusBadRequest)
			return
		}

		followeeID, err := strconv.Atoi(parts[len(parts)-1])
		if err != nil {
			http.Error(w, "Invalid user ID", http.StatusBadRequest)
			return
		}

		if followeeID == currentUserId {
			http.Error(w, "You cannot unfollow yourself", http.StatusBadRequest)
			return
		}

		rows, err := models.UnfollowUser(db, currentUserId, followeeID)
		if err != nil {
			log.Printf("UnfollowHandler: failed to unfollow user %d -> %d: %v", currentUserId, followeeID, err)
			http.Error(w, "Internal Server Error", http.StatusInternalServerError)
			return
		}

		if rows == 0 {
			log.Printf("UnfollowHandler: no existing follow found for user %d -> %d", currentUserId, followeeID)
			w.WriteHeader(http.StatusNoContent)
			return
		}

		// Successfully unfollowed
		log.Printf("User %d unfollowed %d (rows affected: %d)", currentUserId, followeeID, rows)
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]string{"message": "Unfollowed successfully"})

	}
}

// ListFollowersHandler: GET /api/users/{id}/followers
func ListFollowersHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {

		if r.Method != http.MethodGet {
			http.Error(w, "Method Not Allowed", http.StatusMethodNotAllowed)
			return
		}

		_, err := GetAuthenticatedUserID(db, r)
		if err != nil {
			http.Error(w, "Unauthorized", http.StatusUnauthorized)
			return
		}

		// Extract the target user ID from URL
		parts := strings.Split(r.URL.Path, "/")
		if len(parts) < 4 {
			http.Error(w, "Invalid URL", http.StatusBadRequest)
			return
		}

		targetUserId, err := strconv.Atoi(parts[len(parts)-2])
		if err != nil {
			http.Error(w, "Invalid user ID", http.StatusBadRequest)
			return
		}

		// Same as above, privacy checks can be added later

		users, err := models.GetFollowers(db, targetUserId)
		if err != nil {
			log.Printf("ListFollowersHandler: failed to get followers for user %d: %v", targetUserId, err)
			http.Error(w, "Failed to fetch followers list", http.StatusInternalServerError)
			return
		}

		w.Header().Set("Content-Type", "application/json")
		if users == nil {
			users = []models.User{}
		}
		json.NewEncoder(w).Encode(users)
	}
}

// ListFollowingHandler: GET /api/users/{id}/following
func ListFollowingHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {

		// Only GET requests are allowed
		if r.Method != http.MethodGet {
			http.Error(w, "Method Not Allowed", http.StatusMethodNotAllowed)
			return
		}

		// Authenticate the viewer
		_, err := GetAuthenticatedUserID(db, r)
		if err != nil {
			http.Error(w, "Unauthorized", http.StatusUnauthorized)
			return
		}

		// Extract the target user ID from the URL
		parts := strings.Split(r.URL.Path, "/")
		if len(parts) < 4 {
			http.Error(w, "Invalid URL", http.StatusBadRequest)
			return
		}

		targetUserId, err := strconv.Atoi(parts[len(parts)-2])
		if err != nil {
			http.Error(w, "Invalid user ID", http.StatusBadRequest)
			return
		}

		// For now: skip privacy enforcement; add later if needed

		users, err := models.GetFollowing(db, targetUserId)
		if err != nil {
			log.Printf("ListFollowingHandler: failed to get following list for user %d: %v", targetUserId, err)
			http.Error(w, "Failed to fetch following list", http.StatusInternalServerError)
			return
		}

		w.Header().Set("Content-Type", "application/json")
		if users == nil {
			users = []models.User{}
		}
		json.NewEncoder(w).Encode(users)
	}
}

// ListPendingRequestsHandler: GET /api/users/{id}/pending
func ListPendingRequestsHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			http.Error(w, "Method Not Allowed", http.StatusMethodNotAllowed)
			return
		}

		currentUserId, err := GetAuthenticatedUserID(db, r)
		if err != nil {
			http.Error(w, "Unauthorized", http.StatusUnauthorized)
			return
		}

		// Extract the target user ID from URL
		parts := strings.Split(r.URL.Path, "/")
		if len(parts) < 4 {
			http.Error(w, "Invalid URL", http.StatusBadRequest)
			return
		}

		targetUserId, err := strconv.Atoi(parts[len(parts)-2])
		if err != nil {
			http.Error(w, "Invalid user ID", http.StatusBadRequest)
			return
		}

		// Only allow users to see their own pending requests
		if currentUserId != targetUserId {
			http.Error(w, "Forbidden", http.StatusForbidden)
			return
		}

		users, err := models.GetPendingRequests(db, targetUserId)
		if err != nil {
			log.Printf("ListPendingRequestsHandler: failed to get pending requests for user %d: %v", targetUserId, err)
			http.Error(w, "Failed to fetch pending requests", http.StatusInternalServerError)
			return
		}

		w.Header().Set("Content-Type", "application/json")
		if users == nil {
			users = []models.User{}
		}
		json.NewEncoder(w).Encode(users)
	}
}

// GetMutualFriendsHandler: GET /api/users/mutual-friends
func GetMutualFriendsHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			http.Error(w, "Method Not Allowed", http.StatusMethodNotAllowed)
			return
		}

		currentUserId, err := GetAuthenticatedUserID(db, r)
		if err != nil {
			http.Error(w, "Unauthorized", http.StatusUnauthorized)
			return
		}

		// GetMutualFollowers is in models package (private_message.go)
		users, err := models.GetMutualFollowers(db, currentUserId)
		if err != nil {
			log.Printf("GetMutualFriendsHandler: failed to get mutual friends for user %d: %v", currentUserId, err)
			http.Error(w, "Failed to fetch mutual friends", http.StatusInternalServerError)
			return
		}

		w.Header().Set("Content-Type", "application/json")
		if users == nil {
			users = []models.User{}
		}
		json.NewEncoder(w).Encode(users)
	}
}
