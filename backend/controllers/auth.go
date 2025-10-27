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

type AuthHandler struct {
	DB *sql.DB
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

	if input.Email == "" || input.Password == "" || input.FirstName == "" || input.LastName == "" || input.DateOfBirth == "" {
		http.Error(w, "Missing required fields", http.StatusBadRequest)
		return
	}

	newUser := &models.User{
		Email:        input.Email,
		PasswordHash: input.Password,
		FirstName:    input.FirstName,
		LastName:     input.LastName,
		DateOfBirth:  input.DateOfBirth,
		Nickname:     sql.NullString{String: input.Nickname, Valid: input.Nickname != ""},
		AboutMe:      sql.NullString{String: input.AboutMe, Valid: input.AboutMe != ""},
		AvatarPath:   sql.NullString{String: input.AvatarPath, Valid: input.AvatarPath != ""},
		IsPublic:     1,
	}

	if err := models.CreateUser(h.DB, newUser); err != nil{
		if strings.Contains(err.Error(), "UNIQUE constraint failed!"){
			http.Error(w, "Email address is already in use", http.StatusConflict)
			return
		}
		log.Printf("Error creating user: %v", err)
        http.Error(w, "Registration failed", http.StatusInternalServerError)
        return
	}

	w.WriteHeader(http.StatusCreated)
    w.Header().Set("Content-Type", "application/json")
    json.NewEncoder(w).Encode(map[string]string{"message": "Registration successful."})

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

    // 2. Retrieve User from Model
    user, err := models.GetUserByEmail(h.DB, input.Email)
    if err == sql.ErrNoRows {
        http.Error(w, "Invalid credentials", http.StatusUnauthorized) 
        return
    } else if err != nil {
        log.Printf("DB error on user lookup: %v", err)
        http.Error(w, "Login failed", http.StatusInternalServerError)
        return
    }

    // 3. Verify Password
    if !user.CheckPassword(input.Password) {
        http.Error(w, "Invalid credentials", http.StatusUnauthorized)
        return
    }

    // 4. Create Session in Database
    userSession, err := models.CreateSession(h.DB, user.ID)
    if err != nil {
        log.Printf("Error creating session: %v", err)
        http.Error(w, "Failed to establish session", http.StatusInternalServerError)
        return
    }

    // 5. Set Session Cookie (using Phase 2 package)
    session.SetCookie(w, userSession.UUID, userSession.Expiry)

    // 6. Success Response
    w.Header().Set("Content-Type", "application/json")
    json.NewEncoder(w).Encode(map[string]string{"message": "Login successful"})
}

func (h *AuthHandler) GetSessionUser(w http.ResponseWriter, r *http.Request){
	if r.Method != http.MethodGet {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
        return
	}

	sessionId, err := session.GetSessionIDFromRequest(r)
	if err != nil {
		http.Error(w, "Not authenticated", http.StatusUnauthorized)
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

w.Header().Set("Content-Type", "application/json")
json.NewEncoder(w).Encode(map[string]interface{}{
	"id": user.ID,
	"email" : user.Email,
	"firstName" : user.FirstName,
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

// // LoginRequest represents login data from frontend
// type LoginRequest struct {
// 	Email    string `json:"email"`
// 	Password string `json:"password"`
// }

// // LoginResponse represents response to frontend
// type LoginResponse struct {
// 	Success bool         `json:"success"`
// 	Message string       `json:"message"`
// 	User    *models.User `json:"user,omitempty"`
// }

// // HandleLogin handles user login
// func HandleLogin(w http.ResponseWriter, r *http.Request) {
// 	// Set CORS headers
// 	w.Header().Set("Access-Control-Allow-Origin", "*")
// 	w.Header().Set("Access-Control-Allow-Methods", "POST, OPTIONS")
// 	w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
// 	w.Header().Set("Content-Type", "application/json")

// 	// Handle preflight request
// 	if r.Method == "OPTIONS" {
// 		return
// 	}

// 	if r.Method != "POST" {
// 		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
// 		return
// 	}

// 	// Parse request
// 	var loginReq LoginRequest
// 	if err := json.NewDecoder(r.Body).Decode(&loginReq); err != nil {
// 		response := LoginResponse{
// 			Success: false,
// 			Message: "Invalid request format",
// 		}
// 		json.NewEncoder(w).Encode(response)
// 		return
// 	}

// 	// Get user from database
// 	user, err := models.GetUserByEmail(loginReq.Email)
// 	if err != nil {
// 		response := LoginResponse{
// 			Success: false,
// 			Message: "User not found",
// 		}
// 		json.NewEncoder(w).Encode(response)
// 		return
// 	}

// 	// Simple password check (in real app, use bcrypt)
// 	if user.Password != loginReq.Password {
// 		response := LoginResponse{
// 			Success: false,
// 			Message: "Invalid password",
// 		}
// 		json.NewEncoder(w).Encode(response)
// 		return
// 	}

// 	// Success response
// 	response := LoginResponse{
// 		Success: true,
// 		Message: "Login successful",
// 		User:    user,
// 	}
// 	json.NewEncoder(w).Encode(response)
// }

// // HandleGetUsers handles getting all users (for testing)
// func HandleGetUsers(w http.ResponseWriter, r *http.Request) {
// 	// Set CORS headers
// 	w.Header().Set("Access-Control-Allow-Origin", "*")
// 	w.Header().Set("Content-Type", "application/json")

// 	if r.Method != "GET" {
// 		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
// 		return
// 	}

// 	users, err := models.GetAllUsers()
// 	if err != nil {
// 		http.Error(w, "Failed to get users", http.StatusInternalServerError)
// 		return
// 	}

// 	json.NewEncoder(w).Encode(users)
// }
