package api

import "sync"

// activePlayers holds the connected clients (*Client) that are in a game as a player.
// room.registeredClients can't be used: it keeps players who disconnected.
var activePlayers sync.Map

// ActivePlayerCount is the number of players connected to Friendly Feud rooms.
func ActivePlayerCount() int {
	count := 0
	activePlayers.Range(func(_, _ any) bool {
		count++
		return true
	})
	return count
}
