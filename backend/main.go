
package main

import (
	"log"
	"net/http"
	
)
  func main() {
      // WebSocket endpoint
      http.HandleFunc("/ws", HandleWS)

      // For Next.js development, you might want CORS headers
      http.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
          w.Header().Set("Access-Control-Allow-Origin", "*")
          w.Write([]byte("WebSocket server running"))
      })

      log.Println("WebSocket server starting on :8080")
      log.Fatal(http.ListenAndServe(":8080",
  nil))
  }