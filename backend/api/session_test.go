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

func withSQLiteStore(t *testing.T) *SQLiteStore {
	t.Helper()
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
	return sqliteStore
}

func TestLateWriteDoesNotReviveClosedRoom(t *testing.T) {
	stores := map[string]func(*testing.T){
		"memory": func(t *testing.T) { withMemoryStore(t) },
		"sqlite": func(t *testing.T) { withSQLiteStore(t) },
	}
	for name, useStore := range stores {
		t.Run(name, func(t *testing.T) {
			useStore(t)
			store.writeRoom("LATE", InitalizeRoom(nil, "LATE"))
			staleRoom, _ := store.getRoom(nil, "LATE")
			if gameError := Quit(nil, &Event{Room: "LATE", Host: true}); gameError.code != "" {
				t.Fatalf("host failed to quit: %s", gameError.message)
			}

			if gameError := store.writeRoom("LATE", staleRoom); gameError.code != ROOM_NOT_FOUND {
				t.Fatalf("expected late write to be refused, got %q", gameError.code)
			}
			if _, gameError := store.getRoom(nil, "LATE"); gameError.code != ROOM_NOT_FOUND {
				t.Fatal("late write revived a closed room")
			}
		})
	}
}

func TestHostQuitStopsGameTimeout(t *testing.T) {
	withSQLiteStore(t)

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

func TestHostRoomAvoidsCodesInUseElsewhere(t *testing.T) {
	withMemoryStore(t)
	refused := ""
	previous := RoomCodeTaken
	t.Cleanup(func() { RoomCodeTaken = previous })
	RoomCodeTaken = func(code string) bool {
		if refused == "" {
			refused = code
		}
		return code == refused
	}
	client := &Client{send: make(chan []byte, 16), stop: make(chan bool, 1)}
	if gameError := HostRoom(client, &Event{}); gameError.code != "" {
		t.Fatalf("host failed: %q", gameError.code)
	}
	codes := store.currentRooms()
	if len(codes) != 1 || refused == "" || codes[0] == refused || !HasRoom(codes[0]) || HasRoom(refused) {
		t.Fatalf("got codes %v after %q was refused", codes, refused)
	}
	room, _ := store.getRoom(nil, codes[0])
	room.Hub.Stop()
}

func TestDatabaseErrorDoesNotCreateARoom(t *testing.T) {
	sqliteStore := withSQLiteStore(t)
	db, err := sqliteStore.db.DB()
	if err != nil {
		t.Fatal(err)
	}
	db.Close()
	if _, gameError := store.getRoom(nil, "GONE"); gameError.code != SERVER_ERROR {
		t.Fatalf("expected a server error, got %q", gameError.code)
	}
	if HasRoom("GONE") || len(store.currentRooms()) != 0 {
		t.Fatal("a failed lookup should not count as a room")
	}
}
