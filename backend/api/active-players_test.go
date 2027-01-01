package api

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gorilla/websocket"
)

func waitForActivePlayers(t *testing.T, want int) {
	t.Helper()
	deadline := time.Now().Add(2 * time.Second)
	for ActivePlayerCount() != want {
		if time.Now().After(deadline) {
			t.Fatalf("expected %d active players, got %d", want, ActivePlayerCount())
		}
		time.Sleep(5 * time.Millisecond)
	}
}

func TestActivePlayersFollowsConnections(t *testing.T) {
	activePlayers.Clear()
	memoryStore := withMemoryStore(t)
	room := InitalizeRoom(nil, "ABCD")
	memoryStore.writeRoom("ABCD", room)
	server := httptest.NewServer(http.HandlerFunc(ServeWs))
	t.Cleanup(func() {
		room.Hub.Stop()
		server.Close()
	})

	connect := func(event map[string]string) (*websocket.Conn, string) {
		t.Helper()
		conn, _, err := websocket.DefaultDialer.Dial("ws"+strings.TrimPrefix(server.URL, "http"), nil)
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { conn.Close() })
		if err := conn.WriteJSON(event); err != nil {
			t.Fatal(err)
		}
		var reply struct {
			ID string `json:"id"`
		}
		conn.SetReadDeadline(time.Now().Add(2 * time.Second))
		if err := conn.ReadJSON(&reply); err != nil {
			t.Fatal(err)
		}
		return conn, reply.ID
	}
	join := map[string]string{"action": "join_room", "room": "ABCD", "name": "Player"}

	first, firstID := connect(join)
	second, secondID := connect(join)
	waitForActivePlayers(t, 2)

	if err := second.WriteJSON(map[string]string{"action": "quit", "room": "ABCD", "id": secondID}); err != nil {
		t.Fatal(err)
	}
	waitForActivePlayers(t, 1)

	// A second connection for the same player replaces the first
	back, _ := connect(map[string]string{"action": "get_back_in", "session": "ABCD:" + firstID})
	waitForActivePlayers(t, 1)

	first.Close()
	back.Close()
	waitForActivePlayers(t, 0)
}
