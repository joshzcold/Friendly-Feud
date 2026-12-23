package party

import (
	"encoding/json"
	"math/rand"
	"strings"
	"unicode"

	"golang.org/x/text/unicode/norm"
)

const wheelSolveBonus = 500

type wedge struct {
	Kind  string `json:"kind"`
	Value int    `json:"value"`
}

var wedges = []wedge{
	{"points", 100}, {"points", 450}, {"points", 250}, {"slip", 0},
	{"points", 150}, {"points", 600}, {"double", 0}, {"points", 300},
	{"points", 200}, {"spill", 0}, {"points", 500}, {"points", 350},
}

type puzzle struct {
	Hint   string `json:"hint"`
	Phrase string `json:"phrase"`
}

type wheel struct {
	puzzles []puzzle
	index   int
	phase   string // ready, spin, guess, solved, done
	turn    string
	opener  string
	bank    map[string]int
	used    map[rune]bool
	wedge   int
	spins   int
	double  bool
	winner  string
	event   string
}

// foldLetter maps a letter to its unaccented capital, or returns 0 for anything that is not A to Z.
func foldLetter(r rune) rune {
	for _, base := range norm.NFD.String(string(r)) {
		base = unicode.ToUpper(base)
		if base >= 'A' && base <= 'Z' {
			return base
		}
		return 0
	}
	return 0
}

func foldPhrase(s string) string {
	var b strings.Builder
	for _, r := range norm.NFC.String(s) {
		if f := foldLetter(r); f != 0 {
			b.WriteRune(f)
		} else if unicode.IsDigit(r) {
			b.WriteRune(r)
		}
	}
	return b.String()
}

func isVowel(r rune) bool { return strings.ContainsRune("AEIOU", r) }

func (w *wheel) Load(pack []byte) error {
	var data struct {
		Puzzles []puzzle `json:"puzzles"`
	}
	if json.Unmarshal(pack, &data) != nil || len(data.Puzzles) == 0 {
		return errBadPack
	}
	for i := range data.Puzzles {
		p := &data.Puzzles[i]
		p.Phrase = norm.NFC.String(strings.TrimSpace(p.Phrase))
		if !strings.ContainsFunc(p.Phrase, func(r rune) bool { return foldLetter(r) != 0 }) || len(p.Phrase) > 120 {
			return errBadPack
		}
	}
	*w = wheel{puzzles: data.Puzzles, index: -1, phase: "ready", bank: map[string]int{}, used: map[rune]bool{}}
	return nil
}

func (w *wheel) next(t *Table) error {
	if w.index+1 >= len(w.puzzles) {
		w.phase, w.turn = "done", ""
		t.cue("win")
		return nil
	}
	w.goTo(t, w.index+1)
	return nil
}

func (w *wheel) goTo(t *Table, round int) {
	w.index, w.phase, w.turn = round, "ready", ""
	w.winner, w.event, w.double = "", "", false
	w.bank, w.used = map[string]int{}, map[rune]bool{}
	if round != titleRound {
		w.turn = t.nextPlayer(w.opener)
		w.opener, w.phase = w.turn, "spin"
	}
}

func (w *wheel) pass(t *Table) {
	w.turn = t.nextPlayer(w.turn)
	w.phase, w.double = "spin", false
}

func (w *wheel) solve(t *Table) {
	t.addScore(w.turn, w.bank[w.turn]+wheelSolveBonus)
	w.winner, w.phase, w.event = w.turn, "solved", "solved"
	t.cue("win")
}

func (w *wheel) spin(t *Table, index int) {
	w.wedge = index
	w.spins++
	w.event = ""
	t.cue("spin")
	switch wedges[index].Kind {
	case "points":
		w.phase = "guess"
	case "double":
		w.double = true
		w.event = "double"
	case "slip":
		w.event = "slip"
		w.pass(t)
	case "spill":
		w.event = "spill"
		w.bank[w.turn] = 0
		w.pass(t)
	}
}

func (w *wheel) guess(t *Table, letter rune) {
	w.used[letter] = true
	hits, hidden := 0, 0
	for _, r := range w.puzzles[w.index].Phrase {
		f := foldLetter(r)
		if f == letter {
			hits++
		} else if f != 0 && !w.used[f] {
			hidden++
		}
	}
	if hits == 0 {
		w.event = "miss"
		t.cue("wrong")
		w.pass(t)
		return
	}
	points := wedges[w.wedge].Value * hits
	if isVowel(letter) {
		points /= 2
	}
	if w.double {
		points *= 2
	}
	w.bank[w.turn] += points
	w.double, w.phase, w.event = false, "spin", "hit"
	t.cue("right")
	if hidden == 0 {
		w.solve(t)
	}
}

func (w *wheel) Apply(t *Table, who Actor, move string, payload json.RawMessage) error {
	playing := w.phase == "spin" || w.phase == "guess"
	if who.Role == RoleHost {
		switch move {
		case "goto":
			round, err := decodeRound(payload, len(w.puzzles))
			if err != nil {
				return err
			}
			w.goTo(t, round)
			return nil
		case "next":
			if w.phase != "ready" && w.phase != "solved" {
				return errNotAllowed
			}
			return w.next(t)
		case "pass":
			if !playing {
				return errNotAllowed
			}
			w.event = ""
			w.pass(t)
			return nil
		case "reveal":
			if !playing {
				return errNotAllowed
			}
			w.phase, w.event, w.turn = "solved", "", ""
			return nil
		}
	}
	// The host can act for the current player, or alone when nobody has joined.
	if !playing || (who.Role != RoleHost && (who.Role != RolePlayer || who.ID != w.turn)) {
		return errNotAllowed
	}
	switch move {
	case "spin":
		if w.phase != "spin" {
			return errNotAllowed
		}
		w.spin(t, rand.Intn(len(wedges)))
		return nil
	case "letter":
		var in struct {
			Letter string `json:"letter"`
		}
		if w.phase != "guess" {
			return errNotAllowed
		}
		if err := decode(payload, &in); err != nil {
			return err
		}
		runes := []rune(in.Letter)
		if len(runes) != 1 || foldLetter(runes[0]) == 0 || w.used[foldLetter(runes[0])] {
			return errBadInput
		}
		w.guess(t, foldLetter(runes[0]))
		return nil
	case "solve":
		var in struct {
			Text string `json:"text"`
		}
		if err := decode(payload, &in); err != nil {
			return err
		}
		if foldPhrase(in.Text) == "" {
			return errBadInput
		}
		if foldPhrase(in.Text) == foldPhrase(w.puzzles[w.index].Phrase) {
			w.solve(t)
			return nil
		}
		w.event = "badsolve"
		t.cue("wrong")
		w.pass(t)
		return nil
	}
	return errNotAllowed
}

// PlayerJoined hands the turn to the first player when a puzzle was opened in an empty room.
func (w *wheel) PlayerJoined(_ *Table, id string) {
	if w.turn == "" && (w.phase == "spin" || w.phase == "guess") {
		w.turn, w.opener = id, id
	}
}

func (w *wheel) PlayerLeft(t *Table, id string) {
	delete(w.bank, id)
	if w.turn == id && (w.phase == "spin" || w.phase == "guess") {
		w.pass(t)
	}
}

type tile struct {
	Char   string `json:"char"`
	Hidden bool   `json:"hidden"`
}

func (w *wheel) View(_ *Table, who Actor) any {
	view := map[string]any{
		"phase": w.phase, "number": w.index + 1, "total": len(w.puzzles), "wedges": wedges,
		"wedge": w.wedge, "spins": w.spins, "double": w.double, "turn": w.turn,
		"bank": w.bank, "winner": w.winner, "event": w.event,
	}
	used := []string{}
	for r := 'A'; r <= 'Z'; r++ {
		if w.used[r] {
			used = append(used, string(r))
		}
	}
	view["used"] = used
	words := [][]tile{}
	if w.index >= 0 {
		current := w.puzzles[w.index]
		view["hint"] = current.Hint
		for _, word := range strings.Fields(current.Phrase) {
			tiles := []tile{}
			for _, r := range word {
				f := foldLetter(r)
				if f != 0 && !w.used[f] && w.phase != "solved" && w.phase != "done" {
					tiles = append(tiles, tile{Hidden: true})
				} else {
					tiles = append(tiles, tile{Char: strings.ToUpper(string(r))})
				}
			}
			words = append(words, tiles)
		}
		if who.Role == RoleHost {
			view["answer"] = current.Phrase
		}
	}
	view["words"] = words
	return view
}
