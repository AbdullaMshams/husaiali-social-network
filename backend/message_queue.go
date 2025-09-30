package main

import (
	"encoding/json"
	"fmt"
	"log"
	"os"
	"time"
)

// MessageSaveRequest represents a request to save a message to database
type MessageSaveRequest struct {
	UserID    int       `json:"user_id"`
	Room      string    `json:"room"`
	Content   string    `json:"content"`
	Timestamp time.Time `json:"timestamp"`
}

// Global channel for database save requests
var messageSaveQueue = make(chan MessageSaveRequest, 1000)

// StartMessageSaver starts a background worker to handle database saves
func StartMessageSaver() {
	go func() {
		log.Printf("🔄 Message saver worker started")
		for request := range messageSaveQueue {
			func() {
				defer func() {
					if r := recover(); r != nil {
						log.Printf("🚨 PANIC in message saver: %v", r)
					}
				}()

				log.Printf("💾 Processing save request for user %d in room %s", request.UserID, request.Room)

				// Write to file instead of database to avoid SQLite interference
				err := writeMessageToFile(request)
				if err != nil {
					log.Printf("❌ Failed to write message to file: %v", err)
				} else {
					log.Printf("✅ Message written to file: '%s' from user %d", request.Content, request.UserID)
				}
			}()
		}
	}()
}

// writeMessageToFile writes message to a file for later database processing
func writeMessageToFile(request MessageSaveRequest) error {
	// Create messages directory if it doesn't exist
	os.MkdirAll("./pending_messages", 0755)

	// Create filename with timestamp
	filename := fmt.Sprintf("./pending_messages/msg_%d_%d.json",
		request.Timestamp.Unix(), request.UserID)

	// Write message as JSON
	data, err := json.Marshal(request)
	if err != nil {
		return err
	}

	return os.WriteFile(filename, data, 0644)
}

// QueueMessageSave queues a message to be saved to database (non-blocking)
func QueueMessageSave(userID int, room string, content string) {
	select {
	case messageSaveQueue <- MessageSaveRequest{
		UserID:    userID,
		Room:      room,
		Content:   content,
		Timestamp: time.Now(),
	}:
		log.Printf("📤 Message save request queued successfully")
	default:
		log.Printf("⚠️ Message save queue full, dropping save request")
	}
}