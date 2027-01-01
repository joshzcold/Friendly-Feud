package api

import (
	"fmt"
	"strings"
	"sync"
	"testing"
	"time"
)

// Without a timeout, the sweep that starts with the sqlite store deletes the rooms of a test.
func init() { cfg.roomTimeoutSeconds = 3600 }

func TestSweepKeepsActiveRoomsInEveryTimeZone(t *testing.T) {
	local := time.Local
	time.Local = time.FixedZone("west", -7*60*60)
	t.Cleanup(func() { time.Local = local })
	s := withSQLiteStore(t)
	room := InitalizeRoom(nil, "WEST")
	t.Cleanup(room.Hub.Stop)
	s.writeRoom("WEST", room)
	s.deleteStaleRooms()
	if !HasRoom("WEST") {
		t.Fatal("a room in use was swept")
	}
}

func inEveryStore(t *testing.T, test func(t *testing.T, room room)) {
	stores := map[string]func(*testing.T){
		"memory": func(t *testing.T) { withMemoryStore(t) },
		"sqlite": func(t *testing.T) { withSQLiteStore(t) },
	}
	for name, useStore := range stores {
		t.Run(name, func(t *testing.T) {
			useStore(t)
			room := InitalizeRoom(nil, "TURN")
			t.Cleanup(room.Hub.Stop)
			room.HostPassword = "secret"
			store.writeRoom("TURN", room)
			test(t, room)
		})
	}
}

func sendEvent(t *testing.T, client *Client, format string, args ...any) {
	t.Helper()
	if gameError := EventPipe(client, fmt.Appendf(nil, format, args...)); gameError.code != "" {
		t.Errorf("%s: %q %s", fmt.Sprintf(format, args...), gameError.code, gameError.message)
	}
}

func storedGame(t *testing.T) *game {
	t.Helper()
	room, gameError := store.getRoom(nil, "TURN")
	if gameError.code != "" {
		t.Fatalf("room not found: %q", gameError.code)
	}
	return room.Game
}

// Events that undo each other lose players. In the memory store they could also crash the server.
func TestSimultaneousEventsAreAllKept(t *testing.T) {
	inEveryStore(t, func(t *testing.T, room room) {
		const players = 20
		var wait sync.WaitGroup
		for i := range players {
			wait.Add(3)
			go func() {
				defer wait.Done()
				sendEvent(t, newClient(nil), `{"action":"join_room","room":"TURN","name":"P%d"}`, i)
			}()
			go func() {
				defer wait.Done()
				sendEvent(t, newClient(nil), `{"action":"data","room":"TURN","hostPassword":"secret","data":{"title_text":"Hi","registeredPlayers":{}}}`)
			}()
			go func() {
				defer wait.Done()
				sendEvent(t, newClient(nil), `{"action":"game_window","session":"TURN:window:0"}`)
				if _, gameError := AdminListRooms(); gameError.code != "" {
					t.Errorf("admin list: %q", gameError.code)
				}
			}()
		}
		wait.Wait()
		if got := storedGame(t); len(got.RegisteredPlayers) != players || got.TitleText != "Hi" {
			t.Fatalf("kept %d of %d players, title %q", len(got.RegisteredPlayers), players, got.TitleText)
		}
	})
}

func TestSpectatorsStaySpectators(t *testing.T) {
	inEveryStore(t, func(t *testing.T, room room) {
		client := newClient(nil)
		id := registerPlayer(&room, "Watcher", client)
		store.writeRoom("TURN", room)
		sendEvent(t, client, `{"action":"registerspectator","room":"TURN","id":"%s"}`, id)
		if got := storedGame(t); len(got.RegisteredPlayers) != 0 {
			t.Fatalf("spectator came back as a player: %+v", got.RegisteredPlayers)
		}
	})
}

func TestBuzzOrderAllowsForSlowConnections(t *testing.T) {
	inEveryStore(t, func(t *testing.T, room room) {
		fast, slow := newClient(nil), newClient(nil)
		fastID, slowID := registerPlayer(&room, "Fast", fast), registerPlayer(&room, "Slow", slow)
		store.writeRoom("TURN", room)
		room.registeredClients[slowID].pinged = time.Now().Add(-5 * time.Second)
		sendEvent(t, slow, `{"action":"pong","room":"TURN","id":"%s"}`, slowID)
		if latency := room.registeredClients[slowID].latency(); latency < 5*time.Second || latency > 6*time.Second {
			t.Fatalf("expected a latency of about 5s, got %v", latency)
		}

		sendEvent(t, fast, `{"action":"buzz","room":"TURN","id":"%s"}`, fastID)
		sendEvent(t, slow, `{"action":"buzz","room":"TURN","id":"%s"}`, slowID)
		got := storedGame(t).Buzzed
		if len(got) != 2 || got[0].ID != slowID || got[1].ID != fastID {
			t.Fatalf("expected the slow connection first and the fast one second, got %+v", got)
		}
	})
}

func TestHostLearnsWhichChangeWasApplied(t *testing.T) {
	inEveryStore(t, func(t *testing.T, room room) {
		host := newClient(nil)
		room.Hub.Register(host)
		sendEvent(t, host, `{"action":"data","room":"TURN","hostPassword":"secret","change":"c1","data":{"title":true}}`)
		for {
			select {
			case message := <-host.send:
				if strings.Contains(string(message), `"change":"c1"`) {
					return
				}
			case <-time.After(2 * time.Second):
				t.Fatal("the answer did not name the change")
			}
		}
	})
}
