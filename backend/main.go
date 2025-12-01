package main

import (
	"database/sql"
	"encoding/json"
	"log"
	"net/http"
	"net/http/httputil"
	"net/url"
	"os"
	"path/filepath"
	"social-network-backend/backend/controllers"
	"social-network-backend/backend/models"
	"social-network-backend/backend/pkg/db"
	"strings"

	"github.com/rs/cors"
)

func main() {
	// Initialize database
	dbPath := "./social-network.db"
	migrationPath := "../backend/pkg/db/migrations/sqlite"

	dbConn, err := db.Initialize(dbPath, migrationPath)

	// 🔑 CRITICAL: Check the error immediately
	if err != nil {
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

	authHandler := &controllers.AuthHandler{DB: dbConn}

	router := http.NewServeMux()

	// ========================================================================
	// AUTH ROUTES
	// ========================================================================
	router.HandleFunc("/api/register", authHandler.RegisterHandler)
	router.HandleFunc("/api/login", authHandler.LoginHandler)
	router.HandleFunc("/api/logout", authHandler.LogoutHandler)
	router.HandleFunc("/api/session", authHandler.GetSessionUser)

	// ========================================================================
	// PROFILE ROUTE (NEW - was missing!)
	// ========================================================================
	router.HandleFunc("/api/users/profile/", controllers.GetUserProfileHandler(dbConn))
	// instead of /api/users/{id}/privacy/
	// main.go
	router.HandleFunc("/api/users/privacy", controllers.TogglePrivacyHandler(dbConn))

	// ========================================================================
	// FOLLOW SYSTEM ROUTES
	// ========================================================================
	router.HandleFunc("/api/follows/", func(w http.ResponseWriter, r *http.Request) {
		path := strings.TrimPrefix(r.URL.Path, "/api/follows/")
		parts := strings.Split(strings.Trim(path, "/"), "/")

		switch {
		case len(parts) == 1 && r.Method == http.MethodPost:
			// POST /api/follows/12 - Follow user
			controllers.FollowUserHandler(dbConn)(w, r)
		case len(parts) == 1 && r.Method == http.MethodDelete:
			// DELETE /api/follows/12 - Unfollow user
			controllers.UnfollowHandler(dbConn)(w, r)
		case len(parts) == 2 && parts[1] == "respond" && r.Method == http.MethodPost:
			// POST /api/follows/12/respond - Accept/decline follow request
			controllers.RespondToFollowHandler(dbConn)(w, r)
		default:
			http.NotFound(w, r)
		}
	})

	// ========================================================================
	// USER ROUTES (CONSOLIDATED - Fixed duplicate handler issue)
	// ========================================================================
	router.HandleFunc("/api/users/", func(w http.ResponseWriter, r *http.Request) {
		path := strings.TrimPrefix(r.URL.Path, "/api/users/")
		parts := strings.Split(strings.Trim(path, "/"), "/")

		// Log for debugging
		log.Printf("User route hit: %s (parts: %v)", r.URL.Path, parts)

		switch {
		// GET /api/users/12/followers
		case len(parts) == 2 && parts[1] == "followers" && r.Method == http.MethodGet:
			controllers.ListFollowersHandler(dbConn)(w, r)

		// GET /api/users/12/following
		case len(parts) == 2 && parts[1] == "following" && r.Method == http.MethodGet:
			controllers.ListFollowingHandler(dbConn)(w, r)

		// GET /api/users/12/posts
		case len(parts) == 2 && parts[1] == "posts" && r.Method == http.MethodGet:
			controllers.HandleGetUserPosts(w, r)

		// GET /api/users/12/pending
		case len(parts) == 2 && parts[1] == "pending" && r.Method == http.MethodGet:
			controllers.ListPendingRequestsHandler(dbConn)(w, r)

		// GET /api/users (list all users)
		case len(parts) == 1 && parts[0] == "" && r.Method == http.MethodGet:
			authHandler.HandleGetUsers(w, r)

		// Fallback
		default:
			log.Printf("User route not matched: %s", r.URL.Path)
			http.NotFound(w, r)
		}
	})

	// ========================================================================
	// CORS CONFIGURATION
	// ========================================================================
	c := cors.New(cors.Options{
		AllowedOrigins: []string{"http://localhost:3000"},

		// 🔑 Allow all methods (GET, POST, etc.)
		AllowedMethods: []string{"GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"},

		// 🔑 CRITICAL: Allow necessary headers, especially Content-Type and Authorization
		AllowedHeaders: []string{"Content-Type", "Authorization"},

		// 🔑 CRITICAL for authentication (cookies/sessions)
		AllowCredentials: true,
		ExposedHeaders:   []string{"Set-Cookie"},

		// Set MaxAge for pre-flight cache
		MaxAge: 300,
	})

	handler := c.Handler(router)

	// ========================================================================
	// STATIC FILE SERVER (Uploads)
	// ========================================================================
	uploadsDir := filepath.Join(".", "uploads")
	if _, err := os.Stat(uploadsDir); os.IsNotExist(err) {
		_ = os.MkdirAll(uploadsDir, 0o755)
	}
	http.Handle("/uploads/", http.StripPrefix("/uploads/", http.FileServer(http.Dir("uploads"))))

	// ========================================================================
	// POSTS API
	// ========================================================================
	router.HandleFunc("/api/posts", controllers.HandleCreatePost)
	router.HandleFunc("/api/posts/feed", controllers.HandleGetFeed)
	router.HandleFunc("/api/posts/", func(w http.ResponseWriter, r *http.Request) {
		// /api/posts/:id and /api/posts/:id/comments
		if r.URL.Path == "/api/posts" {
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

	// ========================================================================
	// GROUP ROUTES
	// ========================================================================
	router.HandleFunc("/api/groups", func(w http.ResponseWriter, r *http.Request) {
		handleGetGroups(w, r, db.DB)
	})
	router.HandleFunc("/api/groups/create", controllers.HandleCreateGroup(db.DB))
	router.HandleFunc("/api/groups/details", controllers.HandleGetGroupDetails(db.DB))

	// Group join request routes
	router.HandleFunc("/api/groups/join-request", controllers.HandleJoinRequest(db.DB))
	router.HandleFunc("/api/groups/requests", controllers.HandleGetGroupRequests(db.DB))
	router.HandleFunc("/api/groups/requests/accept", controllers.HandleAcceptJoinRequest(db.DB))
	router.HandleFunc("/api/groups/requests/decline", controllers.HandleDeclineJoinRequest(db.DB))

	// Group invitation routes
	router.HandleFunc("/api/groups/invite", controllers.HandleCreateInvitation(db.DB))
	router.HandleFunc("/api/groups/invitations", controllers.HandleGetUserInvitations(db.DB))
	router.HandleFunc("/api/groups/invitations/accept", controllers.HandleAcceptInvitation(db.DB))
	router.HandleFunc("/api/groups/invitations/decline", controllers.HandleDeclineInvitation(db.DB))

	// ========================================================================
	// WEBSOCKET
	// ========================================================================
	router.HandleFunc("/ws", func(w http.ResponseWriter, r *http.Request) {
		HandleWS(w, r, db.DB)
	})

	// ========================================================================
	// REVERSE PROXY TO NEXT.JS (Frontend)
	// ========================================================================
	frontendURL, _ := url.Parse("http://localhost:3000")
	proxy := httputil.NewSingleHostReverseProxy(frontendURL)
	proxy.ErrorLog = log.New(os.Stderr, "proxy: ", log.LstdFlags)

	// Ensure request Host header matches target
	originalDirector := proxy.Director
	proxy.Director = func(req *http.Request) {
		originalDirector(req)
		req.Host = frontendURL.Host
	}

	// Proxy Next.js asset paths and pages
	router.HandleFunc("/posts", func(w http.ResponseWriter, r *http.Request) {
		proxy.ServeHTTP(w, r)
	})
	router.HandleFunc("/posts/", func(w http.ResponseWriter, r *http.Request) {
		proxy.ServeHTTP(w, r)
	})
	router.HandleFunc("/_next/", func(w http.ResponseWriter, r *http.Request) {
		proxy.ServeHTTP(w, r)
	})
	router.HandleFunc("/favicon.ico", func(w http.ResponseWriter, r *http.Request) {
		if strings.HasPrefix(r.URL.Path, "/api/") || strings.HasPrefix(r.URL.Path, "/uploads/") {
			http.NotFound(w, r)
			return
		}
		proxy.ServeHTTP(w, r)
	})

	// ========================================================================
	// START SERVER
	// ========================================================================
	log.Println("🚀 Server starting on :8082")
	// log.Println("📝 Available endpoints:")
	// log.Println("   Auth:")
	// log.Println("     POST   /api/register")
	// log.Println("     POST   /api/login")
	// log.Println("     POST   /api/logout")
	// log.Println("     GET    /api/session")
	// log.Println("")
	// log.Println("   Profile & Follow:")
	// log.Println("     GET    /api/users/profile/:id")
	// log.Println("     POST   /api/follows/:id")
	// log.Println("     DELETE /api/follows/:id")
	// log.Println("     POST   /api/follows/:id/respond")
	// log.Println("     GET    /api/users/:id/followers")
	// log.Println("     GET    /api/users/:id/following")
	// log.Println("")
	// log.Println("   Users & Posts:")
	// log.Println("     GET    /api/users")
	// log.Println("     GET    /api/users/:id/posts")
	// log.Println("     GET    /api/posts/feed")
	// log.Println("")
	// log.Println("   WebSocket:")
	// log.Println("     WS     /ws")

	log.Fatal(http.ListenAndServe(":8082", handler))
}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

// handleGetGroups returns available groups for the user to choose from
func handleGetGroups(w http.ResponseWriter, r *http.Request, database *sql.DB) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != "GET" {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	groups, err := models.GetAllGroups(database)
	if err != nil {
		log.Printf("Error fetching groups: %v", err)
		http.Error(w, "Failed to fetch groups", http.StatusInternalServerError)
		return
	}

	json.NewEncoder(w).Encode(groups)
}
