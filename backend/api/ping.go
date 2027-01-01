package api

import "strings"

func Pong(client *Client, event *Event) GameError {
	s := store
	room, storeError := s.getRoom(client, event.Room)
	if storeError.code != "" {
		return storeError
	}

	// Check if this is a spectator session (ends with :0)
	if strings.HasSuffix(event.Session, ":0") {
		return GameError{} // Silently accept pongs from spectators
	}

	if _, ok := room.Game.RegisteredPlayers[event.ID]; !ok {
		return GameError{code: PLAYER_NOT_FOUND}
	}
	player := room.registeredClients[event.ID]
	if player == nil || player.client != client || player.pinged.IsZero() {
		return GameError{}
	}
	player.latencies = append(player.latencies, event.received.Sub(player.pinged).Milliseconds())
	player.latencies = player.latencies[max(0, len(player.latencies)-5):]
	return GameError{}
}
