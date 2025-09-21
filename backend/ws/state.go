package ws

import (
	"sync"

	"github.com/gorilla/websocket"
)

var Clients = make(map[int]*websocket.Conn)
var ClientsMutex = &sync.Mutex{}

type UserMeta struct {
	Username   string
	ProfilePic string
}

var UserMetas = make(map[int]UserMeta)

// Helper to update cache when you already have the user model
func SetUserMeta(userID int, username, profilePic string) {
	ClientsMutex.Lock()
	UserMetas[userID] = UserMeta{Username: username, ProfilePic: profilePic}
	ClientsMutex.Unlock()
}