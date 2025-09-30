package controllers

import (
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"net/http"
	"social-network-backend/backend/models"
	"sync"
	// "time"
)

// LoginRequest represents login data from frontend
type LoginRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

// LoginResponse represents response to frontend
type LoginResponse struct {
	Success bool         `json:"success"`
	Message string       `json:"message"`
	User    *models.User `json:"user,omitempty"`
	Token   string       `json:"token,omitempty"`
}

// Simple token storage (in real app, use Redis or database)
var (
	UserTokens = make(map[string]int) // token -> userID
	TokenMutex = &sync.RWMutex{}
)

// generateToken creates a simple random token
func generateToken() string {
	bytes := make([]byte, 32)
	rand.Read(bytes)
	return hex.EncodeToString(bytes)
}

// storeToken saves token for a user
func storeToken(userID int) string {
	token := generateToken()
	TokenMutex.Lock()
	UserTokens[token] = userID
	TokenMutex.Unlock()
	return token
}

// GetUserIDFromToken validates token and returns user ID
func GetUserIDFromToken(token string) (int, bool) {
	TokenMutex.RLock()
	userID, exists := UserTokens[token]
	TokenMutex.RUnlock()
	return userID, exists
}

// HandleLogin handles user login
func HandleLogin(database *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		// Set CORS headers
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "POST, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
		w.Header().Set("Content-Type", "application/json")

		// Handle preflight request
		if r.Method == "OPTIONS" {
			return
		}

		if r.Method != "POST" {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}

		// Parse request
		var loginReq LoginRequest
		if err := json.NewDecoder(r.Body).Decode(&loginReq); err != nil {
			response := LoginResponse{
				Success: false,
				Message: "Invalid request format",
			}
			json.NewEncoder(w).Encode(response)
			return
		}

		// Get user from database
		user, err := models.GetUserByEmail(database, loginReq.Email)
		if err != nil {
			response := LoginResponse{
				Success: false,
				Message: "User not found",
			}
			json.NewEncoder(w).Encode(response)
			return
		}

		// Simple password check (in real app, use bcrypt)
		if user.Password != loginReq.Password {
			response := LoginResponse{
				Success: false,
				Message: "Invalid password",
			}
			json.NewEncoder(w).Encode(response)
			return
		}

		// Success response
		response := LoginResponse{
			Success: true,
			Message: "Login successful",
			User:    user,
		}
		json.NewEncoder(w).Encode(response)
	}
}

// HandleGetUsers handles getting all users (for testing)
func HandleGetUsers(database *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		// Set CORS headers
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Content-Type", "application/json")

		if r.Method != "GET" {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}

		users, err := models.GetAllUsers(database)
		if err != nil {
			http.Error(w, "Failed to get users", http.StatusInternalServerError)
			return
		}

		json.NewEncoder(w).Encode(users)
	}
}