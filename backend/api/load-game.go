package api

import (
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"os"
	"path/filepath"
)

const gamesDir = "games"

// readGameFile reads a bundled game such as "games/en/normal/1.json".
// os.Root rejects any path that leaves the games directory.
func readGameFile(path string) ([]byte, error) {
	relativePath, err := filepath.Rel(gamesDir, path)
	if err != nil {
		return nil, err
	}
	root, err := os.OpenRoot(gamesDir)
	if err != nil {
		return nil, err
	}
	defer root.Close()
	return root.ReadFile(relativePath)
}

// addGameKeys Add state data to a loaded game
func addGameKeys(game *game) error {
	if len(game.Rounds) == 0 {
		return errors.New(string(PARSE_ERROR))
	}
	game.PointTracker = []int{}
	for _, round := range game.Rounds {
		if len(round.Answers) == 0 {
			return errors.New(string(PARSE_ERROR))
		}
		game.PointTracker = append(game.PointTracker, 0)
	}
	return nil
}

func LoadGame(client *Client, event *Event) GameError {
	s := store
	room, storeError := s.getRoom(client, event.Room)
	if storeError.code != "" {
		return storeError
	}
	gameBytes, err := json.Marshal(event.Data)
	loadedGame := game{}
	if event.File != "" {
		gameBytes, err = readGameFile(event.File)
		if err != nil {
			log.Println("Failed to load game file", err)
			return GameError{code: SERVER_ERROR, message: "game file not found"}
		}
	}
	if err != nil {
		return GameError{code: SERVER_ERROR, message: fmt.Sprint(err)}
	}
	json.Unmarshal(gameBytes, &loadedGame)
	room.Game.FinalRound = loadedGame.FinalRound
	room.Game.FinalRound2 = loadedGame.FinalRound
	room.Game.FinalRoundTimers = loadedGame.FinalRoundTimers
	room.Game.FinalMultiply = 1
	room.Game.FinalPointsGiven = []bool{false, false}
	room.Game.Rounds = loadedGame.Rounds

	err = addGameKeys(room.Game)
	if err != nil {
		return GameError{code: SERVER_ERROR, message: fmt.Sprint(err)}
	}
	message, err := NewSendData(room.Game)
	if err != nil {
		return GameError{code: SERVER_ERROR, message: fmt.Sprint(err)}
	}
	room.Hub.Broadcast(message)
	s.writeRoom(event.Room, room)
	return GameError{}
}
