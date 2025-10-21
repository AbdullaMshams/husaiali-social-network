
package main

import (
	"log"
	"net/http"
	"net/http/httputil"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"social-network-backend/backend/controllers"
	"social-network-backend/backend/pkg/db"
)

func main() {
	// Initialize database
	dbPath := "./social-network.db"
	migrationPath := "../backend/pkg/db/migrations/sqlite"

	if err := db.Initialize(dbPath, migrationPath); err != nil {
		log.Fatalf("Failed to initialize database: %v", err)
	}

	// Ensure database connection is closed on exit
	defer func() {
		if err := db.Close(); err != nil {
			log.Printf("Error closing database: %v", err)
		}
	}()

	// Print current working directory for debugging
	if wd, err := os.Getwd(); err == nil {
		log.Printf("Working directory: %s", wd)
		log.Printf("Database path: %s", filepath.Join(wd, dbPath))
	}

	// Create test users for development
	if err := db.SeedTestUsers(); err != nil {
		log.Printf("Warning: Failed to seed test users: %v", err)
	}

	// Routes - Simple MVC structure
	http.HandleFunc("/", handleHome)
	http.HandleFunc("/api/login", controllers.HandleLogin)
	http.HandleFunc("/api/users", controllers.HandleGetUsers)
	http.HandleFunc("/ws", HandleWS) // Use original WebSocket function

	// Static file server for uploads (serve backend/uploads at /uploads)
	uploadsDir := filepath.Join(".", "uploads")
	if _, err := os.Stat(uploadsDir); os.IsNotExist(err) {
		_ = os.MkdirAll(uploadsDir, 0o755)
	}
	http.Handle("/uploads/", http.StripPrefix("/uploads/", http.FileServer(http.Dir("uploads"))))

	// Posts API
	http.HandleFunc("/api/posts", controllers.HandleCreatePost)        // POST only
	http.HandleFunc("/api/posts/feed", controllers.HandleGetFeed)      // GET
	http.HandleFunc("/api/posts/", func(w http.ResponseWriter, r *http.Request) { // nested routes
		// /api/posts/:id and /api/posts/:id/comments
		// Simple switch based on path suffix
		if r.URL.Path == "/api/posts" { // let the previous handler take it
			controllers.HandleCreatePost(w, r)
			return
		}
		if filepath.Base(r.URL.Path) == "comments" {
			if r.Method == http.MethodPost {
				controllers.HandleAddComment(w, r)
				return
			}
			controllers.HandleListComments(w, r)
			return
		}
		controllers.HandleGetPost(w, r)
	})

	// User posts
	http.HandleFunc("/api/users/", func(w http.ResponseWriter, r *http.Request) {
		// /api/users/:id/posts
		if filepath.Base(r.URL.Path) == "posts" {
			controllers.HandleGetUserPosts(w, r)
			return
		}
		controllers.HandleGetUsers(w, r)
	})

	// Reverse proxy to Next.js dev server so frontend is reachable via this backend port
	// Only proxy specific frontend paths to avoid conflicting with backend APIs.
	frontendURL, _ := url.Parse("http://localhost:3000")
	proxy := httputil.NewSingleHostReverseProxy(frontendURL)
	proxy.ErrorLog = log.New(os.Stderr, "proxy: ", log.LstdFlags)

	// Ensure request Host header matches target (helps with some dev setups)
	originalDirector := proxy.Director
	proxy.Director = func(req *http.Request) {
		originalDirector(req)
		req.Host = frontendURL.Host
	}

	// Proxy Next.js asset paths and the /posts page
	http.HandleFunc("/posts", func(w http.ResponseWriter, r *http.Request) {
		proxy.ServeHTTP(w, r)
	})
	http.HandleFunc("/posts/", func(w http.ResponseWriter, r *http.Request) {
		proxy.ServeHTTP(w, r)
	})
	http.HandleFunc("/_next/", func(w http.ResponseWriter, r *http.Request) {
		proxy.ServeHTTP(w, r)
	})
	// Proxy frontend favicon if requested
	http.HandleFunc("/favicon.ico", func(w http.ResponseWriter, r *http.Request) {
		// Avoid proxying if path collides with backend specific files
		if strings.HasPrefix(r.URL.Path, "/api/") || strings.HasPrefix(r.URL.Path, "/uploads/") {
			http.NotFound(w, r)
			return
		}
		proxy.ServeHTTP(w, r)
	})

	log.Println("🚀 Server starting on :8082")
	log.Println("📝 Available endpoints:")
	log.Println("   GET  / - Home page")
	log.Println("   POST /api/login - User login")
	log.Println("   GET  /api/users - Get all users")
	log.Println("   WS   /ws - WebSocket connection")

	log.Fatal(http.ListenAndServe(":8082", nil))
}

// handleHome shows server info
func handleHome(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Access-Control-Allow-Origin", "*")
	w.Header().Set("Content-Type", "text/html")

	html := `
	<h1>Social Network Backend Server</h1>
	<p>🚀 Server is running!</p>
	<h3>Available APIs:</h3>
	<ul>
		<li>POST /api/login - User login</li>
		<li>GET /api/users - Get all users</li>
		<li>WebSocket /ws - Real-time chat</li>
	</ul>
	<p>Database: Connected ✅</p>
	`
	w.Write([]byte(html))
}