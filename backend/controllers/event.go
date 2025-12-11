package controllers

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"social-network-backend/backend/models"
	"strconv"
	"strings"
)

type WSNotification struct {
	Type    string `json:"type"`
	GroupName string    `json:"group_name,omitempty"`
	EventName string    `json:"event_name,omitempty"`
	From    string    `json:"from"`
}


// HandleCreateEvent creates a new event for a group
func HandleCreateEvent(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		// Set CORS headers
		w.Header().Set("Access-Control-Allow-Origin", "http://localhost:3000")
		w.Header().Set("Access-Control-Allow-Credentials", "true")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type")

		// Handle preflight
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusOK)
			return
		}

		if r.Method != http.MethodPost {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}

		// Get authenticated user
		userID, err := GetAuthenticatedUserID(db, r)
		if err != nil {
			http.Error(w, "Unauthorized", http.StatusUnauthorized)
			return
		}

		// Extract group ID from URL path: /api/groups/{id}/events
		pathParts := strings.Split(r.URL.Path, "/")
		if len(pathParts) < 4 {
			http.Error(w, "Invalid URL", http.StatusBadRequest)
			return
		}
		groupID, err := strconv.Atoi(pathParts[3])
		if err != nil {
			http.Error(w, "Invalid group ID", http.StatusBadRequest)
			return
		}

		// Verify user is a member of the group
		isMember, err := models.IsGroupMember(db, groupID, userID)
		if err != nil {
			http.Error(w, "Failed to verify group membership", http.StatusInternalServerError)
			return
		}
		if !isMember {
			http.Error(w, "You must be a member of this group to create events", http.StatusForbidden)
			return
		}

		// Parse request body
		var req struct {
			Title       string `json:"title"`
			Description string `json:"description"`
			EventTime   string `json:"event_time"`
		}

		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			http.Error(w, "Invalid request body", http.StatusBadRequest)
			return
		}

		// Validate required fields
		if req.Title == "" || req.EventTime == "" {
			http.Error(w, "Title and event time are required", http.StatusBadRequest)
			return
		}

		// Create the event
		eventID, err := models.CreateEvent(db, groupID, userID, req.Title, req.Description, req.EventTime)
		if err != nil {
			http.Error(w, "Failed to create event: "+err.Error(), http.StatusInternalServerError)
			return
		}

		var groupInfo *models.Group
		if g, gerr := models.GetGroupByID(db, groupID); gerr == nil {
		groupInfo = g;
		}
		gName := ""
		if groupInfo != nil {
		 gName = groupInfo.Title
		}

		inviter, ierr := models.GetUserByID(db, userID)
			var inviterName string

	if ierr == nil && inviter != nil {
		inviterName = inviter.FirstName + " " + inviter.LastName
	}


		//send ws notif to all group members (except the creator)
		members, membersErr := models.GetGroupMembers(db, groupID)
		wsNotif := WSNotification{
			Type:      "new_group_event",
			GroupName: gName,
			From:      inviterName,
		}
		payload, _ := json.Marshal(wsNotif)
		if membersErr == nil {
			for _, member := range members {
				// Skip the event creator - they don't need notification about their own event
				if member.ID == userID {
					continue
				}
				SendNotification(member.ID, payload)
			}
		}
		// Return success response
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success":  true,
			"event_id": eventID,
			"message":  "Event created successfully",
		})
	}
}

// HandleGetGroupEvents returns all events for a specific group
func HandleGetGroupEvents(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		// Set CORS headers
		w.Header().Set("Access-Control-Allow-Origin", "http://localhost:3000")
		w.Header().Set("Access-Control-Allow-Credentials", "true")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type")

		// Handle preflight
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusOK)
			return
		}

		if r.Method != http.MethodGet {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}

		// Get authenticated user
		userID, err := GetAuthenticatedUserID(db, r)
		if err != nil {
			http.Error(w, "Unauthorized", http.StatusUnauthorized)
			return
		}

		// Extract group ID from URL path: /api/groups/{id}/events
		pathParts := strings.Split(r.URL.Path, "/")
		if len(pathParts) < 4 {
			http.Error(w, "Invalid URL", http.StatusBadRequest)
			return
		}
		groupID, err := strconv.Atoi(pathParts[3])
		if err != nil {
			http.Error(w, "Invalid group ID", http.StatusBadRequest)
			return
		}

		// Verify user is a member of the group
		isMember, err := models.IsGroupMember(db, groupID, userID)
		if err != nil {
			http.Error(w, "Failed to verify group membership", http.StatusInternalServerError)
			return
		}
		if !isMember {
			http.Error(w, "You must be a member of this group to view events", http.StatusForbidden)
			return
		}

		// Get events for the group
		events, err := models.GetEventsByGroupID(db, groupID, userID)
		if err != nil {
			http.Error(w, "Failed to get events: "+err.Error(), http.StatusInternalServerError)
			return
		}

		// Return events
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": true,
			"events":  events,
		})
	}
}

// HandleRespondToEvent handles user responses to an event
func HandleRespondToEvent(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		// Set CORS headers
		w.Header().Set("Access-Control-Allow-Origin", "http://localhost:3000")
		w.Header().Set("Access-Control-Allow-Credentials", "true")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type")

		// Handle preflight
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusOK)
			return
		}

		if r.Method != http.MethodPost {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}

		// Get authenticated user
		userID, err := GetAuthenticatedUserID(db, r)
		if err != nil {
			http.Error(w, "Unauthorized", http.StatusUnauthorized)
			return
		}

		// Extract event ID from URL path: /api/events/{id}/respond
		pathParts := strings.Split(r.URL.Path, "/")
		if len(pathParts) < 4 {
			http.Error(w, "Invalid URL", http.StatusBadRequest)
			return
		}
		eventID, err := strconv.Atoi(pathParts[3])
		if err != nil {
			http.Error(w, "Invalid event ID", http.StatusBadRequest)
			return
		}

		// Get the event to verify group membership
		event, err := models.GetEventByID(db, eventID, userID)
		if err != nil {
			http.Error(w, "Event not found", http.StatusNotFound)
			return
		}

		// Verify user is a member of the group
		isMember, err := models.IsGroupMember(db, event.GroupID, userID)
		if err != nil {
			http.Error(w, "Failed to verify group membership", http.StatusInternalServerError)
			return
		}
		if !isMember {
			http.Error(w, "You must be a member of this group to respond to events", http.StatusForbidden)
			return
		}

		// Parse request body
		var req struct {
			Response string `json:"response"`
		}

		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			http.Error(w, "Invalid request body", http.StatusBadRequest)
			return
		}

		// Respond to the event
		if err := models.RespondToEvent(db, eventID, userID, req.Response); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}

		// Return success response
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": true,
			"message": "Response recorded successfully",
		})
	}
}

// HandleDeleteEvent deletes an event (only creator can delete)
func HandleDeleteEvent(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		// Set CORS headers
		w.Header().Set("Access-Control-Allow-Origin", "http://localhost:3000")
		w.Header().Set("Access-Control-Allow-Credentials", "true")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type")

		// Handle preflight
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusOK)
			return
		}

		if r.Method != http.MethodDelete {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}

		// Get authenticated user
		userID, err := GetAuthenticatedUserID(db, r)
		if err != nil {
			http.Error(w, "Unauthorized", http.StatusUnauthorized)
			return
		}

		// Extract event ID from URL path: /api/events/{id}
		pathParts := strings.Split(r.URL.Path, "/")
		if len(pathParts) < 4 {
			http.Error(w, "Invalid URL", http.StatusBadRequest)
			return
		}
		eventID, err := strconv.Atoi(pathParts[3])
		if err != nil {
			http.Error(w, "Invalid event ID", http.StatusBadRequest)
			return
		}

		// Get the event to verify creator
		event, err := models.GetEventByID(db, eventID, userID)
		if err != nil {
			http.Error(w, "Event not found", http.StatusNotFound)
			return
		}

		// Verify user is the creator
		if event.CreatorID != userID {
			http.Error(w, "Only the event creator can delete this event", http.StatusForbidden)
			return
		}

		// Delete the event
		if err := models.DeleteEvent(db, eventID); err != nil {
			http.Error(w, "Failed to delete event: "+err.Error(), http.StatusInternalServerError)
			return
		}

		// Return success response
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": true,
			"message": "Event deleted successfully",
		})
	}
}

// HandleGetEventResponders returns lists of users who responded to an event
func HandleGetEventResponders(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		// Set CORS headers
		w.Header().Set("Access-Control-Allow-Origin", "http://localhost:3000")
		w.Header().Set("Access-Control-Allow-Credentials", "true")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type")

		// Handle preflight
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusOK)
			return
		}

		if r.Method != http.MethodGet {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}

		// Get authenticated user
		userID, err := GetAuthenticatedUserID(db, r)
		if err != nil {
			http.Error(w, "Unauthorized", http.StatusUnauthorized)
			return
		}

		// Extract event ID from URL path: /api/events/{id}/responders
		pathParts := strings.Split(r.URL.Path, "/")
		if len(pathParts) < 4 {
			http.Error(w, "Invalid URL", http.StatusBadRequest)
			return
		}
		eventID, err := strconv.Atoi(pathParts[3])
		if err != nil {
			http.Error(w, "Invalid event ID", http.StatusBadRequest)
			return
		}

		// Get the event to verify group membership
		event, err := models.GetEventByID(db, eventID, userID)
		if err != nil {
			http.Error(w, "Event not found", http.StatusNotFound)
			return
		}

		// Verify user is a member of the group
		isMember, err := models.IsGroupMember(db, event.GroupID, userID)
		if err != nil {
			http.Error(w, "Failed to verify group membership", http.StatusInternalServerError)
			return
		}
		if !isMember {
			http.Error(w, "You must be a member of this group to view event responders", http.StatusForbidden)
			return
		}

		// Get responders
		responders, err := models.GetEventResponders(db, eventID)
		if err != nil {
			http.Error(w, "Failed to get responders: "+err.Error(), http.StatusInternalServerError)
			return
		}

		// Return responders
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success":    true,
			"responders": responders,
		})
	}
}
