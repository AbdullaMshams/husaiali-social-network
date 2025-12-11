package controllers

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"social-network-backend/backend/models"
	"strconv"
	"strings"
	"time"
)

// HandleCreateGroup handles POST /api/groups/create
// Request body: { "title": "...", "description": "..." }
func HandleCreateGroup(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		// --- CORS + JSON header ---
		w.Header().Set("Content-Type", "application/json")
		// w.Header().Set("Access-Control-Allow-Origin", "*")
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

		// Get authenticated user ID from session
		userID, err := GetAuthenticatedUserID(db, r)
		if err != nil {
			log.Printf("CreateGroup: authentication required: %v", err)
			http.Error(w, `{"error":"authentication required"}`, http.StatusUnauthorized)
			return
		}

		// Parse multipart form data (max 10MB)
		err = r.ParseMultipartForm(10 << 20) // 10 MB
		if err != nil {
			log.Printf("CreateGroup: failed to parse form: %v", err)
			http.Error(w, `{"error":"invalid form data"}`, http.StatusBadRequest)
			return
		}

		// Get form fields
		title := r.FormValue("title")
		description := r.FormValue("description")

		// Basic validation
		if title == "" {
			http.Error(w, `{"error":"title is required"}`, http.StatusBadRequest)
			return
		}

		// Handle cover image upload (optional)
		var coverImagePath string
		file, header, err := r.FormFile("cover_image")
		if err == nil {
			// File was uploaded
			defer file.Close()

			if err := os.MkdirAll("uploads/groups", 0755); err != nil {
				log.Printf("CreateGroup: failed to create uploads directory: %v", err)
				http.Error(w, `{"error":"failed to save image"}`, http.StatusInternalServerError)
				return
			}

			// Generate unique filename
			timestamp := fmt.Sprintf("%d", time.Now().Unix())
			filename := fmt.Sprintf("%s_%s", timestamp, header.Filename)
			filepath := fmt.Sprintf("uploads/groups/%s", filename)

			// Create the file on disk
			dst, err := os.Create(filepath)
			if err != nil {
				log.Printf("CreateGroup: failed to create file: %v", err)
				http.Error(w, `{"error":"failed to save image"}`, http.StatusInternalServerError)
				return
			}
			defer dst.Close()

			// Copy uploaded file to destination
			_, err = io.Copy(dst, file)
			if err != nil {
				log.Printf("CreateGroup: failed to save file: %v", err)
				http.Error(w, `{"error":"failed to save image"}`, http.StatusInternalServerError)
				return
			}

			coverImagePath = "/" + filepath
			log.Printf("✅ Cover image saved: %s", coverImagePath)
		} else if err != http.ErrMissingFile {
			// Error other than missing file
			log.Printf("CreateGroup: error reading file: %v", err)
			http.Error(w, `{"error":"invalid file upload"}`, http.StatusBadRequest)
			return
		}
		// If err == http.ErrMissingFile, coverImagePath stays empty (optional field)

		// Handle logo image upload (optional)
		var logoImagePath string
		logoFile, logoHeader, err := r.FormFile("logo_image")
		if err == nil {
			// File was uploaded
			defer logoFile.Close()

			// Generate unique filename
			if err := os.MkdirAll("uploads/groups", 0755); err != nil {
				log.Printf("CreateGroup: failed to create uploads directory: %v", err)
				http.Error(w, `{"error":"failed to save logo image"}`, http.StatusInternalServerError)
				return
			}

			timestamp := fmt.Sprintf("%d", time.Now().Unix())
			filename := fmt.Sprintf("%s_%s", timestamp, logoHeader.Filename)
			filepath := fmt.Sprintf("uploads/groups/%s", filename)

			// Create the file on disk
			dst, err := os.Create(filepath)
			if err != nil {
				log.Printf("CreateGroup: failed to create logo file: %v", err)
				http.Error(w, `{"error":"failed to save logo image"}`, http.StatusInternalServerError)
				return
			}
			defer dst.Close()

			// Copy uploaded file to destination
			_, err = io.Copy(dst, logoFile)
			if err != nil {
				log.Printf("CreateGroup: failed to save logo file: %v", err)
				http.Error(w, `{"error":"failed to save logo image"}`, http.StatusInternalServerError)
				return
			}

			logoImagePath = "/" + filepath
			log.Printf("✅ Logo image saved: %s", logoImagePath)
		} else if err != http.ErrMissingFile {
			// Error other than missing file
			log.Printf("CreateGroup: error reading logo file: %v", err)
			http.Error(w, `{"error":"invalid logo file upload"}`, http.StatusBadRequest)
			return
		}
		// If err == http.ErrMissingFile, logoImagePath stays empty (optional field)

		// Call the model to create the group
		groupID, err := models.CreateGroup(db, userID, title, description, coverImagePath, logoImagePath)
		if err != nil {
			log.Printf("CreateGroup: failed to create group: %v", err)
			http.Error(w, fmt.Sprintf(`{"error":"failed to create group: %v"}`, err), http.StatusInternalServerError)
			return
		}

		// Success response
		resp := map[string]interface{}{
			"success":  true,
			"group_id": groupID,
		}
		if err := json.NewEncoder(w).Encode(resp); err != nil {
			log.Printf("CreateGroup: failed to write response: %v", err)
		}

	}
}

func HandleGetAllGroups(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		// w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")

		// Handle CORS preflight
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusOK)
			return
		}

		// Only allow GET
		if r.Method != http.MethodGet {
			http.Error(w, `{"error":"method not allowed"}`, http.StatusMethodNotAllowed)
			return
		}

		// Fetch all groups from DB
		groups, err := models.GetAllGroups(db)
		if err != nil {
			log.Printf("GetAllGroups: failed to fetch groups: %v", err)
			http.Error(w, `{"error":"failed to fetch groups"}`, http.StatusInternalServerError)
			return
		}

		//Send response
		resp := map[string]any{
			"success": true,
			"groups":  groups,
		}

		if err := json.NewEncoder(w).Encode(resp); err != nil {
			log.Printf("GetAllGroups: failed to write response: %v", err)
		}

	}
}

// HandleGetGroupDetails
func HandleGetGroupDetails(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {

		w.Header().Set("Content-Type", "application/json")
		// w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")

		// Handle CORS preflight
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusOK)

			return
		}

		// Only allow GET
		if r.Method != http.MethodGet {
			http.Error(w, `{"error":"method not allowed"}`, http.StatusMethodNotAllowed)
			return
		}

		// Get group ID from query parameter
		idStr := r.URL.Query().Get("id")
		if idStr == "" {
			http.Error(w, `{"error":"group id is required"}`, http.StatusBadRequest)
			return
		}

		groupID, err := strconv.Atoi(idStr)
		if err != nil {
			http.Error(w, `{"error":"invalid group id"}`, http.StatusBadRequest)
			return
		}

		// Fetch group details
		group, err := models.GetGroupByID(db, groupID)
		if err != nil {
			log.Printf("GetGroupDetails: database error: %v", err)
			http.Error(w, `{"error":"server error"}`, http.StatusInternalServerError)
			return
		}
		if group == nil {
			http.Error(w, `{"error":"group not found"}`, http.StatusNotFound)
			return
		}

		// Fetch group members
		members, err := models.GetGroupMembers(db, groupID)
		if err != nil {
			log.Printf("GetGroupDetails: failed to get members: %v", err)
			http.Error(w, `{"error":"failed to fetch members"}`, http.StatusInternalServerError)
			return
		}

		//Combine group + members
		resp := map[string]interface{}{
			"success": true,
			"group":   group,
			"members": members,
		}

		if err := json.NewEncoder(w).Encode(resp); err != nil {
			log.Printf("GetGroupDetails: failed to write response: %v", err)
		}

	}
}

// HandleJoinRequest

func HandleJoinRequest(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		// w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "POST, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")

		// Handle CORS preflight
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusOK)
			return
		}

		// Ensure it's a POST request
		if r.Method != http.MethodPost {
			http.Error(w, `{"error":"method not allowed"}`, http.StatusMethodNotAllowed)
			return
		}

		// Get authenticated user ID from session
		userID, err := GetAuthenticatedUserID(db, r)
		if err != nil {
			log.Printf("JoinRequest: authentication required: %v", err)
			http.Error(w, `{"error":"authentication required"}`, http.StatusUnauthorized)
			return
		}

		var req struct {
			GroupID int `json:"group_id"`
		}

		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			http.Error(w, `{"error":"invalid request body"}`, http.StatusBadRequest)
			return
		}

		// Validate group ID
		if req.GroupID <= 0 {
			http.Error(w, `{"error":"invalid group_id"}`, http.StatusBadRequest)
			return
		}

		// Check if user is already a member
		isMember, err := models.IsGroupMember(db, req.GroupID, userID)
		if err != nil {
			log.Printf("HandleJoinRequest: check membership error: %v", err)
			http.Error(w, `{"error":"server error"}`, http.StatusInternalServerError)
			return
		}

		if isMember {
			http.Error(w, `{"error":"already a member"}`, http.StatusBadRequest)
			return
		}

		//create join request
		err = models.CreateJoinRequest(db, req.GroupID, userID)
		if err != nil {
			log.Printf("HandleJoinRequest: create join request error: %v", err)
			// Check if it's a duplicate request error
			if strings.Contains(err.Error(), "already have a pending join request") {
				http.Error(w, `{"error":"you already have a pending join request for this group"}`, http.StatusBadRequest)
				return
			}
			http.Error(w, `{"error":"failed to create join request"}`, http.StatusInternalServerError)
			return
		}

		// Send real-time WebSocket notification to group owner
		group, gerr := models.GetGroupByID(db, req.GroupID)
		if gerr == nil && group != nil {
			requester, rerr := models.GetUserByID(db, userID)
			if rerr == nil && requester != nil {
				payload := map[string]interface{}{
					"type":           "join_request",
					"requester_id":   userID,
					"requester_name": requester.FirstName + " " + requester.LastName,
					"group_id":       req.GroupID,
					"group_name":     group.Title,
					"timestamp":      time.Now().Format("2006-01-02 15:04:05"),
				}
				if requester.AvatarPath != nil {
					payload["requester_avatar"] = *requester.AvatarPath
				}
				payloadBytes, _ := json.Marshal(payload)
				SendNotification(group.OwnerID, payloadBytes)
				log.Printf("📤 Real-time join request notification sent to owner %d", group.OwnerID)
			}
		}

		//Return success response
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": true,
			"message": "join request sent",
		})

	}
}

// HandleGetJoinRequests

func HandleGetGroupRequests(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		// w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")

		// Handle CORS preflight
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusOK)
			return
		}

		// Ensure method is GET
		if r.Method != http.MethodGet {
			http.Error(w, `{"error":"method not allowed"}`, http.StatusMethodNotAllowed)
			return
		}

		// Get authenticated user ID from session
		userID, err := GetAuthenticatedUserID(db, r)
		if err != nil {
			log.Printf("GetGroupRequests: authentication required: %v", err)
			http.Error(w, `{"error":"authentication required"}`, http.StatusUnauthorized)
			return
		}

		// Parse query param group_id
		groupIDStr := r.URL.Query().Get("group_id")
		if groupIDStr == "" {
			http.Error(w, `{"error":"missing group_id"}`, http.StatusBadRequest)
			return
		}

		groupID, err := strconv.Atoi(groupIDStr)
		if err != nil {
			http.Error(w, `{"error":"invalid group_id"}`, http.StatusBadRequest)
			return
		}

		// Verify that the user is the group owner
		group, err := models.GetGroupByID(db, groupID)
		if err != nil {
			log.Printf("HandleGetGroupRequests: group not found or db error: %v", err)
			http.Error(w, `{"error":"group not found"}`, http.StatusNotFound)
			return
		}

		if group.OwnerID != userID {
			http.Error(w, `{"error":"unauthorized"}`, http.StatusUnauthorized)
			return
		}

		// Fetch join requests for this group
		requests, err := models.GetGroupRequests(db, groupID)
		if err != nil {
			log.Printf("HandleGetGroupRequests: failed to fetch requests: %v", err)
			http.Error(w, `{"error":"server error"}`, http.StatusInternalServerError)
			return
		}

		// Send back JSON array of requests
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success":  true,
			"group_id": groupID,
			"requests": requests,
		})

	}
}

// HAndleAcceptJoinRequest

func HandleAcceptJoinRequest(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		// w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "POST, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")

		// Handle CORS preflight
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusOK)
			return
		}

		// Ensure it's a POST request
		if r.Method != http.MethodPost {
			http.Error(w, `{"error":"method not allowed"}`, http.StatusMethodNotAllowed)
			return
		}

		// Get authenticated user ID from session
		userID, err := GetAuthenticatedUserID(db, r)
		if err != nil {
			log.Printf("AcceptJoinRequest: authentication required: %v", err)
			http.Error(w, `{"error":"authentication required"}`, http.StatusUnauthorized)
			return
		}

		// Decode JSON body: {"request_id": 3}
		var reqBody struct {
			RequestID int `json:"request_id"`
		}

		err = json.NewDecoder(r.Body).Decode(&reqBody)
		if err != nil {
			http.Error(w, `{"error":"invalid JSON body"}`, http.StatusBadRequest)
			return
		}

		if reqBody.RequestID <= 0 {
			http.Error(w, `{"error":"missing request_id"}`, http.StatusBadRequest)
			return

		}

		// Accept the join request
		err = models.AcceptJoinRequest(db, reqBody.RequestID, userID)
		if err != nil {
			log.Printf("HandleAcceptJoinRequest: failed to accept join request: %v", err)
			http.Error(w, `{"error":"could not accept join request"}`, http.StatusInternalServerError)
			return
		}

		// Success response
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success":    true,
			"message":    "Join request accepted successfully",
			"request_id": reqBody.RequestID,
		})

	}
}

// HandleDeclineJoinRequest
func HandleDeclineJoinRequest(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		// w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "POST, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")

		// Handle CORS preflight
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusOK)
			return
		}

		// Ensure it's a POST request
		if r.Method != http.MethodPost {
			http.Error(w, `{"error":"method not allowed"}`, http.StatusMethodNotAllowed)
			return
		}

		// Get authenticated user ID from session
		userID, err := GetAuthenticatedUserID(db, r)
		if err != nil {
			log.Printf("DeclineJoinRequest: authentication required: %v", err)
			http.Error(w, `{"error":"authentication required"}`, http.StatusUnauthorized)
			return
		}

		// Decode JSON body: {"request_id": 3}
		var reqBody struct {
			RequestID int `json:"request_id"`
		}

		err = json.NewDecoder(r.Body).Decode(&reqBody)
		if err != nil {
			http.Error(w, `{"error":"invalid JSON body"}`, http.StatusBadRequest)
			return
		}

		if reqBody.RequestID <= 0 {
			http.Error(w, `{"error":"missing request_id"}`, http.StatusBadRequest)
			return
		}

		// Decline the join request
		err = models.DeclineJoinRequest(db, reqBody.RequestID, userID)
		if err != nil {
			log.Printf("HandleDeclineJoinRequest: failed: %v", err)
			http.Error(w, `{"error":"could not decline request"}`, http.StatusInternalServerError)
			return
		}

		// Success response
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": true,
			"message": "Join request declined successfully",
		})
	}
}

//HandleInviteToGroup
func HandleCreateInvitation(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		// w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "POST, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")

		// Handle CORS preflight
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusOK)
			return
		}

		// Only POST allowed
		if r.Method != http.MethodPost {
			http.Error(w, `{"error":"method not allowed"}`, http.StatusMethodNotAllowed)
			return
		}

		// Get authenticated user ID from session
		inviterID, err := GetAuthenticatedUserID(db, r)
		if err != nil {
			log.Printf("CreateInvitation: authentication required: %v", err)
			http.Error(w, `{"error":"authentication required"}`, http.StatusUnauthorized)
			return
		}

		// Parse JSON body
		var reqBody struct {
			GroupID int `json:"group_id"`
			UserID  int `json:"user_id"`
		}

		err = json.NewDecoder(r.Body).Decode(&reqBody)
		if err != nil {
			http.Error(w, `{"error":"invalid JSON body"}`, http.StatusBadRequest)
			return
		}

		if reqBody.GroupID == 0 || reqBody.UserID == 0 {
			http.Error(w, `{"error":"missing group_id or user_id"}`, http.StatusBadRequest)
			return
		}

		// Invite user to group
		err = models.CreateInvitation(db, reqBody.GroupID, inviterID, reqBody.UserID)
		if err != nil {
			log.Printf("HandleInviteToGroup: failed to invite user: %v", err)
			http.Error(w, `{"error":"could not send invitation"}`, http.StatusInternalServerError)
			return
		}

		// Send real-time WebSocket notification to invitee
		inviter, ierr := models.GetUserByID(db, inviterID)
		group, gerr := models.GetGroupByID(db, reqBody.GroupID)
		if ierr == nil && inviter != nil && gerr == nil && group != nil {
			payload := map[string]interface{}{
				"type":         "group_invitation",
				"inviter_id":   inviterID,
				"inviter_name": inviter.FirstName + " " + inviter.LastName,
				"group_id":     reqBody.GroupID,
				"group_name":   group.Title,
				"timestamp":    time.Now().Format("2006-01-02 15:04:05"),
			}
			if inviter.AvatarPath != nil {
				payload["inviter_avatar"] = *inviter.AvatarPath
			}
			payloadBytes, _ := json.Marshal(payload)
			SendNotification(reqBody.UserID, payloadBytes)
			log.Printf("📤 Real-time group invitation notification sent to user %d", reqBody.UserID)
		}

		// Success response
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success":  true,
			"message":  "Invitation sent successfully",
			"group_id": reqBody.GroupID,
			"user_id":  reqBody.UserID,
		})

	}
}

//HandleGetUserInvitations
func HandleGetUserInvitations(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		// w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")

		// Handle CORS preflight
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusOK)
			return
		}

		// Only GET allowed
		if r.Method != http.MethodGet {
			http.Error(w, `{"error":"method not allowed"}`, http.StatusMethodNotAllowed)
			return
		}

		// Get authenticated user ID from session
		userID, err := GetAuthenticatedUserID(db, r)
		if err != nil {
			log.Printf("GetUserInvitations: authentication required: %v", err)
			http.Error(w, `{"error":"authentication required"}`, http.StatusUnauthorized)
			return
		}

		// Fetch invitations for user
		invitations, err := models.GetUserInvitations(db, userID)
		if err != nil {
			log.Printf("HandleGetUserInvitations: failed to fetch invitations: %v", err)
			http.Error(w, `{"error":"could not fetch invitations"}`, http.StatusInternalServerError)
			return
		}

		// Success response
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success":     true,
			"invitations": invitations,
		})

	}
}

//HandleAcceptInvitation
func HandleAcceptInvitation(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		// w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "POST, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")

		// Handle CORS preflight
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusOK)
			return
		}

		// Only POST allowed
		if r.Method != http.MethodPost {
			http.Error(w, `{"error":"method not allowed"}`, http.StatusMethodNotAllowed)
			return
		}

		// Get authenticated user ID from session
		userID, err := GetAuthenticatedUserID(db, r)
		if err != nil {
			log.Printf("AcceptInvitation: authentication required: %v", err)
			http.Error(w, `{"error":"authentication required"}`, http.StatusUnauthorized)
			return
		}

		// Decode JSON body
		var data struct {
			InvitationID int `json:"invitation_id"`
		}

		if err = json.NewDecoder(r.Body).Decode(&data); err != nil {
			http.Error(w, `{"error":"invalid JSON"}`, http.StatusBadRequest)
			return
		}

		// Accept the invitation
		err = models.AcceptInvitation(db, data.InvitationID, userID)
		if err != nil {
			log.Printf("HandleAcceptInvitation: failed to accept invitation: %v", err)
			http.Error(w, `{"error":"failed to accept invitation"}`, http.StatusInternalServerError)
			return
		}

		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": true,
			"message": "Invitation accepted successfully",
		})
	}
}

//HandleDeclineInvitation

func HandleDeclineInvitation(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		// w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "POST, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")

		// Handle CORS preflight request
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusOK)
			return
		}

		// Only allow POST
		if r.Method != http.MethodPost {
			http.Error(w, `{"error":"method not allowed"}`, http.StatusMethodNotAllowed)
			return
		}

		// Get authenticated user ID from session
		userID, err := GetAuthenticatedUserID(db, r)
		if err != nil {
			log.Printf("DeclineInvitation: authentication required: %v", err)
			http.Error(w, `{"error":"authentication required"}`, http.StatusUnauthorized)
			return
		}

		// Decode JSON input
		var data struct {
			InvitationID int `json:"invitation_id"`
		}

		if err = json.NewDecoder(r.Body).Decode(&data); err != nil {
			http.Error(w, `{"error":"invalid JSON"}`, http.StatusBadRequest)
			return
		}

		// Decline the invitation
		err = models.DeclineInvitation(db, data.InvitationID, userID)
		if err != nil {
			log.Printf("HandleDeclineInvitation: failed to decline invitation: %v", err)
			http.Error(w, `{"error":"failed to decline invitation"}`, http.StatusInternalServerError)
			return
		}

		// Success response
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": true,
			"message": "Invitation declined successfully",
		})
	}
}

// HandleDeleteGroup allows the owner to delete a group
func HandleDeleteGroup(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Access-Control-Allow-Methods", "DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")

		// Handle CORS preflight
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusOK)
			return
		}

		// Only DELETE allowed
		if r.Method != http.MethodDelete {
			http.Error(w, `{"error":"method not allowed"}`, http.StatusMethodNotAllowed)
			return
		}

		// Get authenticated user ID from session
		userID, err := GetAuthenticatedUserID(db, r)
		if err != nil {
			log.Printf("DeleteGroup: authentication required: %v", err)
			http.Error(w, `{"error":"authentication required"}`, http.StatusUnauthorized)
			return
		}

		// Extract group ID from URL path
		// Expecting URL like: /api/groups/{id}
		path := strings.TrimPrefix(r.URL.Path, "/api/groups/")
		groupID, err := strconv.Atoi(path)
		if err != nil {
			http.Error(w, `{"error":"invalid group ID"}`, http.StatusBadRequest)
			return
		}

		// Delete the group
		err = models.DeleteGroup(db, groupID, userID)
		if err != nil {
			log.Printf("HandleDeleteGroup: failed to delete group: %v", err)
			http.Error(w, fmt.Sprintf(`{"error":"%s"}`, err.Error()), http.StatusForbidden)
			return
		}

		// Success response
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": true,
			"message": "Group deleted successfully",
		})
	}
}

// HandleLeaveGroup allows a member to leave a group
func HandleLeaveGroup(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Access-Control-Allow-Methods", "POST, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")

		// Handle CORS preflight
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusOK)
			return
		}

		// Only POST allowed
		if r.Method != http.MethodPost {
			http.Error(w, `{"error":"method not allowed"}`, http.StatusMethodNotAllowed)
			return
		}

		// Get authenticated user ID from session
		userID, err := GetAuthenticatedUserID(db, r)
		if err != nil {
			log.Printf("LeaveGroup: authentication required: %v", err)
			http.Error(w, `{"error":"authentication required"}`, http.StatusUnauthorized)
			return
		}

		// Extract group ID from URL path
		// Expecting URL like: /api/groups/{id}/leave
		path := strings.TrimPrefix(r.URL.Path, "/api/groups/")
		path = strings.TrimSuffix(path, "/leave")
		groupID, err := strconv.Atoi(path)
		if err != nil {
			http.Error(w, `{"error":"invalid group ID"}`, http.StatusBadRequest)
			return
		}

		// Check if user is the owner
		group, err := models.GetGroupByID(db, groupID)
		if err != nil || group == nil {
			http.Error(w, `{"error":"group not found"}`, http.StatusNotFound)
			return
		}

		if group.OwnerID == userID {
			http.Error(w, `{"error":"group owner cannot leave the group"}`, http.StatusForbidden)
			return
		}

		// Remove the user from the group
		err = models.RemoveGroupMember(db, groupID, userID)
		if err != nil {
			log.Printf("HandleLeaveGroup: failed to leave group: %v", err)
			http.Error(w, `{"error":"failed to leave group"}`, http.StatusInternalServerError)
			return
		}

		// Success response
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": true,
			"message": "Left group successfully",
		})
	}
}

// HandleKickMember allows the owner to kick a member from the group
func HandleKickMember(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Access-Control-Allow-Methods", "POST, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")

		// Handle CORS preflight
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusOK)
			return
		}

		// Only POST allowed
		if r.Method != http.MethodPost {
			http.Error(w, `{"error":"method not allowed"}`, http.StatusMethodNotAllowed)
			return
		}

		// Get authenticated user ID from session
		ownerID, err := GetAuthenticatedUserID(db, r)
		if err != nil {
			log.Printf("KickMember: authentication required: %v", err)
			http.Error(w, `{"error":"authentication required"}`, http.StatusUnauthorized)
			return
		}

		// Extract group ID from URL path
		// Expecting URL like: /api/groups/{id}/kick
		path := strings.TrimPrefix(r.URL.Path, "/api/groups/")
		path = strings.TrimSuffix(path, "/kick")
		groupID, err := strconv.Atoi(path)
		if err != nil {
			http.Error(w, `{"error":"invalid group ID"}`, http.StatusBadRequest)
			return
		}

		// Parse JSON body for user_id to kick
		var data struct {
			UserID int `json:"user_id"`
		}

		if err = json.NewDecoder(r.Body).Decode(&data); err != nil {
			http.Error(w, `{"error":"invalid JSON"}`, http.StatusBadRequest)
			return
		}

		if data.UserID == 0 {
			http.Error(w, `{"error":"user_id is required"}`, http.StatusBadRequest)
			return
		}

		// Verify that the authenticated user is the group owner
		group, err := models.GetGroupByID(db, groupID)
		if err != nil || group == nil {
			http.Error(w, `{"error":"group not found"}`, http.StatusNotFound)
			return
		}

		if group.OwnerID != ownerID {
			http.Error(w, `{"error":"only the group owner can kick members"}`, http.StatusForbidden)
			return
		}

		// Prevent owner from kicking themselves
		if data.UserID == ownerID {
			http.Error(w, `{"error":"cannot kick yourself"}`, http.StatusBadRequest)
			return
		}

		// Remove the member from the group
		err = models.RemoveGroupMember(db, groupID, data.UserID)
		if err != nil {
			log.Printf("HandleKickMember: failed to kick member: %v", err)
			http.Error(w, `{"error":"failed to kick member"}`, http.StatusInternalServerError)
			return
		}

		// Success response
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": true,
			"message": "Member kicked successfully",
		})
	}
}
