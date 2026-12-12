package api

import (
	"fmt"
	"os"
	"regexp"
	"slices"
	"sync"
	"testing"
)

func newAvatarTestRoom(t *testing.T) (*MemoryStore, *Client, string) {
	t.Helper()
	memoryStore := withMemoryStore(t)
	room := InitalizeRoom(nil, "AVTR")
	t.Cleanup(func() {
		close(room.cleanup)
		room.Hub.stop <- true
	})
	playerClient := &Client{send: make(chan []byte, 8), stop: make(chan bool, 1)}
	playerID := registerPlayer(&room, "Player", playerClient)
	memoryStore.writeRoom("AVTR", room)
	return memoryStore, playerClient, playerID
}

func TestRegisterPlayerAssignsValidAvatar(t *testing.T) {
	room := NewGame("ABCD")
	id := registerPlayer(&room, "Player", &Client{})
	if !validAvatar(room.Game.RegisteredPlayers[id].Avatar) {
		t.Fatalf("expected a valid default avatar, got %+v", room.Game.RegisteredPlayers[id].Avatar)
	}
}

func TestSetAvatar(t *testing.T) {
	memoryStore, playerClient, playerID := newAvatarTestRoom(t)
	otherClient := &Client{send: make(chan []byte, 8), stop: make(chan bool, 1)}

	tests := []struct {
		name     string
		client   *Client
		id       string
		avatar   *avatar
		wantCode ErrorCode
	}{
		{"own avatar", playerClient, playerID, &avatar{Emoji: "🦊", Color: "teal"}, ""},
		{"missing avatar", playerClient, playerID, nil, PARSE_ERROR},
		{"unknown emoji", playerClient, playerID, &avatar{Emoji: "<b>", Color: "teal"}, PARSE_ERROR},
		{"unknown color", playerClient, playerID, &avatar{Emoji: "🦊", Color: "#fff"}, PARSE_ERROR},
		{"unknown player", playerClient, "nope", &avatar{Emoji: "🦊", Color: "teal"}, PLAYER_NOT_FOUND},
		{"other client", otherClient, playerID, &avatar{Emoji: "🐼", Color: "red"}, FORBIDDEN},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			gameError := SetAvatar(tc.client, &Event{Room: "AVTR", ID: tc.id, Avatar: tc.avatar})
			if gameError.code != tc.wantCode {
				t.Fatalf("expected code %q, got %q", tc.wantCode, gameError.code)
			}
		})
	}

	room, _ := memoryStore.getRoom(nil, "AVTR")
	got := room.Game.RegisteredPlayers[playerID].Avatar
	if got.Emoji != "🦊" || got.Color != "teal" {
		t.Fatalf("expected avatar to stay 🦊/teal, got %+v", got)
	}
}

func TestMergeGameKeepsPlayerAvatars(t *testing.T) {
	current := &game{RegisteredPlayers: map[string]*registeredPlayer{
		"p1": {Name: "Player", Avatar: &avatar{Emoji: "🚀", Color: "sky"}},
	}}
	incoming := &game{RegisteredPlayers: map[string]*registeredPlayer{
		"p1": {Name: "Player", Hidden: true, Avatar: &avatar{Emoji: "😀", Color: "red"}},
	}}

	mergeGame(current, incoming)

	player := current.RegisteredPlayers["p1"]
	if !player.Hidden {
		t.Fatal("expected admin changes to apply")
	}
	if player.Avatar.Emoji != "🚀" || player.Avatar.Color != "sky" {
		t.Fatalf("expected server avatar to be kept, got %+v", player.Avatar)
	}
}

func TestAvatarListsMatchFrontend(t *testing.T) {
	source, err := os.ReadFile("../../src/lib/avatars.ts")
	if err != nil {
		t.Skip("frontend source not available:", err)
	}
	var emojis []string
	for _, list := range regexp.MustCompile(`emojis: \[([^\]]*)\]`).FindAllSubmatch(source, -1) {
		for _, quoted := range regexp.MustCompile(`"([^"]+)"`).FindAllSubmatch(list[1], -1) {
			emojis = append(emojis, string(quoted[1]))
		}
	}
	if !slices.Equal(emojis, avatarEmojis) {
		t.Fatalf("emoji lists differ:\nfrontend: %v\nbackend:  %v", emojis, avatarEmojis)
	}

	var colors []string
	colorBlock := regexp.MustCompile(`(?s)AVATAR_COLORS[^{]*\{(.*?)\}`).FindSubmatch(source)
	for _, key := range regexp.MustCompile(`(?m)^\s*(\w+):`).FindAllSubmatch(colorBlock[1], -1) {
		colors = append(colors, string(key[1]))
	}
	if !slices.Equal(colors, avatarColors) {
		t.Fatalf("color lists differ:\nfrontend: %v\nbackend:  %v", colors, avatarColors)
	}
}

func TestMergeGameIgnoresNilPlayers(t *testing.T) {
	current := &game{RegisteredPlayers: map[string]*registeredPlayer{}}

	mergeGame(current, &game{RegisteredPlayers: map[string]*registeredPlayer{"x": nil}})
	if _, ok := current.RegisteredPlayers["x"]; ok {
		t.Fatal("expected nil player entry to be dropped")
	}

	// Previously this dereferenced the stored nil entry and crashed the server.
	mergeGame(current, &game{RegisteredPlayers: map[string]*registeredPlayer{"x": {Name: "X"}}})
	if current.RegisteredPlayers["x"] == nil || current.RegisteredPlayers["x"].Name != "X" {
		t.Fatalf("expected player x to be stored, got %+v", current.RegisteredPlayers["x"])
	}
}

func TestMergeGameValidatesAvatarsOfUnknownPlayers(t *testing.T) {
	current := &game{RegisteredPlayers: map[string]*registeredPlayer{}}
	mergeGame(current, &game{RegisteredPlayers: map[string]*registeredPlayer{
		"bad":  {Name: "Bad", Avatar: &avatar{Emoji: "anything", Color: "#000"}},
		"none": {Name: "None"},
		"good": {Name: "Good", Avatar: &avatar{Emoji: "🦊", Color: "teal"}},
	}})

	for id, player := range current.RegisteredPlayers {
		if !validAvatar(player.Avatar) {
			t.Fatalf("player %s kept an invalid avatar %+v", id, player.Avatar)
		}
	}
	if got := current.RegisteredPlayers["good"].Avatar; got.Emoji != "🦊" || got.Color != "teal" {
		t.Fatalf("expected a valid avatar to be kept, got %+v", got)
	}
}

// Run with -race: host updates must not touch the players map while players join.
func TestNewDataConcurrentWithJoins(t *testing.T) {
	memoryStore, _, playerID := newAvatarTestRoom(t)
	room, _ := memoryStore.getRoom(nil, "AVTR")
	host := &Client{send: make(chan []byte, 256), stop: make(chan bool, 1)}

	var wg sync.WaitGroup
	for i := 0; i < 50; i++ {
		wg.Add(1)
		go func(index int) {
			defer wg.Done()
			registerPlayer(&room, fmt.Sprintf("Joiner %d", index), &Client{})
		}(i)
	}
	for i := 0; i < 50; i++ {
		data := map[string]any{"registeredPlayers": map[string]any{playerID: map[string]any{"name": "Player"}}}
		NewData(host, &Event{Room: "AVTR", Data: data})
	}
	wg.Wait()
}
