package controllers

import (
	"database/sql"
	"encoding/json"
	"log"
	"net/http"
	"strconv"
	"strings"
	"social-network-backend/backend/models"
)


// HandleGetUserChats returns user's groups with last messages
func HandleGetUserChats(db *sql.DB) http.HandlerFunc {
return func(w http.ResponseWriter, r *http.Request) {
w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Access-Control-Allow-Methods", "GET, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")

		// Handle preflight
		if r.Method == http.MethodOptions{
			w.WriteHeader(http.StatusOK)
			return
		}

		//Only allow GET
		if r.Method != http.MethodGet{
			http.Error(w, `{"error":"method not allowed"}`, http.StatusMethodNotAllowed)
			return
		}

		// Get authenticated user
		userID, err := GetAuthenticatedUserID(db, r)
		if err  != nil{
			log.Printf("GetUserChats: authentication required: %v", err)
			http.Error(w, `{"error":"authentication required"}`, http.StatusUnauthorized)
			return
		}

		// Get user's groups with last messages
		groups, err := models.GetUserGroupsWithLastMessage(db, userID)
		if err != nil{
			log.Printf("GetUserChats: failed to get groups: %v", err)
			http.Error(w, `{"error":"failed to get chats"}`, http.StatusInternalServerError)
			return
		}

		//Return response
		resp := map[string]interface{}{
			"success": true,
			"chats": groups,
		}

		if err := json.NewEncoder(w).Encode(resp); err != nil{
			log.Printf("GetUserChats: failed to encode response: %v", err)
		}
	}
}

// HandleGetGroupMessages returns messages for a specific group
func HandleGetGroupMessages(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Access-Control-Allow-Methods", "GET, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")

		// Handle preflight
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusOK)
			return
		}

		// Only allow GET
		if r.Method != http.MethodGet {
			http.Error(w, `{"error":"method not allowed"}`, http.StatusMethodNotAllowed)
			return
		}

		// Get authenticated user
		userID, err := GetAuthenticatedUserID(db, r)
		if err != nil {
			log.Printf("GetGroupMessages: authentication required: %v", err)
			http.Error(w, `{"error":"authentication required"}`, http.StatusUnauthorized)
			return
		}

		// Extract group ID from URL path
		path := strings.TrimPrefix(r.URL.Path, "/api/groups/")
		parts := strings.Split(path, "/")
		if len(parts) < 1 {
			http.Error(w, `{"error":"invalid group ID"}`, http.StatusBadRequest)
			return
		}

		groupID, err := strconv.Atoi(parts[0])
		if err != nil {
			http.Error(w, `{"error":"invalid group ID"}`, http.StatusBadRequest)
			return
		}

		// Verify user is a member of the group
		isMember, err := models.IsGroupMember(db, groupID, userID)
		if err != nil {
			log.Printf("GetGroupMessages: failed to check membership: %v", err)
			http.Error(w, `{"error":"failed to verify membership"}`, http.StatusInternalServerError)
			return
		}
		if !isMember {
			http.Error(w, `{"error":"not a member of this group"}`, http.StatusForbidden)
			return
		}

		// Get messages (limit to 100 recent messages)
		messages, err := models.GetGroupChatHistory(db, groupID, 100)
		if err != nil {
			log.Printf("GetGroupMessages: failed to get messages: %v", err)
			http.Error(w, `{"error":"failed to get messages"}`, http.StatusInternalServerError)
			return
		}

		// Return response
		resp := map[string]interface{}{
			"success":  true,
			"messages": messages,
		}

		if err := json.NewEncoder(w).Encode(resp); err != nil {
			log.Printf("GetGroupMessages: failed to encode response: %v", err)
		}
	}
}

// HandleSendGroupMessage sends a message to a group
func HandleSendGroupMessage(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Access-Control-Allow-Methods", "POST, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")

		// Handle preflight
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusOK)
			return
		}

		// Only allow POST
		if r.Method != http.MethodPost {
			http.Error(w, `{"error":"method not allowed"}`, http.StatusMethodNotAllowed)
			return
		}

		// Get authenticated user
		userID, err := GetAuthenticatedUserID(db, r)
		if err != nil {
			log.Printf("SendGroupMessage: authentication required: %v", err)
			http.Error(w, `{"error":"authentication required"}`, http.StatusUnauthorized)
			return
		}

		// Extract group ID from URL path
		path := strings.TrimPrefix(r.URL.Path, "/api/groups/")
		parts := strings.Split(path, "/")
		if len(parts) < 1 {
			http.Error(w, `{"error":"invalid group ID"}`, http.StatusBadRequest)
			return
		}

		groupID, err := strconv.Atoi(parts[0])
		if err != nil {
			http.Error(w, `{"error":"invalid group ID"}`, http.StatusBadRequest)
			return
		}

		// Verify user is a member of the group
		isMember, err := models.IsGroupMember(db, groupID, userID)
		if err != nil {
			log.Printf("SendGroupMessage: failed to check membership: %v", err)
			http.Error(w, `{"error":"failed to verify membership"}`, http.StatusInternalServerError)
			return
		}
		if !isMember {
			http.Error(w, `{"error":"not a member of this group"}`, http.StatusForbidden)
			return
		}

		// Parse request body
		var req struct {
			Content string `json:"content"`
		}
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			http.Error(w, `{"error":"invalid request body"}`, http.StatusBadRequest)
			return
		}

		// Validate content
		if strings.TrimSpace(req.Content) == "" {
			http.Error(w, `{"error":"message content cannot be empty"}`, http.StatusBadRequest)
			return
		}

		// Save message
		messageID, timestamp, err := models.SaveGroupMessage(db, groupID, userID, req.Content)
		if err != nil {
			log.Printf("SendGroupMessage: failed to save message: %v", err)
			http.Error(w, `{"error":"failed to send message"}`, http.StatusInternalServerError)
			return
		}

		// Return response
		resp := map[string]interface{}{
			"success":    true,
			"message_id": messageID,
			"timestamp":  timestamp,
		}

		if err := json.NewEncoder(w).Encode(resp); err != nil {
			log.Printf("SendGroupMessage: failed to encode response: %v", err)
		}
	}
}


//HandleGetGroupMembers returns members of a specific group
func HandleGetGroupMembers(db *sql.DB) http.HandlerFunc {
    return func(w http.ResponseWriter, r *http.Request) {
w.Header().Set("Content-Type", "application/json")
w.Header().Set("Access-Control-Allow-Methods", "GET, OPTIONS")
w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")

//Handle Options
if r.Method == http.MethodOptions{
	w.WriteHeader(http.StatusOK)
	return
}

//Only allow GET

if r.Method != http.MethodGet{
	http.Error(w, `{"error":"method not allowed"}`, http.StatusMethodNotAllowed)
			return
}


//Get authenticated user
userID, err := GetAuthenticatedUserID(db, r)
if err  != nil{
	log.Printf("GetGroupMembers: authentication required: %v", err)
	http.Error(w, `{"error":"authentication required"}`, http.StatusUnauthorized)
	return
}

// 5. Extract group ID from URL
// Extract group ID from URL path
		path := strings.TrimPrefix(r.URL.Path, "/api/groups/")
		parts := strings.Split(path, "/")
		if len(parts) < 1 {
			http.Error(w, `{"error":"invalid group ID"}`, http.StatusBadRequest)
			return
		}

		groupID, err := strconv.Atoi(parts[0])
		if err != nil {
			http.Error(w, `{"error":"invalid group ID"}`, http.StatusBadRequest)
			return
		}
//Verify user is a member of the group
isMember, err := models.IsGroupMember(db, groupID, userID)
if err != nil {
	log.Printf("GetGroupMembers: failed to check membership: %v", err)
	http.Error(w, `{"error":"failed to verify membership"}`, http.StatusInternalServerError)
	return
}

if !isMember {
	http.Error(w, `{"error":"not a member of this group"}`, http.StatusForbidden)
	return
}

// Get group members
members, err := models.GetGroupMembers(db, groupID)
if err != nil {
	log.Printf("GetGroupMembers: failed to get members: %v", err)
	http.Error(w, `{"error":"failed to get members"}`, http.StatusInternalServerError)
	return
}

// Return response
resp := map[string]interface{}{
	"success": true,
	"members": members,
}

if err := json.NewEncoder(w).Encode(resp); err != nil {
	log.Printf("GetGroupMembers: failed to encode response: %v", err)
}
	}
}