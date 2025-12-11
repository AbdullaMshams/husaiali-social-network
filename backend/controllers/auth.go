package controllers

import (
	"database/sql"
	"encoding/json"
	"log"
	"net/http"
	"regexp"
	"social-network-backend/backend/models"
	"social-network-backend/backend/pkg/db/session"
	"strings"
	"time"
)

type AuthHandler struct {
	DB *sql.DB
}

// ValidationError represents a field validation error
type ValidationError struct {
	Field   string `json:"field"`
	Message string `json:"message"`
}

// jsonValidationError sends a JSON response with validation errors
func jsonValidationError(w http.ResponseWriter, errors []ValidationError) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusBadRequest)
	json.NewEncoder(w).Encode(map[string]interface{}{
		"errors": errors,
	})
}

func (h *AuthHandler) RegisterHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var input struct {
		Email       string `json:"email"`
		Password    string `json:"password"`
		FirstName   string `json:"firstName"`
		LastName    string `json:"lastName"`
		DateOfBirth string `json:"dateOfBirth"`
		Nickname    string `json:"nickname"`
		AboutMe     string `json:"aboutMe"`
		AvatarPath  string `json:"avatar"`
	}

	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		http.Error(w, "Invalid request body", http.StatusBadRequest)
		return
	}

	// Trim whitespace from text fields
	firstName := strings.TrimSpace(input.FirstName)
	lastName := strings.TrimSpace(input.LastName)
	nickname := strings.TrimSpace(input.Nickname)
	email := strings.TrimSpace(input.Email)
	password := input.Password // Do not trim password
	dateOfBirth := strings.TrimSpace(input.DateOfBirth)

	var validationErrors []ValidationError

	// Compile regex patterns
	validNick := regexp.MustCompile(`^[A-Za-z0-9._-]{2,24}$`)
	validEmail := regexp.MustCompile(`^[\w@]+@[A-Za-z]+(?:\.[A-Za-z]+)+$`)

	// First name validation
	if firstName == "" {
		validationErrors = append(validationErrors, ValidationError{"firstName", "First name is required"})
	} else if len(firstName) > 50 {
		validationErrors = append(validationErrors, ValidationError{"firstName", "First name cannot exceed 50 characters"})
	}

	// Last name validation
	if lastName == "" {
		validationErrors = append(validationErrors, ValidationError{"lastName", "Last name is required"})
	} else if len(lastName) > 50 {
		validationErrors = append(validationErrors, ValidationError{"lastName", "Last name cannot exceed 50 characters"})
	}

	// Nickname validation (optional but if provided, must be valid)
	if nickname != "" {
		if len(nickname) > 24 {
			validationErrors = append(validationErrors, ValidationError{"nickname", "Nickname cannot exceed 24 characters"})
		} else if !validNick.MatchString(nickname) {
			validationErrors = append(validationErrors, ValidationError{"nickname", "Nickname must be 2–24 characters (letters, numbers, ., _, -)"})
		}
	}

	// Email validation
	if email == "" {
		validationErrors = append(validationErrors, ValidationError{"email", "Email is required"})
	} else if !validEmail.MatchString(email) {
		validationErrors = append(validationErrors, ValidationError{"email", "Please enter a valid email address"})
	}

	// Date of birth and age validation
	if dateOfBirth == "" {
		validationErrors = append(validationErrors, ValidationError{"dateOfBirth", "Date of birth is required"})
	} else {
		// Parse date of birth and calculate age
		dob, err := time.Parse("2006-01-02", dateOfBirth)
		if err != nil {
			validationErrors = append(validationErrors, ValidationError{"dateOfBirth", "Please enter a valid date (YYYY-MM-DD)"})
		} else {
			now := time.Now()
			age := now.Year() - dob.Year()
			// Adjust age if birthday hasn't occurred this year
			if now.YearDay() < dob.YearDay() {
				age--
			}
			if age < 13 || age > 120 {
				validationErrors = append(validationErrors, ValidationError{"dateOfBirth", "You must be between 13 and 120 years old"})
			}
		}
	}

	// Password validation
	if password == "" {
		validationErrors = append(validationErrors, ValidationError{"password", "Password is required"})
	} else {
		if len(password) < 8 {
			validationErrors = append(validationErrors, ValidationError{"password", "Password must be at least 8 characters long"})
		}
		if regexp.MustCompile(`\s`).MatchString(password) {
			validationErrors = append(validationErrors, ValidationError{"password", "Password must not contain spaces"})
		}
		if !regexp.MustCompile(`[A-Z]`).MatchString(password) {
			validationErrors = append(validationErrors, ValidationError{"password", "Password must contain at least one uppercase letter"})
		}
		if !regexp.MustCompile(`[a-z]`).MatchString(password) {
			validationErrors = append(validationErrors, ValidationError{"password", "Password must contain at least one lowercase letter"})
		}
		if !regexp.MustCompile(`[0-9]`).MatchString(password) {
			validationErrors = append(validationErrors, ValidationError{"password", "Password must contain at least one number"})
		}
	}

	// Return validation errors if any
	if len(validationErrors) > 0 {
		jsonValidationError(w, validationErrors)
		return
	}

	// Prepare nullable fields
	var nicknamePtr *string
	var aboutMePtr *string
	var avatarPathPtr *string

	if nickname != "" {
		nicknamePtr = &nickname
	}
	if strings.TrimSpace(input.AboutMe) != "" {
		aboutMe := strings.TrimSpace(input.AboutMe)
		aboutMePtr = &aboutMe
	}
	if strings.TrimSpace(input.AvatarPath) != "" {
		avatarPath := strings.TrimSpace(input.AvatarPath)
		avatarPathPtr = &avatarPath
	}

	newUser := &models.User{
		Email:        email,
		PasswordHash: password,
		FirstName:    firstName,
		LastName:     lastName,
		DateOfBirth:  dateOfBirth,
		Nickname:     nicknamePtr,
		AboutMe:      aboutMePtr,
		AvatarPath:   avatarPathPtr,
		IsPublic:     true,
	}

	if err := models.CreateUser(h.DB, newUser); err != nil {
		if strings.Contains(err.Error(), "UNIQUE constraint failed!") {
			http.Error(w, "Email address is already in use", http.StatusConflict)
			return
		}
		log.Printf("Error creating user: %v", err)
		http.Error(w, "Registration failed", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(map[string]string{"message": "Registration successful."})

}

func CheckEmailHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		// 1. Only allow GET or POST
		if r.Method != http.MethodGet && r.Method != http.MethodPost {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}

		var email string
		if r.Method == http.MethodGet {
			// GET /api/users/check-email?email=user@example.com
			email = strings.TrimSpace(r.URL.Query().Get("email"))
		} else {
			// POST body: { "email": "user@example.com" }
			var body struct {
				Email string `json:"email"`
			}
			if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
				http.Error(w, "Invalid request body", http.StatusBadRequest)
				return
			}
			email = strings.TrimSpace(body.Email)
		}

		if email == "" {
			http.Error(w, "Email required", http.StatusBadRequest)
			return
		}

		available, err := models.IsEmailAvailable(db, email)
		if err != nil {
			log.Printf("Error checking email availability: %v", err)
			http.Error(w, "Failed to check email availability", http.StatusInternalServerError)
			return
		}

		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]bool{"available": available})
	}
}

func CheckNicknameHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		// 1. Only allow GET or POST
		if r.Method != http.MethodGet && r.Method != http.MethodPost {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}

		var nickname string
		if r.Method == http.MethodGet {
			// GET /api/users/check-nickname?nickname=Abdulla
			nickname = strings.TrimSpace(r.URL.Query().Get("nickname"))
		} else {
			// POST body: { "nickname": "Abdulla" }
			var body struct {
				Nickname string `json:"nickname"`
			}
			if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
				http.Error(w, "Invalid request body", http.StatusBadRequest)
				return
			}
			nickname = strings.TrimSpace(body.Nickname)
		}

		if nickname == "" {
			http.Error(w, "Nickname required", http.StatusBadRequest)
			return
		}

		available, err := models.IsNicknameAvailable(db, nickname)
		if err != nil {
			http.Error(w, "Server error", http.StatusInternalServerError)
			return
		}

		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]any{
			"available": available,
		})
	}
}

func (h *AuthHandler) LoginHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	// 1. Define Input and Decode Request
	var input struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		http.Error(w, "Invalid request body", http.StatusBadRequest)
		return
	}


	user, err := models.GetUserByEmail(h.DB, input.Email)
	if err == sql.ErrNoRows {
		http.Error(w, "Invalid credentials", http.StatusUnauthorized)
		return
	} else if err != nil {
		log.Printf("DB error on user lookup: %v", err)
		http.Error(w, "Login failed", http.StatusInternalServerError)
		return
	}


	if !user.CheckPassword(input.Password) {
		http.Error(w, "Invalid credentials", http.StatusUnauthorized)
		return
	}


	userSession, err := models.CreateSession(h.DB, user.ID)
	if err != nil {
		log.Printf("Error creating session: %v", err)
		http.Error(w, "Failed to establish session", http.StatusInternalServerError)
		return
	}


	session.SetCookie(w, userSession.UUID, userSession.Expiry)


	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]string{"message": "Login successful"})
}

func (h *AuthHandler) GetSessionUser(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	sessionId, err := session.GetSessionIDFromRequest(r)
	if err != nil {
		http.Error(w, "Not authenticated", http.StatusUnauthorized)
		return
	}

	sess, err := models.GetSessionByUUID(h.DB, sessionId)
	if err == sql.ErrNoRows {
		session.ClearCookie(w)
		http.Error(w, "Session expired or invalid", http.StatusUnauthorized)
		return
	} else if err != nil {
		log.Printf("DB error on session lookup: %v", err)
		http.Error(w, "Server error during validation", http.StatusInternalServerError)
		return
	}

	user, err := models.GetUserByID(h.DB, sess.UserID)
	if err != nil {
		log.Printf("DB error on user lookup for session: %v", err)
		http.Error(w, "User not found", http.StatusNotFound)
		return
	}

	// Helper function to safely dereference string pointers
	getStringValue := func(s *string) string {
		if s != nil {
			return *s
		}
		return ""
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]any{
		"user": map[string]any{
			"id":            user.ID,
			"email":         user.Email,
			"first_name":    user.FirstName,
			"last_name":     user.LastName,
			"nickname":      getStringValue(user.Nickname),
			"avatar":        getStringValue(user.AvatarPath),
			"about_me":      getStringValue(user.AboutMe),
			"date_of_birth": user.DateOfBirth,
		},
	})

}

// func (h *AuthHandler) SessionGetHandler(w http.ResponseWriter, r *http.Request) {
// 	userID, ok := r.Context().Value("userID").(int64)
// 	if !ok || userID == 0 {
// 		http.Error(w, "unauthorized", http.StatusUnauthorized)
// 		return
// 	}

// 	user, err := models.GetUserByID(userID)
// 	if err != nil {
// 		http.Error(w, "User not found", http.StatusInternalServerError)
// 		return
// 	}

// 	w.Header().Set("Content-Type", "application/json")
// 	json.NewEncoder(w).Encode(user)
// }

func (h *AuthHandler) HandleGetUsers(w http.ResponseWriter, r *http.Request) {
	// Set CORS headers
	w.Header().Set("Access-Control-Allow-Origin", "*")
	w.Header().Set("Content-Type", "application/json")

	if r.Method != "GET" {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	users, err := models.GetAllUsers(h.DB)
	if err != nil {
		http.Error(w, "Failed to get users", http.StatusInternalServerError)
		return
	}

	json.NewEncoder(w).Encode(users)
}

func (h *AuthHandler) LogoutHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	// 1 & 2. Get Session ID from Cookie
	sessionID, err := session.GetSessionIDFromRequest(r)

	// 3. Handle No Session (already logged out)
	if err != nil {
		session.ClearCookie(w) // Ensure the client cookie is cleared regardless
		w.WriteHeader(http.StatusOK)
		json.NewEncoder(w).Encode(map[string]string{"message": "Logged out successfully (session not found)."})
		return
	}

	// 4. Delete Session from Database (Model Call)
	if err := models.DeleteSession(h.DB, sessionID); err != nil {
		log.Printf("Error deleting session from DB: %v", err)
		// We log the server error but proceed to clear the client cookie anyway.
	}

	// 5. Clear Session Cookie (using Phase 2 package)
	session.ClearCookie(w)

	// 6. Success Response
	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(map[string]string{"message": "Logged out successfully."})
}

func GetAuthenticatedUserID(db *sql.DB, r *http.Request) (int, error) {
	sessionID, err := session.GetSessionIDFromRequest(r)
	if err != nil {
		return 0, err
	}

	sess, err := models.GetSessionByUUID(db, sessionID)
	if err != nil {
		return 0, err
	}

	return sess.UserID, nil
}
