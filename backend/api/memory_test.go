package api

import (
	"bytes"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gorilla/websocket"
	"gorm.io/gorm"
)

func finishes(t *testing.T, what string, do func()) {
	t.Helper()
	done := make(chan struct{})
	go func() {
		do()
		close(done)
	}()
	select {
	case <-done:
	case <-time.After(2 * time.Second):
		t.Fatal(what, "did not finish")
	}
}

func TestSQLiteEventsLeaveUploadsOnDisk(t *testing.T) {
	s := withSQLiteStore(t)
	room := InitalizeRoom(nil, "DISK")
	t.Cleanup(room.Hub.Stop)
	s.writeRoom("DISK", room)
	logo := []byte("a logo")
	music := []byte("some music")
	s.saveLogo("DISK", logo)
	s.db.Model(&Room{}).Where("room_code = ?", "DISK").Update("title_music", music)

	queries := []string{}
	s.db.Callback().Query().After("gorm:query").Register("test:queries", func(db *gorm.DB) {
		queries = append(queries, db.Statement.SQL.String())
	})
	found, gameError := s.getRoom(nil, "DISK")
	if gameError.code != "" || found.Game.Room != "DISK" {
		t.Fatalf("room not found: %q", gameError.code)
	}
	s.writeRoom("DISK", found)
	if len(queries) != 2 {
		t.Fatalf("expected 2 queries, got %q", queries)
	}
	for _, query := range queries {
		if strings.Contains(query, "*") || strings.Contains(query, "room_icon") || strings.Contains(query, "title_music") {
			t.Errorf("event reads uploads: %s", query)
		}
	}

	if got, gameError := s.loadLogo("DISK"); gameError.code != "" || !bytes.Equal(got, logo) {
		t.Errorf("logo was lost: %q %q", got, gameError.code)
	}
	if got, gameError := s.loadTitleMusic("DISK"); gameError.code != "" || !bytes.Equal(got, music) {
		t.Errorf("music was lost: %q %q", got, gameError.code)
	}
	if _, gameError := s.loadLogo("GONE"); gameError.code == "" {
		t.Error("found a logo for a missing room")
	}
}

func TestDisconnectedClientLeavesItsHub(t *testing.T) {
	hub := NewHub()
	hubEnded := make(chan struct{})
	go func() {
		hub.run()
		close(hubEnded)
	}()
	left := make(chan *Client)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		conn, err := upgrader.Upgrade(w, r, nil)
		if err != nil {
			return
		}
		client := newClient(conn)
		hub.Register(client)
		go client.writePump()
		client.readPump()
		left <- client
	}))
	defer server.Close()

	conn, _, err := websocket.DefaultDialer.Dial("ws"+strings.TrimPrefix(server.URL, "http"), nil)
	if err != nil {
		t.Fatal(err)
	}
	conn.Close()
	var client *Client
	select {
	case client = <-left:
	case <-time.After(2 * time.Second):
		t.Fatal("client did not disconnect")
	}

	hub.Stop()
	<-hubEnded
	if len(hub.clients) != 0 {
		t.Error("hub still holds the disconnected client")
	}
	finishes(t, "sending to a disconnected client", func() {
		for range cap(client.send) + 1 {
			client.deliver([]byte("late"))
		}
		client.halt()
	})
	room := InitalizeRoom(nil, "PING")
	t.Cleanup(room.Hub.Stop)
	player := &RegisteredClient{id: "player", client: client, room: &room}
	finishes(t, "ping of a disconnected player", func() { player.pingInterval() })
}

func TestRoomTimeoutFollowsStoredActivity(t *testing.T) {
	stores := map[string]func(*testing.T){
		"memory": func(t *testing.T) { withMemoryStore(t) },
		"sqlite": func(t *testing.T) { withSQLiteStore(t) },
	}
	for name, useStore := range stores {
		t.Run(name, func(t *testing.T) {
			useStore(t)
			room := NewGame("BUSY")
			room.Hub = NewHub()
			go room.Hub.run()
			t.Cleanup(room.Hub.Stop)
			room.Game.Tick = 1
			store.writeRoom("BUSY", room)

			setTick(nil, &Event{Room: "BUSY"})
			if tick, stored := room.lastActivity(); !stored || tick == 1 {
				t.Errorf("activity was missed: tick %d, stored %v", tick, stored)
			}
			store.deleteRoom("BUSY")
			if _, stored := room.lastActivity(); stored {
				t.Error("deleted room still counts as stored")
			}
		})
	}
}
