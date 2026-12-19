package api

import "testing"

func TestMergeGameKeepsFinalRoundPointsGiven(t *testing.T) {
	current := &game{}
	incoming := &game{FinalPointsGiven: []bool{true, false}}

	mergeGame(current, incoming)

	if len(current.FinalPointsGiven) != 2 || !current.FinalPointsGiven[0] || current.FinalPointsGiven[1] {
		t.Fatalf("expected points given [true false], got %v", current.FinalPointsGiven)
	}
}

func TestLoadGameResetsFinalRoundPointsGiven(t *testing.T) {
	memoryStore := withMemoryStore(t)
	room := InitalizeRoom(nil, "FINL")
	t.Cleanup(func() {
		close(room.cleanup)
		room.Hub.stop <- true
	})
	room.Game.FinalPointsGiven = []bool{true, true}
	memoryStore.writeRoom("FINL", room)

	loaded := map[string]any{
		"rounds": []map[string]any{{
			"question": "Question",
			"answers":  []map[string]any{{"ans": "Answer", "pnt": 10}},
		}},
	}
	if gameError := LoadGame(nil, &Event{Room: "FINL", Data: loaded}); gameError.code != "" {
		t.Fatalf("LoadGame failed: %v", gameError)
	}

	got, _ := memoryStore.getRoom(nil, "FINL")
	if len(got.Game.FinalPointsGiven) != 2 || got.Game.FinalPointsGiven[0] || got.Game.FinalPointsGiven[1] {
		t.Fatalf("expected points given to reset to [false false], got %v", got.Game.FinalPointsGiven)
	}
}
