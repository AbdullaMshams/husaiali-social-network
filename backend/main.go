package main

import (
	"log"
	"net/http"
	"os"
	"path/filepath"
	"social-network-backend/backend/controllers"
	"social-network-backend/backend/pkg/db"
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

	// Routes - Simple MVC structure
	router.HandleFunc("/api/register", authHandler.RegisterHandler)
	router.HandleFunc("/api/login", authHandler.LoginHandler)
	router.HandleFunc("/api/logout", authHandler.LogoutHandler)
	router.HandleFunc("/api/session", authHandler.GetSessionUser)

	// Other/Placeholder Routes
	router.HandleFunc("/", handleHome)
	http.HandleFunc("/ws", HandleWS) // Use original WebSocket function

	c:= cors.New(cors.Options{

		AllowedOrigins: []string{"http://localhost:3000"}, 
        
        // 🔑 Allow all methods (GET, POST, etc.)
        AllowedMethods: []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"}, 
        
        // 🔑 CRITICAL: Allow necessary headers, especially Content-Type and Authorization
        AllowedHeaders: []string{"Content-Type", "Authorization"}, 
        
        // 🔑 CRITICAL for authentication (cookies/sessions)
        AllowCredentials: true, 
        
        // Set MaxAge for pre-flight cache
        MaxAge: 300,
	})

	handler := c.Handler(router)

	log.Println("🚀 Server starting on :8082")
	log.Println("📝 Available endpoints:")
	log.Println("   GET  / - Home page")
	log.Println("   POST /api/login - User login")
	log.Println("   GET  /api/users - Get all users")
	log.Println("   WS   /ws - WebSocket connection")

	log.Fatal(http.ListenAndServe(":8082", handler))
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
