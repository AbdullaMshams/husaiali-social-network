package controllers

import (
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"time"
)

// HandleUploadAvatar saves an uploaded avatar file and returns the path
func HandleUploadAvatar(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	w.Header().Set("Content-Type", "application/json")

	// Parse multipart form (max 10MB)
	if err := r.ParseMultipartForm(10 * 1024 * 1024); err != nil {
		http.Error(w, fmt.Sprintf("Failed to parse form: %v", err), http.StatusBadRequest)
		return
	}

	// Get file from form
	file, handler, err := r.FormFile("avatar")
	if err != nil {
		http.Error(w, "No avatar file provided", http.StatusBadRequest)
		return
	}
	defer file.Close()

	// Create uploads directory structure: uploads/avatars/YYYY/MM/
	now := time.Now()
	uploadDir := filepath.Join("uploads", "avatars", fmt.Sprintf("%04d", now.Year()), fmt.Sprintf("%02d", now.Month()))
	if err := os.MkdirAll(uploadDir, 0o755); err != nil {
		log.Printf("Failed to create upload directory: %v", err)
		http.Error(w, "Failed to create upload directory", http.StatusInternalServerError)
		return
	}

	// Generate unique filename
	timestamp := time.Now().UnixNano()
	filename := fmt.Sprintf("%d_%s", timestamp, handler.Filename)
	filepath := filepath.Join(uploadDir, filename)

	// Save file
	dst, err := os.Create(filepath)
	if err != nil {
		log.Printf("Failed to create file: %v", err)
		http.Error(w, "Failed to save file", http.StatusInternalServerError)
		return
	}
	defer dst.Close()

	if _, err := io.Copy(dst, file); err != nil {
		log.Printf("Failed to copy file: %v", err)
		http.Error(w, "Failed to copy file", http.StatusInternalServerError)
		return
	}

	// Return the relative path that can be served from /uploads/
	relativePath := "/" + filepath
	log.Printf("Avatar uploaded successfully: %s", relativePath)

	w.WriteHeader(http.StatusOK)
	// Return JSON with the path
	if err := encodeJSON(w, map[string]string{"url": relativePath}); err != nil {
		log.Printf("Failed to encode response: %v", err)
	}
}

// Helper to encode JSON
func encodeJSON(w http.ResponseWriter, data interface{}) error {
	w.Header().Set("Content-Type", "application/json")
	encoder := json.NewEncoder(w)
	return encoder.Encode(data)
}
