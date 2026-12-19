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
