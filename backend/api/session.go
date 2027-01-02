package api

import (
	"fmt"
	"log"
	"slices"
	"strings"
)

func quitPlayer(room *room, client *Client, event *Event) error {
	room.ensureMu()
	room.mu.Lock()
	playerClient, ok := room.registeredClients[event.ID]
	if !ok {
		room.mu.Unlock()
		return fmt.Errorf("player not found")
	}

	hostClient, hostExists := room.registeredClients[room.Game.Host.ID]

	isHost := false
	if hostExists {
		isHost = hostClient.client == client
	}
	isPlayer := playerClient.client == client

	// Allow quitting if:
	// 1. Player is quitting themselves
	// 2. Client is the host
	// 3. No host exists (orphaned room)
	if !isPlayer && !isHost && hostExists {
		room.mu.Unlock()
		return fmt.Errorf("forbidden")
	}

	for idx, b := range room.Game.Buzzed {
		if b.ID == event.ID {
			// Remove from buzzed player list
			room.Game.Buzzed = append(room.Game.Buzzed[:idx], room.Game.Buzzed[idx+1:]...)
		}
	}

	delete(room.Game.RegisteredPlayers, event.ID)
	dataMessage, dataErr := NewSendData(room.Game)
	room.mu.Unlock()

	message, err := NewSendQuit()
	if err != nil {
		return fmt.Errorf(" %w", err)
	}
	if playerClient != nil {
		activePlayers.Delete(playerClient.client)
		playerClient.client.deliver(message)
		playerClient.client.halt()
	}
	if dataErr != nil {
		return fmt.Errorf(" %w", dataErr)
	}
	room.Hub.Broadcast(dataMessage)
	return nil
}

func quitHost(room *room, event *Event) GameError {
	s := store
	// Make everyone else quit
	message, err := NewSendQuit()
	if err != nil {
		return GameError{code: SERVER_ERROR, message: fmt.Sprint(err)}
	}
	room.Hub.Broadcast(message)

	message, err = NewSendError(GameError{code: HOST_QUIT})
	if err != nil {
		return GameError{code: SERVER_ERROR, message: fmt.Sprint(err)}
	}
	room.Hub.Broadcast(message)
	// Also ends the room timeout goroutine
	room.Hub.Stop()
	// Remove room
	s.deleteRoom(event.Room)
	s.deleteLogo(event.Room)
	s.deleteTitleMusic(event.Room)
	return GameError{}
}

// Quit clear sessions for user or host
func Quit(client *Client, event *Event) GameError {
	log.Println("user quit game", event.Room, event.ID, event.Host)
	s := store
	room, storeError := s.getRoom(client, event.Room)
	if storeError.code != "" {
		return storeError
	}
	if event.Host {
		if event.HostPassword != room.HostPassword {
			return GameError{code: UNAUTHENTICATED, message: "Unauthorized"}
		}
		return quitHost(&room, event)
	}
	err := quitPlayer(&room, client, event)
	s.writeRoom(room.Game.Room, room)
	if err != nil {
		if err.Error() == "forbidden" {
			return GameError{code: FORBIDDEN}
		}
		return GameError{code: SERVER_ERROR, message: fmt.Sprint(err)}
	}
	return GameError{}
}

func JoinRoom(client *Client, event *Event) GameError {
	s := store
	room, storeError := s.getRoom(client, event.Room)
	if storeError.code != "" {
		return storeError
	}
	playerID := registerPlayer(&room, event.Name, client)
	room.Hub.Register(client)
	message, err := NewSendJoinRoom(room.Game.Room, room.Game, playerID)
	if err != nil {
		return GameError{code: SERVER_ERROR, message: fmt.Sprint(err)}
	}
	client.deliver(message)
	s.writeRoom(event.Room, room)
	return GameError{}
}

func InitalizeRoom(client *Client, newRoomCode string) room {
	initRoom := NewGame(newRoomCode)
	initRoom.Hub = NewHub()
	go initRoom.Hub.run()
	go initRoom.gameTimeout()
	if client != nil {
		initRoom.Hub.Register(client)
	}
	return initRoom
}

// RoomCodeTaken reports codes of rooms elsewhere, because one join form serves both. It is set once at startup.
var RoomCodeTaken = func(string) bool { return false }

// HasRoom lets other room servers avoid the codes in use here.
func HasRoom(code string) bool {
	_, gameError := store.getRoom(nil, code)
	return gameError.code == ""
}

// HostRoom create new room and websocket hub
func HostRoom(client *Client, event *Event) GameError {
	if isRoomCreationPaused() {
		return GameError{code: ROOM_CREATION_PAUSED, message: "New room creation is paused"}
	}

	newRoomCode := roomCode()
	s := store
	currentRooms := s.currentRooms()
	for slices.Contains(currentRooms, newRoomCode) || RoomCodeTaken(newRoomCode) {
		newRoomCode = roomCode()
	}
	initRoom := InitalizeRoom(client, newRoomCode)
	hostID := registerHost(&initRoom, client)
	message, err := NewSendHostRoom(newRoomCode, initRoom.Game, hostID, initRoom.HostPassword)
	if err != nil {
		return GameError{code: SERVER_ERROR, message: fmt.Sprint(err)}
	}
	client.deliver(message)
	s.writeRoom(newRoomCode, initRoom)
	return GameError{}
}

func getBackInHost(client *Client, room room, roomCode string, playerID string, hostPassword string) GameError {
	room.Hub.Register(client)
	message, err := NewSendGetBackIn(roomCode, room.Game, playerID, registeredPlayer{}, true, hostPassword)
	if err != nil {
		return GameError{code: SERVER_ERROR, message: fmt.Sprint(err)}
	}
	client.deliver(message)
	return GameError{}
}

func getBackInPlayer(client *Client, room room, roomCode string, playerID string) GameError {
	room.ensureMu()
	room.mu.Lock()
	player, ok := room.Game.RegisteredPlayers[playerID]
	if !ok {
		room.mu.Unlock()
		return GameError{code: PLAYER_NOT_FOUND}
	}
	playerSnapshot := *player
	playerClient, ok := room.registeredClients[playerID]
	nextPlayerClient := &RegisteredClient{
		id:     playerID,
		client: client,
		room:   &room,
	}
	room.registeredClients[playerID] = nextPlayerClient
	if ok {
		activePlayers.Delete(playerClient.client)
	}
	activePlayers.Store(client, true)
	message, err := NewSendGetBackIn(roomCode, room.Game, playerID, playerSnapshot, false, "")
	room.mu.Unlock()
	if err != nil {
		return GameError{code: SERVER_ERROR, message: fmt.Sprint(err)}
	}

	room.Hub.Register(client)
	client.deliver(message)

	if ok {
		nextPlayerClient.latencies = playerClient.latencies
		if playerClient.client.stop != nil {
			playerClient.client.halt()
		}
	}
	go nextPlayerClient.pingInterval()

	return GameError{}
}

func GetBackIn(client *Client, event *Event) GameError {
	session := strings.Split(event.Session, ":")
	if len(session) < 2 {
		return GameError{code: PARSE_ERROR}
	}
	hostPassword := ""
	roomCode, playerID := session[0], session[1]
	if len(session) == 3 {
		hostPassword = session[2]
	}
	s := store
	room, storeError := s.getRoom(client, roomCode)
	if storeError.code != "" {
		return storeError
	}
	if playerID == room.Game.Host.ID {
		return getBackInHost(client, room, roomCode, playerID, hostPassword)
	}
	return getBackInPlayer(client, room, roomCode, playerID)
}

func HostPasswordHandler(client *Client, event *Event, nextFunc ActionFunc) GameError {
	room, storeError := store.getRoom(client, event.Room)
	if storeError.code != "" {
		return storeError
	}

	if room.HostPassword == event.HostPassword {
		gameError := nextFunc(client, event)
		return gameError
	}
	return GameError{
		code:    UNAUTHENTICATED,
		message: "Unauthorized",
	}
}

func registerPlayer(room *room, playerName string, client *Client) string {
	playerID := playerID()
	room.ensureMu()
	room.mu.Lock()
	defer room.mu.Unlock()
	room.Game.RegisteredPlayers[playerID] = &registeredPlayer{
		Name:   playerName,
		Team:   nil,
		Avatar: randomAvatar(),
	}
	room.registeredClients[playerID] = &RegisteredClient{
		id:     playerID,
		client: client,
		room:   room,
	}
	activePlayers.Store(client, true)
	log.Println("Registered player in room: ", playerName, playerID, room.Game.Room)

	return playerID
}

// registerHost Set current player as host
func registerHost(room *room, client *Client) string {
	hostID := playerID()
	room.ensureMu()
	room.mu.Lock()
	defer room.mu.Unlock()
	room.Game.Host = host{
		ID: hostID,
	}

	room.registeredClients[hostID] = &RegisteredClient{
		id:     hostID,
		client: client,
		room:   room,
	}

	room.HostPassword = hostPassword()

	log.Println("Registered host in room: ", hostID, room.Game.Room)
	store.writeRoom(room.Game.Room, *room)
	return hostID
}
