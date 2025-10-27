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
)

// devAuthUserID returns user id from X-User-ID header (temporary for development)
func devAuthUserID(r *http.Request) (int, error) {
    idStr := r.Header.Get("X-User-ID")
    if idStr == "" {
        return 0, fmt.Errorf("missing X-User-ID header")
    }
    id, err := strconv.Atoi(idStr)
    if err != nil || id <= 0 {
        return 0, fmt.Errorf("invalid X-User-ID header")
    }
    return id, nil
}

// HandleCreatePost handles POST /api/posts
func HandleCreatePost(w http.ResponseWriter, r *http.Request) {
    // CORS & method
    // w.Header().Set("Access-Control-Allow-Origin", "*")
    w.Header().Set("Access-Control-Allow-Methods", "POST, OPTIONS")
    w.Header().Set("Access-Control-Allow-Headers", "Content-Type, X-User-ID")
    if r.Method == http.MethodOptions {
        return
    }
    if r.Method != http.MethodPost {
        http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
        return
    }

    userID, err := devAuthUserID(r)
    if err != nil {
        http.Error(w, err.Error(), http.StatusUnauthorized)
        return
    }

    // Expect multipart for image upload; fallback to JSON without image
    contentType := r.Header.Get("Content-Type")
    var content, visibility string
    var imagePath string

    if strings.HasPrefix(contentType, "multipart/form-data") {
        if err := r.ParseMultipartForm(10 << 20); err != nil { // 10MB max memory
            http.Error(w, "failed to parse form", http.StatusBadRequest)
            return
        }
        content = r.FormValue("content")
        visibility = r.FormValue("visibility")
        file, header, err := r.FormFile("image")
        if err == nil {
            defer file.Close()
            imagePath, err = saveImage(file, header)
            if err != nil {
                http.Error(w, err.Error(), http.StatusBadRequest)
                return
            }
        }
    } else {
        // JSON body
        var body struct {
            Content    string `json:"content"`
            Visibility string `json:"visibility"`
            ImagePath  string `json:"image_path"` // optional pre-uploaded path
        }
        if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
            http.Error(w, "invalid json", http.StatusBadRequest)
            return
        }
        content = body.Content
        visibility = body.Visibility
        imagePath = body.ImagePath
    }

    post, err := models.CreatePost(userID, content, imagePath, visibility)
    if err != nil {
        http.Error(w, err.Error(), http.StatusBadRequest)
        return
    }
    w.Header().Set("Content-Type", "application/json")
    json.NewEncoder(w).Encode(post)
}

// HandleGetFeed handles GET /api/posts/feed
func HandleGetFeed(w http.ResponseWriter, r *http.Request) {
    // w.Header().Set("Access-Control-Allow-Origin", "*")
    w.Header().Set("Content-Type", "application/json")
    if r.Method != http.MethodGet {
        http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
        return
    }
    viewerID, err := devAuthUserID(r)
    if err != nil {
        http.Error(w, err.Error(), http.StatusUnauthorized)
        return
    }
    limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
    offset, _ := strconv.Atoi(r.URL.Query().Get("offset"))
    posts, err := models.ListFeed(viewerID, limit, offset)
    if err != nil {
        http.Error(w, "failed to load feed", http.StatusInternalServerError)
        return
    }
    json.NewEncoder(w).Encode(posts)
}

// HandleGetUserPosts handles GET /api/users/:id/posts
func HandleGetUserPosts(w http.ResponseWriter, r *http.Request) {
    // w.Header().Set("Access-Control-Allow-Origin", "*")
    w.Header().Set("Content-Type", "application/json")
    if r.Method != http.MethodGet {
        http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
        return
    }
    viewerID, err := devAuthUserID(r)
    if err != nil {
        http.Error(w, err.Error(), http.StatusUnauthorized)
        return
    }
    // crude path param extraction: /api/users/{id}/posts
    parts := strings.Split(strings.Trim(r.URL.Path, "/"), "/")
    if len(parts) < 4 {
        http.Error(w, "bad path", http.StatusBadRequest)
        return
    }
    uid, err := strconv.Atoi(parts[2])
    if err != nil {
        http.Error(w, "invalid user id", http.StatusBadRequest)
        return
    }
    limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
    offset, _ := strconv.Atoi(r.URL.Query().Get("offset"))
    posts, err := models.ListUserPosts(uid, viewerID, limit, offset)
    if err != nil {
        http.Error(w, "failed to load posts", http.StatusInternalServerError)
        return
    }
    json.NewEncoder(w).Encode(posts)
}

// HandleGetPost handles GET /api/posts/:id
func HandleGetPost(w http.ResponseWriter, r *http.Request) {
    // w.Header().Set("Access-Control-Allow-Origin", "*")
    w.Header().Set("Content-Type", "application/json")
    if r.Method != http.MethodGet {
        http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
        return
    }
    viewerID, err := devAuthUserID(r)
    if err != nil {
        http.Error(w, err.Error(), http.StatusUnauthorized)
        return
    }
    parts := strings.Split(strings.Trim(r.URL.Path, "/"), "/")
    if len(parts) < 3 {
        http.Error(w, "bad path", http.StatusBadRequest)
        return
    }
    pid, err := strconv.Atoi(parts[2])
    if err != nil {
        http.Error(w, "invalid post id", http.StatusBadRequest)
        return
    }
    post, err := models.GetPostByID(pid, viewerID)
    if err != nil {
        http.Error(w, err.Error(), http.StatusForbidden)
        return
    }
    json.NewEncoder(w).Encode(post)
}

// HandleAddComment handles POST /api/posts/:id/comments
func HandleAddComment(w http.ResponseWriter, r *http.Request) {
    // w.Header().Set("Access-Control-Allow-Origin", "*")
    w.Header().Set("Access-Control-Allow-Methods", "POST, OPTIONS")
    w.Header().Set("Access-Control-Allow-Headers", "Content-Type, X-User-ID")
    if r.Method == http.MethodOptions {
        return
    }
    if r.Method != http.MethodPost {
        http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
        return
    }
    userID, err := devAuthUserID(r)
    if err != nil {
        http.Error(w, err.Error(), http.StatusUnauthorized)
        return
    }
    parts := strings.Split(strings.Trim(r.URL.Path, "/"), "/")
    if len(parts) < 4 {
        http.Error(w, "bad path", http.StatusBadRequest)
        return
    }
    pid, err := strconv.Atoi(parts[2])
    if err != nil {
        http.Error(w, "invalid post id", http.StatusBadRequest)
        return
    }
    var body struct{ Content string `json:"content"` }
    if err := json.NewDecoder(r.Body).Decode(&body); err != nil || strings.TrimSpace(body.Content) == "" {
        http.Error(w, "invalid content", http.StatusBadRequest)
        return
    }
    c, err := models.AddComment(pid, userID, body.Content)
    if err != nil {
        http.Error(w, err.Error(), http.StatusBadRequest)
        return
    }
    w.Header().Set("Content-Type", "application/json")
    json.NewEncoder(w).Encode(c)
}

// HandleListComments handles GET /api/posts/:id/comments
func HandleListComments(w http.ResponseWriter, r *http.Request) {
    // w.Header().Set("Access-Control-Allow-Origin", "*")
    w.Header().Set("Content-Type", "application/json")
    if r.Method != http.MethodGet {
        http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
        return
    }
    parts := strings.Split(strings.Trim(r.URL.Path, "/"), "/")
    if len(parts) < 4 {
        http.Error(w, "bad path", http.StatusBadRequest)
        return
    }
    pid, err := strconv.Atoi(parts[2])
    if err != nil {
        http.Error(w, "invalid post id", http.StatusBadRequest)
        return
    }
    limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
    offset, _ := strconv.Atoi(r.URL.Query().Get("offset"))
    comments, err := models.ListComments(pid, limit, offset)
    if err != nil {
        http.Error(w, "failed to load comments", http.StatusInternalServerError)
        return
    }
    json.NewEncoder(w).Encode(comments)
}

// saveImage validates and writes the uploaded image to disk, returning the relative path
func saveImage(file multipart.File, header *multipart.FileHeader) (string, error) {
    // Basic content-type check via extension and header
    ext := strings.ToLower(filepath.Ext(header.Filename))
    if ext != ".jpg" && ext != ".jpeg" && ext != ".png" && ext != ".gif" {
        return "", fmt.Errorf("unsupported image type")
    }

    // Construct path: backend/uploads/images/YYYY/MM/uuid.ext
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

    // return relative path to serve at /uploads/
    return "/" + filepath.ToSlash(dstPath), nil
}

func sanitizeFilename(name string) string {
    name = filepath.Base(name)
    name = strings.ReplaceAll(name, " ", "_")
    return name
}
