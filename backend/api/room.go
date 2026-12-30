package api

import (
	"fmt"
	"log"
	"math/rand"
	"sync"
	"time"

	"github.com/google/uuid"
)

const ()

var roomLetterLength = 4
var roomLetters = []rune("ABCDEFGHIJKLMNOPQRSTUVWXYZ")

var cfg struct {
	roomTimeoutSeconds int64
}

func SetConfig(timeoutSeconds int64) {
	cfg.roomTimeoutSeconds = timeoutSeconds
}

// MakeRoom return a room code from random pick of characters of room code length
func roomCode() string {
	b := make([]rune, roomLetterLength)
	for i := range b {
		b[i] = roomLetters[rand.Intn(len(roomLetters))]
	}
	return string(b)
}

func playerID() string {
	return uuid.New().String()
}

func hostPassword() string {
	var passwordLength = 6
	var passwordCharacters = []rune("123456789abcdefghijklmnopqrstuvwxyz")
	b := make([]rune, passwordLength)
	for i := range b {
		b[i] = passwordCharacters[rand.Intn(len(passwordCharacters))]
	}
	return string(b)
}

// pingInterval Send a ping message every 5 seconds on a player
// This is to try and calcuate latency of a player when acting on buzzers
func (p *RegisteredClient) pingInterval() error {
	log.Println("Started ping for interval", p.id)
	ticker := time.NewTicker(5 * time.Second)
	defer func() {
		ticker.Stop()
	}()
	for {
		select {
		case <-ticker.C:
			player, ok := p.room.Game.RegisteredPlayers[p.id]
			if !ok {
				log.Println("Player not found stopping ping", p.id)
				return nil
			}
			player.Start = time.Now()
			message, err := NewSendPing(p.id)
			if err != nil {
				return fmt.Errorf(" %w", err)
			}
			if p.client.send != nil {
				p.client.deliver(message)
			}
		// Stop ping interval when client stops
		case <-p.client.stop:
			log.Println("Stop ping via channel", p.id)
			return nil
		case <-p.client.gone:
			return nil
		}
	}
}

// lastActivity reads the stored room, because the sqlite store never updates r.Game.
// It returns false when this room is no longer the stored one.
func (r *room) lastActivity() (int64, bool) {
	current, storeError := store.getRoom(nil, r.Game.Room)
	if storeError.code == ROOM_NOT_FOUND {
		return 0, false
	}
	if storeError.code != "" {
		return r.Game.Tick, true
	}
	return current.Game.Tick, current.Hub == r.Hub
}

func (r *room) gameTimeout() error {
	ticker := time.NewTicker(60 * time.Second)
	defer ticker.Stop()

	for {
		select {
		case <-ticker.C:
			timeout := time.Duration(cfg.roomTimeoutSeconds) * time.Second
			timeoutAgo := time.Now().UTC().Add(-timeout).UnixMilli()
			tick, stored := r.lastActivity()
			if !stored {
				r.Hub.Stop()
				return nil
			}
			if tick > 0 && tick < timeoutAgo {
				log.Println("clearing room, no activity for", cfg.roomTimeoutSeconds, "seconds:", r.Game.Room)
				message, err := NewSendQuit()
				if err != nil {
					return fmt.Errorf(" %w", err)
				}
				r.Hub.Broadcast(message)
				message, err = NewSendError(GameError{code: GAME_CLOSED})
				if err != nil {
					return fmt.Errorf(" %w", err)
				}
				r.Hub.Broadcast(message)
				store.deleteLogo(r.Game.Room)
				store.deleteTitleMusic(r.Game.Room)
				store.deleteRoom(r.Game.Room)
				r.Hub.Stop()
				return nil
			}
		// If host quits, remove loop
		case <-r.Hub.done:
			return nil
		}
	}
}

type RegisteredClient struct {
	id     string
	client *Client
	room   *room
}

type roomConnections struct {
	Hub *Hub
	mu  *sync.RWMutex
	// Get lag of each client
	registeredClients map[string]*RegisteredClient
}

func newRoomConnections() roomConnections {
	return roomConnections{
		mu:                &sync.RWMutex{},
		registeredClients: make(map[string]*RegisteredClient),
	}
}

// closed reports whether the host has ended the room.
func (r *roomConnections) closed() bool {
	return r.Hub != nil && r.Hub.stopped()
}

func (r *roomConnections) ensureMu() {
	if r.mu == nil {
		r.mu = &sync.RWMutex{}
	}
}

type room struct {
	Game         *game `json:"game"`
	HostPassword string
	// Assign to ws Hub when hosting room
	roomConnections
}
