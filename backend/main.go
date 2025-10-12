
package main

import (
	"log"
	"net/http"
	"os"
	"path/filepath"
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

	//create routes file
	// Routes - Simple MVC structure
	http.HandleFunc("/", handleHome)
	http.HandleFunc("/api/login", controllers.HandleLogin)
	http.HandleFunc("/api/users", controllers.HandleGetUsers)
	http.HandleFunc("/ws", HandleWS) // Use original WebSocket function
	//handle follow routes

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