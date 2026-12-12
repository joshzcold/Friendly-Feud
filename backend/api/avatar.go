package api

import (
	"math/rand"
	"slices"
)

type avatar struct {
	Emoji string `json:"emoji"`
	Color string `json:"color"`
}

// Keep in sync with src/lib/avatars.ts; TestAvatarListsMatchFrontend checks this.
var avatarEmojis = []string{
	// Faces
	"😀", "😁", "😂", "🤣", "😊", "😇", "😉", "😍", "🤩", "😘", "😋", "😜", "🤪", "🤑", "🤗", "🤔", "🤨", "😏", "🙄", "😬", "😴", "🤤", "😎", "🤓",
	// Characters
	"🤠", "🥳", "🧐", "🥺", "😭", "😱", "😤", "😡", "🤯", "🥶", "🥵", "🤢", "😈", "💀", "🤡", "👹", "👺", "👻", "👽", "👾", "🤖", "🎃", "🧙", "🧛",
	// Animals
	"🐶", "🐱", "🐭", "🐹", "🐰", "🦊", "🐻", "🐼", "🐨", "🐯", "🦁", "🐮", "🐷", "🐸", "🐵", "🐔", "🐧", "🐦", "🦆", "🦉", "🦇", "🐺", "🐴", "🦄",
	// Nature
	"🐝", "🐛", "🦋", "🐌", "🐞", "🐢", "🐍", "🦎", "🦖", "🦕", "🐙", "🦑", "🦀", "🐡", "🐠", "🐬", "🐳", "🦈", "🐊", "🦒", "🦓", "🦔", "🌵", "🌻",
	// Food
	"🍎", "🍊", "🍋", "🍌", "🍉", "🍇", "🍓", "🍒", "🍑", "🥑", "🌽", "🥕", "🍄", "🥨", "🧀", "🍔", "🍟", "🍕", "🌭", "🌮", "🍿", "🍩", "🍪", "🎂",
	// Fun
	"⚽", "🏀", "🏈", "⚾", "🎾", "🏐", "🎳", "🎯", "🎮", "🎲", "🎸", "🎺", "🥁", "🎨", "🎩", "👑", "💎", "🚀", "🚗", "🛸", "⭐", "🌈", "🔥", "⚡",
}

var avatarColors = []string{
	"red", "orange", "amber", "lime", "green", "teal",
	"sky", "blue", "indigo", "purple", "pink", "slate",
}

func randomAvatar() *avatar {
	return &avatar{
		Emoji: avatarEmojis[rand.Intn(len(avatarEmojis))],
		Color: avatarColors[rand.Intn(len(avatarColors))],
	}
}

func validAvatar(a *avatar) bool {
	return a != nil && slices.Contains(avatarEmojis, a.Emoji) && slices.Contains(avatarColors, a.Color)
}

// SetAvatar lets a player change their own avatar.
func SetAvatar(client *Client, event *Event) GameError {
	s := store
	room, storeError := s.getRoom(client, event.Room)
	if storeError.code != "" {
		return storeError
	}
	if !validAvatar(event.Avatar) {
		return GameError{code: PARSE_ERROR, message: "invalid avatar"}
	}

	room.ensureMu()
	room.mu.Lock()
	player, ok := room.Game.RegisteredPlayers[event.ID]
	if !ok {
		room.mu.Unlock()
		return GameError{code: PLAYER_NOT_FOUND}
	}
	playerClient, ok := room.registeredClients[event.ID]
	if !ok || playerClient.client != client {
		room.mu.Unlock()
		return GameError{code: FORBIDDEN}
	}
	player.Avatar = &avatar{Emoji: event.Avatar.Emoji, Color: event.Avatar.Color}
	message, err := NewSendData(room.Game)
	room.mu.Unlock()
	if err != nil {
		return GameError{code: SERVER_ERROR, message: err.Error()}
	}

	room.Hub.broadcast <- message
	s.writeRoom(room.Game.Room, room)
	return GameError{}
}
