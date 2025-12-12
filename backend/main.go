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
	// Initialize database - use environment variables with fallbacks for local development
	dbPath := os.Getenv("DB_PATH")
	if dbPath == "" {
		dbPath = "./social-network.db"
	}

	migrationPath := os.Getenv("MIGRATION_PATH")
	if migrationPath == "" {
		migrationPath = "../backend/pkg/db/migrations/sqlite"
	}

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
	// if err := db.SeedTestUsers(); err != nil {
	// 	log.Printf("Warning: Failed to seed test users: %v", err)
	// }

	authHandler := &controllers.AuthHandler{DB: dbConn}

	router := http.NewServeMux()

	// Routes - Simple MVC structure
	router.HandleFunc("/api/register", authHandler.RegisterHandler)
	router.HandleFunc("/api/users/check-email", controllers.CheckEmailHandler(dbConn))
	router.HandleFunc("/api/users/check-nickname", controllers.CheckNicknameHandler(dbConn))
	router.HandleFunc("/api/login", authHandler.LoginHandler)
	router.HandleFunc("/api/logout", authHandler.LogoutHandler)
	router.HandleFunc("/api/session", authHandler.GetSessionUser)

	// ========================================================================
	// UPLOAD ROUTES
	// ========================================================================
	router.HandleFunc("/api/uploads/avatar", controllers.HandleUploadAvatar)

	// ========================================================================
	// PROFILE ROUTE (NEW - was missing!)
	// ========================================================================
	router.HandleFunc("/api/users/profile/", controllers.GetUserProfileHandler(dbConn))
	// Update current user's profile (no ID in path)
	router.HandleFunc("/api/users/profile", controllers.UpdateProfileHandler(dbConn))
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
		case len(parts) == 2 && parts[1] == "mutual" && (r.Method == http.MethodGet || r.Method == http.MethodOptions):
			// GET /api/follows/12/mutual - Check if users are mutual followers
			controllers.HandleCheckMutualFollow(db.DB)(w, r)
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

		// GET /api/users/mutual-friends
		case len(parts) == 1 && parts[0] == "mutual-friends" && r.Method == http.MethodGet:
			controllers.GetMutualFriendsHandler(dbConn)(w, r)

		// GET /api/users (list all users)
		case len(parts) == 1 && parts[0] == "" && r.Method == http.MethodGet:
			authHandler.HandleGetUsers(w, r)

		// Fallback
		default:
			log.Printf("User route not matched: %s", r.URL.Path)
			http.NotFound(w, r)
		}
	})

	// Also handle /api/users (without trailing slash) for GET requests
	router.HandleFunc("/api/users", func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodGet {
			authHandler.HandleGetUsers(w, r)
		} else {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		}
	})

	// Configure allowed origins - include Docker container URLs
	allowedOrigins := []string{
		"http://localhost:3000",
		"http://localhost:3001",
		"http://localhost:3002",
		"http://localhost:3003",
		"http://localhost:3004",
		"http://localhost:3005",
		"http://localhost:3006",
		"http://localhost:3007",
		"http://localhost:3008",
		"http://frontend:3000",           // Docker service name
		"http://social-network-frontend:3000", // Docker container name
	}

	// Add custom frontend URL from environment if set
	if frontendURL := os.Getenv("FRONTEND_URL"); frontendURL != "" {
		allowedOrigins = append(allowedOrigins, frontendURL)
	}

	c := cors.New(cors.Options{
		AllowedOrigins: allowedOrigins,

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
	// http.HandleFunc("/", handleHome)
	// http.HandleFunc("/api/login", controllers.HandleLogin(db.DB))
	// http.HandleFunc("/api/users", controllers.HandleGetUsers(db.DB))
	// http.HandleFunc("/api/groups", func(w http.ResponseWriter, r *http.Request) {
	// 	handleGetGroups(w, r, db.DB) // Get available groups
	// })
	// http.HandleFunc("/ws", func(w http.ResponseWriter, r *http.Request) {
	// 	HandleWS(w, r, db.DB) // Pass database connection
	// })

	// Static file server for uploads (serve backend/uploads at /uploads)
	uploadsDir := filepath.Join(".", "uploads")
	if _, err := os.Stat(uploadsDir); os.IsNotExist(err) {
		_ = os.MkdirAll(uploadsDir, 0o755)
	}
	router.Handle("/uploads/", http.StripPrefix("/uploads/", http.FileServer(http.Dir("uploads"))))

	// Posts API
	router.HandleFunc("/api/posts", controllers.HandleCreatePost)                   // POST only
	router.HandleFunc("/api/posts/feed", controllers.HandleGetFeed)                 // GET
	router.HandleFunc("/api/posts/", func(w http.ResponseWriter, r *http.Request) { // nested routes
		// /api/posts/:id and /api/posts/:id/comments and /api/posts/:postId/comments/:commentId and /api/posts/:id/reactions
		// Simple switch based on path suffix
		if r.URL.Path == "/api/posts" { // let the previous handler take it
			controllers.HandleCreatePost(w, r)
			return
		}
		if strings.HasSuffix(r.URL.Path, "/reactions") && r.Method == http.MethodPost {
			controllers.HandleReactToPost(w, r)
			return
		}
		if strings.Contains(r.URL.Path, "/comments/") && r.Method == http.MethodDelete {
			// DELETE /api/posts/{postId}/comments/{commentId}
			controllers.HandleDeleteComment(w, r)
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
		if r.Method == http.MethodDelete {
			controllers.HandleDeletePost(w, r)
			return
		}
		controllers.HandleGetPost(w, r)
	})

	// User routes - Combined handler for /api/users/* paths
	// router.HandleFunc("/api/users/", func(w http.ResponseWriter, r *http.Request) {
	// 	path := strings.TrimPrefix(r.URL.Path, "/api/users/")
	// 	parts := strings.Split(strings.Trim(path, "/"), "/")

	// 	switch {
	// 	case len(parts) == 2 && parts[1] == "posts":
	// 		// /api/users/:id/posts
	// 		controllers.HandleGetUserPosts(w, r)
	// 	case len(parts) == 2 && parts[1] == "followers":
	// 		// /api/users/:id/followers
	// 		controllers.ListFollowersHandler(dbConn)(w, r)
	// 	case len(parts) == 2 && parts[1] == "following":
	// 		// /api/users/:id/following
	// 		controllers.ListFollowingHandler(dbConn)(w, r)
	// 	default:
	// 		// Default: GET /api/users - Get all users
	// 		authHandler.HandleGetUsers(w, r)
	// 	}
	// })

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

	//following system
	// router.HandleFunc("/api/follows", nil)
	// router.HandleFunc("/api/follows", nil)
	// router.HandleFunc("/api/follows", nil)

	// Use specific handlers
	// router.HandleFunc("/api/follows/", func(w http.ResponseWriter, r *http.Request) {
	//     path := strings.TrimPrefix(r.URL.Path, "/api/follows/")
	//     parts := strings.Split(strings.Trim(path, "/"), "/")

	//     switch {
	//     case len(parts) == 1 && r.Method == http.MethodPost:
	//         controllers.FollowUserHandler(dbConn)(w, r)
	//     case len(parts) == 1 && r.Method == http.MethodDelete:
	//         controllers.UnfollowHandler(dbConn)(w, r)
	//     case len(parts) == 2 && parts[1] == "respond" && r.Method == http.MethodPost:
	//         controllers.RespondToFollowHandler(dbConn)(w, r)
	//     default:
	//         http.NotFound(w, r)
	//     }
	// })

	// Group routes
	router.HandleFunc("/api/groups", func(w http.ResponseWriter, r *http.Request) {
		handleGetGroups(w, r, db.DB) // Get available groups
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

	router.HandleFunc("/api/chats", controllers.HandleGetUserChats(db.DB))

	// Private message routes
	router.HandleFunc("/api/chats/private", controllers.HandleGetPrivateChats(db.DB))
	router.HandleFunc("/api/private-messages/", func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodGet || r.Method == http.MethodOptions {
			controllers.HandleGetPrivateMessages(db.DB)(w, r)
		} else if r.Method == http.MethodPost {
			controllers.HandleSendPrivateMessage(db.DB)(w, r)
		} else {
			http.Error(w, `{"error":"method not allowed"}`, http.StatusMethodNotAllowed)
		}
	})

	// Catch-all for group nested routes - handle /api/groups/:id/messages, /api/groups/:id/members, /api/groups/:id/events, /api/groups/:id/kick, /api/groups/:id/leave, and DELETE /api/groups/:id
	router.HandleFunc("/api/groups/", func(w http.ResponseWriter, r *http.Request) {
		// Handle group posts paths first: /api/groups/{id}/posts...
		if strings.Contains(r.URL.Path, "/posts") {
			// /api/groups/{groupId}/posts
			if strings.HasSuffix(r.URL.Path, "/posts") {
				if r.Method == http.MethodPost || r.Method == http.MethodOptions {
					controllers.HandleCreateGroupPost(w, r)
					return
				}
				if r.Method == http.MethodGet {
					controllers.HandleListGroupPosts(w, r)
					return
				}
			}

			// Comments: /api/groups/{groupId}/posts/{postId}/comments
			if strings.Contains(r.URL.Path, "/comments") {
				if r.Method == http.MethodPost || r.Method == http.MethodOptions {
					controllers.HandleAddGroupPostComment(w, r)
					return
				}
				if r.Method == http.MethodGet {
					controllers.HandleListGroupPostComments(w, r)
					return
				}
			}

			// Reactions: /api/groups/{groupId}/posts/{postId}/reactions
			if strings.HasSuffix(r.URL.Path, "/reactions") {
				controllers.HandleReactToGroupPost(w, r)
				return
			}
		}

		// Handle /messages paths
		if strings.Contains(r.URL.Path, "/messages") {
			if r.Method == http.MethodGet || r.Method == http.MethodOptions {
				controllers.HandleGetGroupMessages(db.DB)(w, r)
			} else if r.Method == http.MethodPost {
				controllers.HandleSendGroupMessage(db.DB)(w, r)
			} else {
				http.Error(w, `{"error":"method not allowed"}`, http.StatusMethodNotAllowed)
			}
			return
		}

		// Handle /members paths
		if strings.Contains(r.URL.Path, "/members") {
			controllers.HandleGetGroupMembers(db.DB)(w, r)
			return
		}

		// Handle /events paths
		if strings.Contains(r.URL.Path, "/events") {
			if r.Method == http.MethodGet || r.Method == http.MethodOptions {
				controllers.HandleGetGroupEvents(db.DB)(w, r)
			} else if r.Method == http.MethodPost {
				controllers.HandleCreateEvent(db.DB)(w, r)
			} else {
				http.Error(w, `{"error":"method not allowed"}`, http.StatusMethodNotAllowed)
			}
			return
		}

		// Handle /kick paths
		if strings.Contains(r.URL.Path, "/kick") {
			controllers.HandleKickMember(db.DB)(w, r)
			return
		}

		// Handle /leave paths
		if strings.Contains(r.URL.Path, "/leave") {
			controllers.HandleLeaveGroup(db.DB)(w, r)
			return
		}

		// Handle DELETE for /api/groups/:id
		if r.Method == http.MethodDelete {
			controllers.HandleDeleteGroup(db.DB)(w, r)
			return
		}

		// If not messages, members, events, kick, leave, or delete, return 404
		http.NotFound(w, r)
	})

	// WebSocket route
	router.HandleFunc("/ws", func(w http.ResponseWriter, r *http.Request) {
		HandleWS(w, r, db.DB)
	})

	// ========================================================================
	// NOTIFICATION ROUTES
	// ========================================================================
	router.HandleFunc("/api/notifications", func(w http.ResponseWriter, r *http.Request) {
		switch r.Method {
		case http.MethodGet, http.MethodOptions:
			controllers.HandleGetNotifications(db.DB)(w, r)
		case http.MethodDelete:
			controllers.HandleDeleteAllNotifications(db.DB)(w, r)
		default:
			http.Error(w, `{"error":"method not allowed"}`, http.StatusMethodNotAllowed)
		}
	})
	router.HandleFunc("/api/notifications/unread-count", controllers.HandleGetUnreadCount(db.DB))
	router.HandleFunc("/api/notifications/mark-all-read", controllers.HandleMarkAllRead(db.DB))
	router.HandleFunc("/api/notifications/", func(w http.ResponseWriter, r *http.Request) {
		path := strings.TrimPrefix(r.URL.Path, "/api/notifications/")

		// Handle /api/notifications/:id/read
		if strings.HasSuffix(path, "/read") {
			controllers.HandleMarkNotificationRead(db.DB)(w, r)
			return
		}

		// Handle DELETE /api/notifications/:id
		if r.Method == http.MethodDelete {
			controllers.HandleDeleteNotification(db.DB)(w, r)
			return
		}

		http.NotFound(w, r)
	})

	// Event routes - handle /api/events/:id/respond and /api/events/:id/responders
	router.HandleFunc("/api/events/", func(w http.ResponseWriter, r *http.Request) {
		// Handle /respond paths
		if strings.Contains(r.URL.Path, "/respond") {
			controllers.HandleRespondToEvent(db.DB)(w, r)
			return
		}

		// Handle /responders paths
		if strings.Contains(r.URL.Path, "/responders") {
			controllers.HandleGetEventResponders(db.DB)(w, r)
			return
		}

		// Handle DELETE for /api/events/:id
		if r.Method == http.MethodDelete {
			controllers.HandleDeleteEvent(db.DB)(w, r)
			return
		}

		// If not respond, responders, or delete, return 404
		http.NotFound(w, r)
	})

	// Proxy Next.js asset paths and the /posts page
	router.HandleFunc("/posts", func(w http.ResponseWriter, r *http.Request) {
		proxy.ServeHTTP(w, r)
	})
	router.HandleFunc("/posts/", func(w http.ResponseWriter, r *http.Request) {
		proxy.ServeHTTP(w, r)
	})
	router.HandleFunc("/_next/", func(w http.ResponseWriter, r *http.Request) {
		proxy.ServeHTTP(w, r)
	})
	// Proxy frontend favicon if requested
	router.HandleFunc("/favicon.ico", func(w http.ResponseWriter, r *http.Request) {
		// Avoid proxying if path collides with backend specific files
		if strings.HasPrefix(r.URL.Path, "/api/") || strings.HasPrefix(r.URL.Path, "/uploads/") {
			http.NotFound(w, r)
			return
		}
		proxy.ServeHTTP(w, r)
	})

	port := os.Getenv("PORT")
	if strings.TrimSpace(port) == "" {
		port = "8082"
	}

	log.Printf("🚀 Server starting on :%s", port)
	log.Println("📝 Available endpoints:")
	log.Println("   GET  / - Home page")
	log.Println("   POST /api/login - User login")
	log.Println("   GET  /api/users - Get all users")
	log.Println("   WS   /ws - WebSocket connection")

	log.Fatal(http.ListenAndServe(":"+port, handler))
}

// handleHome shows server info
// func handleHome(w http.ResponseWriter, r *http.Request) {
// 	// w.Header().Set("Access-Control-Allow-Origin", "*")
// 	w.Header().Set("Content-Type", "text/html")

// 	html := `
// 	<h1>Social Network Backend Server</h1>
// 	<p>🚀 Server is running!</p>
// 	<h3>Available APIs:</h3>
// 	<ul>
// 		<li>POST /api/login - User login</li>
// 		<li>GET /api/users - Get all users</li>
// 		<li>WebSocket /ws - Real-time chat</li>
// 	</ul>
// 	<p>Database: Connected ✅</p>
// 	`
// 	w.Write([]byte(html))
// }

// handleGetGroups returns available groups for the user to choose from
func handleGetGroups(w http.ResponseWriter, r *http.Request, database *sql.DB) {
	// w.Header().Set("Access-Control-Allow-Origin", "*")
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
