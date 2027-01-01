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
			if !p.startPing() {
				log.Println("Player not found stopping ping", p.id)
				return nil
			}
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

// startPing notes the time of a ping, or returns false when the player has left the room.
func (p *RegisteredClient) startPing() bool {
	defer lockRoom(nil, p.room.Game.Room)()
	current, storeError := store.getRoom(nil, p.room.Game.Room)
	if storeError.code == ROOM_NOT_FOUND {
		return false
	}
	if storeError.code == "" && current.Game.RegisteredPlayers[p.id] == nil {
		return false
	}
	p.pinged = time.Now()
	return true
}

// lastActivity reads the stored room, because the sqlite store never updates r.Game.
// It returns false when this room is no longer the stored one.
func (r *room) lastActivity() (int64, bool) {
	defer lockRoom(nil, r.Game.Room)()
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
	// When the last ping was sent, and how many milliseconds recent ones took to come back.
	pinged    time.Time
	latencies []int64
}

// latency is the average of the recent pings.
func (p *RegisteredClient) latency() time.Duration {
	if p == nil || len(p.latencies) == 0 {
		return 0
	}
	var total int64
	for _, latency := range p.latencies {
		total += latency
	}
	return time.Duration(total/int64(len(p.latencies))) * time.Millisecond
}

type roomConnections struct {
	Hub *Hub
	mu  *sync.RWMutex
	// Held for a whole event, see lockRoom
	events *sync.Mutex
	// Get lag of each client
	registeredClients map[string]*RegisteredClient
}

func newRoomConnections() roomConnections {
	return roomConnections{
		mu:                &sync.RWMutex{},
		events:            &sync.Mutex{},
		registeredClients: make(map[string]*RegisteredClient),
	}
}

// lockRoom makes the events of a room take turns, and returns the function that ends the turn.
// Every event loads the room, changes it and stores it again, so without this they undo each other's changes.
func lockRoom(client *Client, code string) func() {
	if code == "" {
		return func() {}
	}
	room, storeError := store.getRoom(client, code)
	if storeError.code != "" {
		return func() {}
	}
	room.events.Lock()
	return room.events.Unlock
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
