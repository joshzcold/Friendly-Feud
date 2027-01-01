package api

import (
	"cmp"
	"fmt"
	"slices"
	"time"
)

func ClearBuzzers(client *Client, event *Event) GameError {
	s := store
	room, storeError := s.getRoom(client, event.Room)
	if storeError.code != "" {
		return storeError
	}
	room.Game.Buzzed = []buzzed{}
	message, err := NewSendData(room.Game)
	if err != nil {
		return GameError{code: SERVER_ERROR, message: fmt.Sprint(err)}
	}
	room.Hub.Broadcast(message)
	message, err = NewSendClearBuzzers()
	if err != nil {
		return GameError{code: SERVER_ERROR, message: fmt.Sprint(err)}
	}
	room.Hub.Broadcast(message)
	s.writeRoom(room.Game.Room, room)
	return GameError{}
}

func RegisterBuzzer(client *Client, event *Event) GameError {
	s := store
	room, storeError := s.getRoom(client, event.Room)
	if storeError.code != "" {
		return storeError
	}
	player, ok := room.Game.RegisteredPlayers[event.ID]
	if !ok {
		return GameError{code: PLAYER_NOT_FOUND}
	}
	clientPlayer, ok := room.registeredClients[event.ID]
	if !ok {
		return GameError{code: PLAYER_NOT_FOUND}
	}
	player.Team = event.Team
	clientPlayer.pinged = time.Now()
	message, err := NewSendPing(event.ID)
	if err != nil {
		return GameError{code: SERVER_ERROR, message: fmt.Sprint(err)}
	}
	client.deliver(message)
	message, err = NewSendRegistered(event.ID)
	if err != nil {
		return GameError{code: SERVER_ERROR, message: fmt.Sprint(err)}
	}
	client.deliver(message)
	message, err = NewSendData(room.Game)
	if err != nil {
		return GameError{code: SERVER_ERROR, message: fmt.Sprint(err)}
	}
	room.Hub.Broadcast(message)
	s.writeRoom(room.Game.Room, room)
	// Set up recurring ping loop to get player latency
	go clientPlayer.pingInterval()
	return GameError{}
}

func RegisterBuzzerScreen(client *Client, event *Event) GameError {
	s := store
	room, storeError := s.getRoom(client, event.Room)
	if storeError.code != "" {
		return storeError
	}

	if event.HostPassword != room.HostPassword {
		return GameError{code: UNAUTHENTICATED, message: "Unauthorized"}
	}
	message, err := NewSendRegisteredBuzzerScreen()
	if err != nil {
		return GameError{code: SERVER_ERROR, message: fmt.Sprint(err)}
	}
	client.deliver(message)

	message, err = NewSendData(room.Game)
	if err != nil {
		return GameError{code: SERVER_ERROR, message: fmt.Sprint(err)}
	}
	client.deliver(message)
	return GameError{}
}

func BuzzerScreenBuzz(client *Client, event *Event) GameError {
	s := store
	room, storeError := s.getRoom(client, event.Room)
	if storeError.code != "" {
		return storeError
	}
	if event.HostPassword != room.HostPassword {
		return GameError{code: UNAUTHENTICATED, message: "Unauthorized"}
	}

	// Accept only the first buzz per team (host buzzers). If a player from that team
	// or a host buzz for that team already exists in this round, ignore
	alreadyBuzzedForTeam := false
	for _, bz := range room.Game.Buzzed {
		if bz.Team != nil && event.Team != nil && *bz.Team == *event.Team {
			alreadyBuzzedForTeam = true
			break
		}
		if bz.ID != "" {
			player, ok := room.Game.RegisteredPlayers[bz.ID]
			if ok && player.Team != nil && event.Team != nil && *player.Team == *event.Team {
				alreadyBuzzedForTeam = true
				break
			}
		}
	}
	if !alreadyBuzzedForTeam {
		room.Game.Buzzed = append(room.Game.Buzzed, buzzed{
			Time: event.received.UTC().UnixMilli(),
			Team: event.Team,
		})
	}
	message, err := NewSendBuzzed()
	if err != nil {
		return GameError{code: SERVER_ERROR, message: fmt.Sprint(err)}
	}
	room.Hub.Broadcast(message)
	message, err = NewSendData(room.Game)
	if err != nil {
		return GameError{code: SERVER_ERROR, message: fmt.Sprint(err)}
	}
	room.Hub.Broadcast(message)
	s.writeRoom(event.Room, room)
	return GameError{}
}

func Buzz(client *Client, event *Event) GameError {
	s := store
	room, storeError := s.getRoom(client, event.Room)
	if storeError.code != "" {
		return storeError
	}
	if _, ok := room.Game.RegisteredPlayers[event.ID]; !ok {
		return GameError{code: PLAYER_NOT_FOUND}
	}
	latency := room.registeredClients[event.ID].latency()
	latencyTime := event.received.UTC().Add(-latency).UnixMilli()
	room.Game.Buzzed = append(room.Game.Buzzed, buzzed{ID: event.ID, Time: latencyTime})
	// A slower connection can still have been the faster finger.
	slices.SortStableFunc(room.Game.Buzzed, func(a, b buzzed) int { return cmp.Compare(a.Time, b.Time) })
	message, err := NewSendBuzzed()
	if err != nil {
		return GameError{code: SERVER_ERROR, message: fmt.Sprint(err)}
	}
	client.deliver(message)
	message, err = NewSendData(room.Game)
	if err != nil {
		return GameError{code: SERVER_ERROR, message: fmt.Sprint(err)}
	}
	room.Hub.Broadcast(message)
	s.writeRoom(event.Room, room)
	return GameError{}
}

func RegisterSpectator(client *Client, event *Event) GameError {
	s := store
	room, storeError := s.getRoom(client, event.Room)
	if storeError.code != "" {
		return storeError
	}
	delete(room.Game.RegisteredPlayers, event.ID)
	s.writeRoom(event.Room, room)
	message, err := NewSendData(room.Game)
	if err != nil {
		return GameError{code: SERVER_ERROR, message: fmt.Sprint(err)}
	}
	room.Hub.Register(client)
	room.Hub.Broadcast(message)
	return GameError{}
}
