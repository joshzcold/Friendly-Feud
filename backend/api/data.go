package api

import (
	"encoding/json"
	"fmt"
	"time"
)

func mergeGame(game *game, newData *game) {
	game.Round = newData.Round
	game.Rounds = newData.Rounds
	game.FinalRound = newData.FinalRound
	game.FinalRound2 = newData.FinalRound2
	game.FinalMultiply = newData.FinalMultiply
	game.FinalPointsGiven = newData.FinalPointsGiven
	game.HideFirstRound = newData.HideFirstRound
	game.IsFinalRound = newData.IsFinalRound
	game.IsFinalSecond = newData.IsFinalSecond
	game.PointTracker = newData.PointTracker
	game.Settings = newData.Settings
	game.Teams = newData.Teams
	game.Title = newData.Title
	game.TitleText = newData.TitleText
	// The host's list can be out of date, so only take the one thing that hosts change about players.
	for id, player := range newData.RegisteredPlayers {
		if existing := game.RegisteredPlayers[id]; existing != nil && player != nil {
			existing.Hidden = player.Hidden
		}
	}
}

func NewData(client *Client, event *Event) GameError {
	s := store
	room, storeError := s.getRoom(client, event.Room)
	if storeError.code != "" {
		return storeError
	}
	newData := game{}
	rawData, err := json.Marshal(event.Data)
	if err != nil {
		return GameError{code: SERVER_ERROR, message: fmt.Sprint(err)}
	}
	err = json.Unmarshal(rawData, &newData)
	if err != nil {
		return GameError{code: SERVER_ERROR, message: fmt.Sprint(err)}
	}

	room.ensureMu()
	room.mu.Lock()
	roundChanged := room.Game.Round != newData.Round || room.Game.Title != newData.Title
	mergeGame(room.Game, &newData)
	if roundChanged {
		room.Game.Buzzed = []buzzed{}
		room.Game.RoundStartTime = time.Now().UTC().UnixMilli()
	}
	room.mu.Unlock()

	if roundChanged {
		message, err := NewSendClearBuzzers()
		if err != nil {
			return GameError{code: SERVER_ERROR, message: fmt.Sprint(err)}
		}
		room.Hub.Broadcast(message)
	}
	room.mu.RLock()
	message, err := json.Marshal(sendData{Action: "data", Data: room.Game, Change: event.Change})
	room.mu.RUnlock()
	if err != nil {
		return GameError{code: SERVER_ERROR, message: fmt.Sprint(err)}
	}
	room.Hub.Broadcast(message)
	s.writeRoom(event.Room, room)
	return GameError{}
}

func SendUnknown(client *Client, event *Event) GameError {
	s := store
	room, storeError := s.getRoom(client, event.Room)
	if storeError.code != "" {
		return storeError
	}
	// Everyone in the room receives this, so leave out the host's credentials
	publicEvent := *event
	publicEvent.HostPassword = ""
	publicEvent.Session = ""
	message, err := json.Marshal(publicEvent)
	if err != nil {
		return GameError{code: SERVER_ERROR, message: fmt.Sprint(err)}
	}
	room.Hub.Broadcast(message)
	return GameError{}
}
