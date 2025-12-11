package controllers

import (
	"encoding/json"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"social-network-backend/backend/models"
	"social-network-backend/backend/pkg/db"
)

// HandleCreateGroupPost handles POST /api/groups/:groupId/posts
func HandleCreateGroupPost(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Access-Control-Allow-Methods", "POST, OPTIONS")
	w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
	if r.Method == http.MethodOptions {
		return
	}
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	userID, err := GetAuthenticatedUserID(db.DB, r)
	if err != nil {
		http.Error(w, err.Error(), http.StatusUnauthorized)
		return
	}

	// Extract groupId from path: /api/groups/{groupId}/posts
	parts := strings.Split(strings.Trim(r.URL.Path, "/"), "/")
	if len(parts) < 3 {
		http.Error(w, "bad path", http.StatusBadRequest)
		return
	}
	groupID, err := strconv.Atoi(parts[2])
	if err != nil {
		http.Error(w, "invalid group id", http.StatusBadRequest)
		return
	}

	contentType := r.Header.Get("Content-Type")
	var content string
	var imagePath string

	if strings.HasPrefix(contentType, "multipart/form-data") {
		if err := r.ParseMultipartForm(10 << 20); err != nil { // 10MB
			http.Error(w, "failed to parse form", http.StatusBadRequest)
			return
		}
		content = r.FormValue("content")
		file, header, err := r.FormFile("image")
		if err == nil {
			defer file.Close()
			imagePath, err = saveGroupPostImage(file, header)
			if err != nil {
				http.Error(w, err.Error(), http.StatusBadRequest)
				return
			}
		}
	} else {
		var body struct {
			Content   string `json:"content"`
			ImagePath string `json:"image_path"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			http.Error(w, "invalid json", http.StatusBadRequest)
			return
		}
		content = body.Content
		imagePath = body.ImagePath
	}

	post, err := models.CreateGroupPost(groupID, userID, content, imagePath)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}

	// Broadcast new post to all members in the group room
	roomName := fmt.Sprintf("group_%d", groupID)
	postPayload := map[string]interface{}{
		"type":     "new_group_post",
		"group_id": groupID,
		"post":     post,
	}
	payloadBytes, _ := json.Marshal(postPayload)
	BroadcastToRoom(roomName, payloadBytes, userID)

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(post)
}

// HandleListGroupPosts handles GET /api/groups/:groupId/posts
func HandleListGroupPosts(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	if r.Method != http.MethodGet {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	userID, err := GetAuthenticatedUserID(db.DB, r)
	if err != nil {
		http.Error(w, err.Error(), http.StatusUnauthorized)
		return
	}

	parts := strings.Split(strings.Trim(r.URL.Path, "/"), "/")
	if len(parts) < 3 {
		http.Error(w, "bad path", http.StatusBadRequest)
		return
	}
	groupID, err := strconv.Atoi(parts[2])
	if err != nil {
		http.Error(w, "invalid group id", http.StatusBadRequest)
		return
	}

	limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
	offset, _ := strconv.Atoi(r.URL.Query().Get("offset"))

	posts, err := models.ListGroupPosts(groupID, userID, limit, offset)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	json.NewEncoder(w).Encode(posts)
}

// HandleReactToGroupPost handles POST /api/groups/:groupId/posts/:postId/reactions
func HandleReactToGroupPost(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Access-Control-Allow-Methods", "POST, OPTIONS")
	w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
	if r.Method == http.MethodOptions {
		return
	}
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	userID, err := GetAuthenticatedUserID(db.DB, r)
	if err != nil {
		http.Error(w, err.Error(), http.StatusUnauthorized)
		return
	}

	parts := strings.Split(strings.Trim(r.URL.Path, "/"), "/")
	// /api/groups/{groupId}/posts/{postId}/reactions
	if len(parts) < 6 {
		http.Error(w, "bad path", http.StatusBadRequest)
		return
	}
	postID, err := strconv.Atoi(parts[4])
	if err != nil {
		http.Error(w, "invalid post id", http.StatusBadRequest)
		return
	}

	var body struct {
		Reaction string `json:"reaction"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		http.Error(w, "invalid json", http.StatusBadRequest)
		return
	}

	if err := models.SetGroupPostReaction(postID, userID, body.Reaction); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}

	// Return updated post
	post, err := models.GetGroupPostByID(postID, userID)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(post)
}

// HandleAddGroupPostComment handles POST /api/groups/:groupId/posts/:postId/comments
func HandleAddGroupPostComment(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Access-Control-Allow-Methods", "POST, OPTIONS")
	w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
	if r.Method == http.MethodOptions {
		return
	}
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	userID, err := GetAuthenticatedUserID(db.DB, r)
	if err != nil {
		http.Error(w, err.Error(), http.StatusUnauthorized)
		return
	}

	parts := strings.Split(strings.Trim(r.URL.Path, "/"), "/")
	// /api/groups/{groupId}/posts/{postId}/comments
	if len(parts) < 6 {
		http.Error(w, "bad path", http.StatusBadRequest)
		return
	}
	postID, err := strconv.Atoi(parts[4])
	if err != nil {
		http.Error(w, "invalid post id", http.StatusBadRequest)
		return
	}

	var body struct {
		Content string `json:"content"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || strings.TrimSpace(body.Content) == "" {
		http.Error(w, "invalid content", http.StatusBadRequest)
		return
	}

	c, err := models.AddGroupPostComment(postID, userID, body.Content)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(c)
}

// HandleListGroupPostComments handles GET /api/groups/:groupId/posts/:postId/comments
func HandleListGroupPostComments(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	if r.Method != http.MethodGet {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	// We rely on membership enforcement inside models (via post->group lookup)
	parts := strings.Split(strings.Trim(r.URL.Path, "/"), "/")
	if len(parts) < 6 {
		http.Error(w, "bad path", http.StatusBadRequest)
		return
	}
	postID, err := strconv.Atoi(parts[4])
	if err != nil {
		http.Error(w, "invalid post id", http.StatusBadRequest)
		return
	}

	limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
	offset, _ := strconv.Atoi(r.URL.Query().Get("offset"))

	comments, err := models.ListGroupPostComments(postID, limit, offset)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	json.NewEncoder(w).Encode(comments)
}

// saveGroupPostImage saves an uploaded image for a group post under uploads/groups/posts/
func saveGroupPostImage(file multipart.File, header *multipart.FileHeader) (string, error) {
	// Basic content-type / extension check (reuse logic from posts.go)
	ext := strings.ToLower(filepath.Ext(header.Filename))
	if ext != ".jpg" && ext != ".jpeg" && ext != ".png" && ext != ".gif" {
		return "", fmt.Errorf("unsupported image type")
	}

	// Construct path: uploads/images/YYYY/MM/ts_filename
	now := time.Now()
	dir := filepath.Join("uploads", "images", fmt.Sprintf("%04d", now.Year()), fmt.Sprintf("%02d", now.Month()))
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return "", fmt.Errorf("failed to create upload dir: %v", err)
	}
	filename := fmt.Sprintf("%d_%s", now.UnixNano(), sanitizeFilename(header.Filename))
	dstPath := filepath.Join(dir, filename)

	dst, err := os.Create(dstPath)
	if err != nil {
		return "", fmt.Errorf("failed to create file: %v", err)
	}
	defer dst.Close()
	if _, err := io.Copy(dst, file); err != nil {
		return "", fmt.Errorf("failed to save file: %v", err)
	}

	return "/" + filepath.ToSlash(dstPath), nil
}
