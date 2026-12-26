package api

import (
	"fmt"
	"log"
	"os"
	"path/filepath"
	"sync"
)

type MemoryStore struct {
	mu    sync.RWMutex
	rooms map[string]room
}

func NewMemoryStore() *MemoryStore {
	return &MemoryStore{
		rooms: make(map[string]room),
	}
}

func (m *MemoryStore) currentRooms() []string {
	m.mu.RLock()
	defer m.mu.RUnlock()
	keys := []string{}
	for k := range m.rooms {
		keys = append(keys, k)
	}
	return keys
}

func (m *MemoryStore) getRoom(client *Client, roomCode string) (room, GameError) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	foundGame, ok := m.rooms[roomCode]
	if ok {
		return foundGame, GameError{}
	}
	return room{}, GameError{code: ROOM_NOT_FOUND}
}

func (m *MemoryStore) writeRoom(roomCode string, room room) GameError {
	m.mu.Lock()
	defer m.mu.Unlock()
	// A late event must not bring back a room that was just closed.
	if room.closed() {
		return GameError{code: ROOM_NOT_FOUND}
	}
	room.ensureMu()
	m.rooms[roomCode] = room
	return GameError{}
}

func (m *MemoryStore) deleteRoom(roomCode string) GameError {
	m.mu.Lock()
	defer m.mu.Unlock()
	delete(m.rooms, roomCode)
	return GameError{}
}

func (m *MemoryStore) saveLogo(roomCode string, logo []byte) GameError {
	dirPath := filepath.Join(".", "public", "rooms", roomCode)
	err := VerifyLogo(logo)
	if err != nil {
		return GameError{code: SERVER_ERROR, message: fmt.Sprint(err)}
	}
	err = os.MkdirAll(dirPath, os.ModePerm)
	if err != nil {
		return GameError{code: SERVER_ERROR, message: fmt.Sprint(err)}
	}

	err = os.WriteFile(filepath.Join(dirPath, "logo"), logo, 0644)
	if err != nil {
		return GameError{code: SERVER_ERROR, message: fmt.Sprint(err)}
	}
	return GameError{}
}

func (m *MemoryStore) loadLogo(roomCode string) ([]byte, GameError) {
	log.Println("Trying to load logo from", "./public/rooms/", roomCode, "logo")
	logoPath := filepath.Join(".", "public", "rooms", roomCode, "logo")
	_, err := os.Stat(logoPath)
	if err != nil {
		return nil, GameError{code: SERVER_ERROR, message: fmt.Sprint(err)}
	}
	logo, err := os.ReadFile(logoPath)
	if err != nil {
		return nil, GameError{code: SERVER_ERROR, message: fmt.Sprint(err)}
	}
	return logo, GameError{}
}

func (m *MemoryStore) deleteLogo(roomCode string) GameError {
	logoPath := filepath.Join(".", "public", "rooms", roomCode, "logo")
	_, err := os.Stat(logoPath)
	if err != nil {
		return GameError{code: SERVER_ERROR, message: fmt.Sprint(err)}
	}
	err = os.Remove(logoPath)
	if err != nil {
		return GameError{code: SERVER_ERROR, message: fmt.Sprint(err)}
	}
	return GameError{}
}

func (m *MemoryStore) saveTitleMusic(roomCode string, audio []byte) GameError {
	dirPath := filepath.Join(".", "public", "rooms", roomCode)
	err := VerifyAudio(audio)
	if err != nil {
		if err.Error() == string(UNKNOWN_FILE_TYPE) {
			return GameError{code: UNKNOWN_FILE_TYPE}
		}
		return GameError{code: SERVER_ERROR, message: fmt.Sprint(err)}
	}
	err = os.MkdirAll(dirPath, os.ModePerm)
	if err != nil {
		return GameError{code: SERVER_ERROR, message: fmt.Sprint(err)}
	}

	err = os.WriteFile(filepath.Join(dirPath, "title-music.mp3"), audio, 0644)
	if err != nil {
		return GameError{code: SERVER_ERROR, message: fmt.Sprint(err)}
	}
	return GameError{}
}

func (m *MemoryStore) loadTitleMusic(roomCode string) ([]byte, GameError) {
	log.Println("Trying to load title music from", "./public/rooms/", roomCode, "title-music.mp3")
	titleMusicPath := filepath.Join(".", "public", "rooms", roomCode, "title-music.mp3")
	_, err := os.Stat(titleMusicPath)
	if err != nil {
		return nil, GameError{code: SERVER_ERROR, message: fmt.Sprint(err)}
	}
	titleMusic, err := os.ReadFile(titleMusicPath)
	if err != nil {
		return nil, GameError{code: SERVER_ERROR, message: fmt.Sprint(err)}
	}
	return titleMusic, GameError{}
}

func (m *MemoryStore) deleteTitleMusic(roomCode string) GameError {
	titleMusicPath := filepath.Join(".", "public", "rooms", roomCode, "title-music.mp3")
	_, err := os.Stat(titleMusicPath)
	if err != nil {
		return GameError{code: SERVER_ERROR, message: fmt.Sprint(err)}
	}
	err = os.Remove(titleMusicPath)
	if err != nil {
		return GameError{code: SERVER_ERROR, message: fmt.Sprint(err)}
	}
	return GameError{}
}

func (m *MemoryStore) isHealthy() error {
	if m.rooms == nil {
		return fmt.Errorf("memory store is not initialized")
	}
	return nil
}
