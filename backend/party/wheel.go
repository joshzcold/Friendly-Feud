package party

import (
	"encoding/json"
	"math/rand"
	"strings"
	"unicode"

	"golang.org/x/text/unicode/norm"
)

const (
	wheelSolveBonus = 500
	maxSpinPower    = 100
	randomPower     = -1
)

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
	turned  int // wedges travelled since the pack was loaded, which decides the wedge under the pointer
	power   int // of the last spin, or randomPower
	spins   int
	double  bool
	winner  string
	event   string
	letter  string         // the last one guessed
	ended   map[int]ending // finished puzzles, so going back shows them instead of paying out twice
	// hideFromHost lets the host play along, so it outlives a change of pack.
	hideFromHost bool
	restart      func()
}

// ending is how a puzzle finished. Both are empty when the host revealed the phrase.
type ending struct{ Winner, Event string }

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
		Rounds  int      `json:"rounds"` // how many random puzzles to play, or 0 for all of them in order
	}
	if json.Unmarshal(pack, &data) != nil || len(data.Puzzles) == 0 || data.Rounds < 0 {
		return errBadPack
	}
	for i := range data.Puzzles {
		p := &data.Puzzles[i]
		p.Phrase = norm.NFC.String(strings.TrimSpace(p.Phrase))
		if !strings.ContainsFunc(p.Phrase, func(r rune) bool { return foldLetter(r) != 0 }) || len(p.Phrase) > 120 {
			return errBadPack
		}
	}
	w.restart = func() {
		restart := w.restart
		*w = wheel{hideFromHost: w.hideFromHost, puzzles: draw(data.Puzzles, data.Rounds), index: -1, phase: "ready", power: randomPower, bank: map[string]int{}, used: map[rune]bool{}, ended: map[int]ending{}, restart: restart}
	}
	w.restart()
	return nil
}

func (w *wheel) Restart() { w.restart() }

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
	w.winner, w.event, w.double, w.letter = "", "", false, ""
	w.bank, w.used = map[string]int{}, map[rune]bool{}
	if end, ok := w.ended[round]; ok {
		w.phase, w.winner, w.event = "solved", end.Winner, end.Event
	} else if round != titleRound {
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
	w.ended[w.index] = ending{w.winner, w.event}
	t.cue("win")
}

// travel turns power into a distance in wedges: the full range covers the wheel once, plus one to three whole turns.
func travel(power int) int {
	return len(wedges)*(1+power*3/(maxSpinPower+1)) + power*len(wedges)/(maxSpinPower+1)
}

// slippage is off by one wedge a quarter of the time, so good aim helps but never guarantees the result.
func slippage() int { return []int{-1, 0, 0, 0, 0, 0, 0, 1}[rand.Intn(8)] }

func (w *wheel) turnBy(t *Table, distance int) {
	w.turned += distance
	w.spin(t, (len(wedges)-w.turned%len(wedges))%len(wedges))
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
	w.used[letter], w.letter = true, string(letter)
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
		case "hide_phrase":
			var in struct {
				Hidden bool `json:"hidden"`
			}
			if err := decode(payload, &in); err != nil {
				return err
			}
			w.hideFromHost = in.Hidden
			return nil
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
			w.ended[w.index] = ending{}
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
		if who.Role == RoleHost {
			w.power = randomPower
			w.turnBy(t, 3*len(wedges)+rand.Intn(len(wedges)))
			return nil
		}
		var in struct {
			Power *int `json:"power"`
		}
		if err := decode(payload, &in); err != nil {
			return err
		}
		if in.Power == nil || *in.Power < 0 || *in.Power > maxSpinPower {
			return errBadInput
		}
		w.power = *in.Power
		w.turnBy(t, travel(w.power)+slippage())
		return nil
	case "letter":
		var in struct {
			Letter string `json:"letter"`
		}
		if err := decode(payload, &in); err != nil {
			return err
		}
		if w.phase == "spin" && in.Letter != "" && in.Letter == w.letter {
			// The second half of a double tap, which is no mistake worth an error message.
			return nil
		}
		if w.phase != "guess" {
			return errNotAllowed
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

// Unsaved reports whether a player has points that only count once they solve the puzzle.
func (w *wheel) Unsaved(id string) bool { return w.bank[id] > 0 }

func (w *wheel) PlayerLeft(t *Table, id string) {
	delete(w.bank, id)
	w.PlayerAway(t, id)
}

func (w *wheel) PlayerAway(t *Table, id string) {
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
		"wedge": w.wedge, "turned": w.turned, "power": w.power, "spins": w.spins, "double": w.double, "turn": w.turn,
		"bank": w.bank, "winner": w.winner, "event": w.event, "letter": w.letter, "solveBonus": wheelSolveBonus,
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
		if who.Role == RoleHost && !w.hideFromHost {
			view["answer"] = current.Phrase
		}
	}
	view["words"] = words
	if who.Role == RoleHost {
		view["hideFromHost"] = w.hideFromHost
	}
	return view
}
