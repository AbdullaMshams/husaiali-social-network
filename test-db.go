package main

import (
	"database/sql"
	"fmt"
	"log"
	
	_ "github.com/mattn/go-sqlite3" // SQLite driver
)

func main() {
	// Open database
	db, err := sql.Open("sqlite3", "./social-network.db")
	if err != nil {
		log.Fatal("Failed to open database:", err)
	}
	defer db.Close()

	// Test 1: Check if tables exist
	fmt.Println("🔍 Testing Database Tables...")
	tables := []string{"users", "notifications", "private_messages", "groups"}

	for _, table := range tables {
		var count int
		err := db.QueryRow("SELECT COUNT(*) FROM " + table).Scan(&count)
		if err != nil {
			fmt.Printf("❌ Table %s: ERROR - %v\n", table, err)
		} else {
			fmt.Printf("✅ Table %s: %d records\n", table, count)
		}
	}

	// Test 2: Check test users
	fmt.Println("\n👥 Testing Users Data...")
	rows, err := db.Query("SELECT id, email, first_name, last_name FROM users LIMIT 5")
	if err != nil {
		fmt.Printf("❌ Error querying users: %v\n", err)
		return
	}
	defer rows.Close()

	for rows.Next() {
		var id int
		var email, firstName, lastName string
		err := rows.Scan(&id, &email, &firstName, &lastName)
		if err != nil {
			fmt.Printf("❌ Error scanning user: %v\n", err)
			continue
		}
		fmt.Printf("   User %d: %s %s (%s)\n", id, firstName, lastName, email)
	}

	fmt.Println("\n🎉 Database test completed!")
}