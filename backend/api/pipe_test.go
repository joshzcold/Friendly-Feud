package api

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func newSecuredRoom(t *testing.T) (room, *Client) {
	t.Helper()
	withMemoryStore(t)
	securedRoom := InitalizeRoom(nil, "SAFE")
	t.Cleanup(securedRoom.Hub.Stop)
	securedRoom.HostPassword = "secret"
	store.writeRoom("SAFE", securedRoom)
	client := &Client{send: make(chan []byte, 16), stop: make(chan bool, 1)}
	securedRoom.Hub.Register(client)
	return securedRoom, client
}

func TestEventPipeRejectsNullEvent(t *testing.T) {
	if gameError := EventPipe(nil, []byte("null")); gameError.code != PARSE_ERROR {
		t.Fatalf("expected parse error, got %q", gameError.code)
	}
}

func TestHostActionsRequirePassword(t *testing.T) {
	for _, message := range []string{
		`{"action":"data","room":"SAFE","data":{}}`,
		`{"action":"quit","room":"SAFE","host":true}`,
		`{"action":"quit","room":"SAFE","host":true,"hostPassword":"wrong"}`,
	} {
		_, client := newSecuredRoom(t)
		if gameError := EventPipe(client, []byte(message)); gameError.code != UNAUTHENTICATED {
			t.Errorf("%s: expected unauthenticated, got %q", message, gameError.code)
		}
		if _, gameError := store.getRoom(nil, "SAFE"); gameError.code != "" {
			t.Errorf("%s: room was closed", message)
		}
	}
}

func TestHostCanQuitWithPassword(t *testing.T) {
	_, client := newSecuredRoom(t)
	if gameError := EventPipe(client, []byte(`{"action":"quit","room":"SAFE","host":true,"hostPassword":"secret"}`)); gameError.code != "" {
		t.Fatalf("host failed to quit: %q", gameError.code)
	}
	if _, gameError := store.getRoom(nil, "SAFE"); gameError.code != ROOM_NOT_FOUND {
		t.Fatal("room still exists after the host quit")
	}
}

func TestIncompleteDataKeepsPlayerMap(t *testing.T) {
	_, client := newSecuredRoom(t)
	if gameError := EventPipe(client, []byte(`{"action":"data","room":"SAFE","data":{},"hostPassword":"secret"}`)); gameError.code != "" {
		t.Fatalf("data failed: %q", gameError.code)
	}
	if gameError := EventPipe(client, []byte(`{"action":"join_room","room":"SAFE","name":"Player"}`)); gameError.code != "" {
		t.Fatalf("join failed: %q", gameError.code)
	}
}

func TestUnknownEventHidesHostCredentials(t *testing.T) {
	_, client := newSecuredRoom(t)
	EventPipe(client, []byte(`{"action":"reveal","room":"SAFE","hostPassword":"secret","session":"SAFE:id:secret"}`))
	select {
	case message := <-client.send:
		if !strings.Contains(string(message), `"action":"reveal"`) || strings.Contains(string(message), "secret") {
			t.Fatalf("unexpected broadcast: %s", message)
		}
	case <-time.After(time.Second):
		t.Fatal("event was not broadcast")
	}
}

func TestReadGameFileStaysInGamesDirectory(t *testing.T) {
	t.Chdir(t.TempDir())
	os.MkdirAll(filepath.Join(gamesDir, "en"), 0o755)
	os.WriteFile(filepath.Join(gamesDir, "en", "1.json"), []byte("{}"), 0o644)
	os.WriteFile("private.json", []byte("{}"), 0o644)

	if _, err := readGameFile("games/en/1.json"); err != nil {
		t.Fatalf("failed to read bundled game: %v", err)
	}
	for _, path := range []string{"/dev/zero", "private.json", "games/../private.json", "../private.json"} {
		if _, err := readGameFile(path); err == nil {
			t.Errorf("read %q from outside the games directory", path)
		}
	}
}
