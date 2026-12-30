package api

import (
	"testing"
	"time"
)

// A zero timeout would let the store's startup sweep delete rooms mid-test.
func init() {
	SetConfig(3600)
}

func TestSQLiteRemovedRoomsLeaveCurrentRooms(t *testing.T) {
	removals := map[string]func(*testing.T, *SQLiteStore){
		"delete": func(t *testing.T, s *SQLiteStore) {
			if gameError := s.deleteRoom("AAAA"); gameError.code != "" {
				t.Fatalf("failed to delete room: %s", gameError.message)
			}
		},
		"sweep": func(t *testing.T, s *SQLiteStore) {
			stale := time.Now().UTC().Add(-2 * time.Hour)
			s.db.Model(&Room{}).Where("room_code = ?", "AAAA").UpdateColumn("updated_at", stale)
			s.deleteStaleRooms()
		},
	}
	for name, remove := range removals {
		t.Run(name, func(t *testing.T) {
			s := withSQLiteStore(t)
			for _, code := range []string{"AAAA", "BBBB"} {
				room := InitalizeRoom(nil, code)
				t.Cleanup(room.Hub.Stop)
				s.writeRoom(code, room)
			}

			remove(t, s)

			if codes := s.currentRooms(); len(codes) != 1 || codes[0] != "BBBB" {
				t.Fatalf("expected only BBBB to remain, got %v", codes)
			}
		})
	}
}

func TestAdminActionsSkipMissingRooms(t *testing.T) {
	s := withSQLiteStore(t)
	for _, code := range []string{"AAAA", "BBBB"} {
		room := InitalizeRoom(nil, code)
		t.Cleanup(room.Hub.Stop)
		s.writeRoom(code, room)
	}
	s.db.Unscoped().Where("room_code = ?", "AAAA").Delete(&Room{})

	rooms, gameError := AdminListRooms()
	if gameError.code != "" || len(rooms) != 1 || rooms[0].RoomCode != "BBBB" {
		t.Fatalf("expected only BBBB, got %v (error %q)", rooms, gameError.code)
	}
	if sent, gameError := AdminReconnectRooms(); gameError.code != "" || sent != 1 {
		t.Fatalf("expected 1 room updated, got %d (error %q)", sent, gameError.code)
	}
	if ended, gameError := AdminEndAllRooms(); gameError.code != "" || ended != 1 {
		t.Fatalf("expected 1 room ended, got %d (error %q)", ended, gameError.code)
	}
}
