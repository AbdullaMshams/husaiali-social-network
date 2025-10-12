package controllers

import (
	"encoding/json"
	"net/http"
	"social-network-backend/backend/pkg/models"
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
}

// HandleLogin handles user login
func HandleLogin(w http.ResponseWriter, r *http.Request) {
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
	user, err := models.GetUserByEmail(loginReq.Email)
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

// HandleGetUsers handles getting all users (for testing)
func HandleGetUsers(w http.ResponseWriter, r *http.Request) {
	// Set CORS headers
	w.Header().Set("Access-Control-Allow-Origin", "*")
	w.Header().Set("Content-Type", "application/json")

	if r.Method != "GET" {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	users, err := models.GetAllUsers()
	if err != nil {
		http.Error(w, "Failed to get users", http.StatusInternalServerError)
		return
	}

	json.NewEncoder(w).Encode(users)
}