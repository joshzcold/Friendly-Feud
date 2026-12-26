package api

import (
	"path/filepath"
	"testing"
	"time"
)

func TestInitalizeRoomAllowsNilClientForAdminReattach(t *testing.T) {
	room := InitalizeRoom(nil, "TEST")
	defer room.Hub.Stop()

	select {
	case room.Hub.broadcast <- []byte("admin reattach smoke test"):
	case <-time.After(time.Second):
		t.Fatal("timed out broadcasting after nil-client room initialization")
	}
}

func TestHostRoomRejectsCreationWhenPaused(t *testing.T) {
	setRoomCreationPaused(true)
	t.Cleanup(func() {
		setRoomCreationPaused(false)
	})

	gameError := HostRoom(nil, &Event{})

	if gameError.code != ROOM_CREATION_PAUSED {
		t.Fatalf("expected paused room creation error, got %q", gameError.code)
	}
}

func TestHostQuitStopsGameTimeout(t *testing.T) {
	t.Setenv("GAME_STORE_SQLITE_PATH", filepath.Join(t.TempDir(), "famf.db"))
	sqliteStore, gameError := NewSQLiteStore()
	if gameError.code != "" {
		t.Fatalf("failed to create sqlite store: %s", gameError.message)
	}
	previousStore := store
	store = sqliteStore
	t.Cleanup(func() {
		store = previousStore
	})

	room := NewGame("QUIT")
	room.Hub = NewHub()
	go room.Hub.run()
	timeoutStopped := make(chan struct{})
	go func() {
		room.gameTimeout()
		close(timeoutStopped)
	}()
	store.writeRoom("QUIT", room)

	if gameError := Quit(nil, &Event{Room: "QUIT", Host: true}); gameError.code != "" {
		t.Fatalf("host failed to quit: %s", gameError.message)
	}

	select {
	case <-timeoutStopped:
	case <-time.After(time.Second):
		t.Fatal("gameTimeout still running after host quit")
	}
}

func TestStoppedHubDropsLateSends(t *testing.T) {
	hub := NewHub()
	go hub.run()
	hub.Stop()
	hub.Stop()

	finished := make(chan struct{})
	go func() {
		hub.Broadcast([]byte("late message"))
		hub.Register(&Client{})
		close(finished)
	}()

	select {
	case <-finished:
	case <-time.After(time.Second):
		t.Fatal("send to a stopped hub blocked")
	}
}
