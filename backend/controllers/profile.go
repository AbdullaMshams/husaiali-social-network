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

// ProfileResponse structures the profile API response
type ProfileResponse struct {
	Profile models.User `json:"profile"`
	Context struct {
		IsOwner      bool   `json:"isOwner"`
		FollowStatus string `json:"followStatus"` // "none", "pending", "accepted", "declined"
		CanView      bool   `json:"canView"`      // Can visitor see full profile?
	} `json:"context"`
}

// GetUserProfileHandler returns full profile data with privacy controls
func GetUserProfileHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")

		// Only allow GET requests
		if r.Method != http.MethodGet {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}

		// ====================================================================
		// STEP 1: Extract and validate profile user ID from URL path
		// ====================================================================
		pathID := strings.TrimPrefix(r.URL.Path, "/api/users/profile/")
		profileID, err := strconv.Atoi(pathID)
		if err != nil || profileID <= 0 {
			http.Error(w, "Invalid profile ID", http.StatusBadRequest)
			return
		}

		// ====================================================================
		// STEP 2: Authenticate current visitor (optional - guest allowed)
		// ====================================================================
		currentUserID, authErr := GetAuthenticatedUserID(db, r)
		isAuthenticated := authErr == nil

		// ====================================================================
		// STEP 3: Fetch complete profile data (heavy query with counts)
		// ====================================================================
		profileUser, err := models.GetUserProfileByID(db, profileID)
		if err == sql.ErrNoRows {
			http.Error(w, "User not found", http.StatusNotFound)
			return
		} else if err != nil {
			log.Printf("Error fetching profile for user %d: %v", profileID, err)
			http.Error(w, "Server error", http.StatusInternalServerError)
			return
		}

		// ====================================================================
		// STEP 4: Build response with context metadata
		// ====================================================================
		resp := ProfileResponse{
			Profile: *profileUser,
		}

		// Check if visitor is the profile owner
		resp.Context.IsOwner = isAuthenticated && currentUserID == profileID

		// Default follow status
		resp.Context.FollowStatus = "none"

		// Check follow relationship (only if authenticated and not owner)
		if isAuthenticated && !resp.Context.IsOwner {
			status, err := models.CheckFollowStatus(db, currentUserID, profileID)
			if err == nil {
				resp.Context.FollowStatus = status
			} else {
				log.Printf("Error checking follow status: %v", err)
			}
		}

		// ====================================================================
		// STEP 5: Apply privacy rules
		// ====================================================================
		// User can view full profile if:
		// - Profile is public, OR
		// - Visitor is the owner, OR
		// - Visitor has accepted follow relationship
		resp.Context.CanView = profileUser.IsPublic ||
			resp.Context.IsOwner ||
			resp.Context.FollowStatus == "accepted"

		// ====================================================================
		// STEP 6: Restrict sensitive data for private profiles
		// ====================================================================
		if !resp.Context.CanView {
			// Hide personal information
			resp.Profile.AboutMe = nil
			resp.Profile.Email = "" // Never expose email to non-owners anyway

			// Hide social stats for private accounts
			resp.Profile.FollowersCount = 0
			resp.Profile.FollowingCount = 0
			resp.Profile.PostsCount = 0
			resp.Profile.PendingCount = 0
		}

		// SECURITY: Never expose email to non-owners (even for public profiles)
		if !resp.Context.IsOwner {
			resp.Profile.Email = ""
		}

		// ====================================================================
		// STEP 7: Send response
		// ====================================================================
		if err := json.NewEncoder(w).Encode(resp); err != nil {
			log.Printf("Error encoding profile response: %v", err)
			http.Error(w, "Internal server error", http.StatusInternalServerError)
		}
	}
}

// UpdateProfileHandler updates user profile information
func UpdateProfileHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")

		if r.Method != http.MethodPatch {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}

		// Get current user from session
		currentUserID, err := GetAuthenticatedUserID(db, r)
		if err != nil {
			http.Error(w, "Unauthorized", http.StatusUnauthorized)
			return
		}

		var input struct {
			FirstName       *string `json:"firstName"`
			LastName        *string `json:"lastName"`
			Nickname        *string `json:"nickname"`
			AboutMe         *string `json:"aboutMe"`
			CurrentPassword *string `json:"currentPassword"`
			NewPassword     *string `json:"newPassword"`
		}

		if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
			http.Error(w, "Invalid request body", http.StatusBadRequest)
			return
		}

		// Get current user to verify password if changing password
		currentUser, err := models.GetUserByID(db, currentUserID)
		if err != nil {
			http.Error(w, "User not found", http.StatusNotFound)
			return
		}

		// If changing password, verify current password
		if input.NewPassword != nil && *input.NewPassword != "" {
			if input.CurrentPassword == nil || *input.CurrentPassword == "" {
				http.Error(w, "Current password is required", http.StatusBadRequest)
				return
			}
			if !currentUser.CheckPassword(*input.CurrentPassword) {
				http.Error(w, "Invalid current password", http.StatusUnauthorized)
				return
			}
			// Hash new password
			hashedPassword, err := models.HashPassword(*input.NewPassword)
			if err != nil {
				http.Error(w, "Failed to hash password", http.StatusInternalServerError)
				return
			}
			// Update password
			_, err = db.Exec(`UPDATE users SET password_hash = ? WHERE id = ?`, hashedPassword, currentUserID)
			if err != nil {
				log.Printf("Error updating password: %v", err)
				http.Error(w, "Failed to update password", http.StatusInternalServerError)
				return
			}
		}

		// Build update query dynamically
		var updates []string
		var args []interface{}

		if input.FirstName != nil {
			updates = append(updates, "first_name = ?")
			args = append(args, strings.TrimSpace(*input.FirstName))
		}
		if input.LastName != nil {
			updates = append(updates, "last_name = ?")
			args = append(args, strings.TrimSpace(*input.LastName))
		}
		if input.Nickname != nil {
			nickname := strings.TrimSpace(*input.Nickname)
			if nickname == "" {
				// Set to NULL if empty
				updates = append(updates, "nickname = NULL")
			} else {
				// Check if nickname is available (if different from current)
				currentNickname := ""
				if currentUser.Nickname != nil {
					currentNickname = *currentUser.Nickname
				}
				if nickname != currentNickname {
					available, err := models.IsNicknameAvailable(db, nickname)
					if err != nil {
						http.Error(w, "Failed to check nickname availability", http.StatusInternalServerError)
						return
					}
					if !available {
						http.Error(w, "Nickname is already taken", http.StatusConflict)
						return
					}
				}
				updates = append(updates, "nickname = ?")
				args = append(args, nickname)
			}
		}
		if input.AboutMe != nil {
			aboutMe := strings.TrimSpace(*input.AboutMe)
			if aboutMe == "" {
				updates = append(updates, "about_me = NULL")
			} else {
				updates = append(updates, "about_me = ?")
				args = append(args, aboutMe)
			}
		}

		// Execute update if there are fields to update
		if len(updates) > 0 {
			args = append(args, currentUserID)
			query := "UPDATE users SET " + strings.Join(updates, ", ") + " WHERE id = ?"
			_, err = db.Exec(query, args...)
			if err != nil {
				log.Printf("Error updating profile: %v", err)
				http.Error(w, "Failed to update profile", http.StatusInternalServerError)
				return
			}
		}

		// Return updated profile
		updatedUser, err := models.GetUserProfileByID(db, currentUserID)
		if err != nil {
			http.Error(w, "Failed to fetch updated profile", http.StatusInternalServerError)
			return
		}

		json.NewEncoder(w).Encode(map[string]interface{}{
			"message": "Profile updated successfully",
			"profile": updatedUser,
		})
	}
}
