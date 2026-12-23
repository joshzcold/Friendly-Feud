package party

import (
	"encoding/json"
	"math/rand"
	"strings"
)

const (
	quarryRounds   = 2 // the board and the last dig
	quarryGemValue = 100
	// Players with a low score can still stake this much in the Last Dig.
	quarryMinStake = 300
)

type clue struct {
	Question string `json:"question"`
	Answer   string `json:"answer"`
}

type seam struct {
	Name string `json:"name"`
	Gems []clue `json:"gems"`
}

type lastDig struct {
	Topic string `json:"topic"`
	clue
}

type digEntry struct {
	Stake    int
	Staked   bool
	Answer   string
	Answered bool
	Judged   bool
	Correct  bool
}

type quarry struct {
	seams      []seam
	last       lastDig
	mined      map[[2]int]bool
	motherlode [2]int
	phase      string // ready, board, reading, open, answering, reveal, stake, dig, judge, done
	pick       [2]int
	picker     string
	buzzed     string
	locked     map[string]bool
	winner     string
	entries    map[string]*digEntry
}

func (q *quarry) Load(pack []byte) error {
	var data struct {
		Seams []seam  `json:"seams"`
		Last  lastDig `json:"last"`
	}
	if json.Unmarshal(pack, &data) != nil || len(data.Seams) == 0 || len(data.Seams) > 8 {
		return errBadPack
	}
	blank := func(c clue) bool { return strings.TrimSpace(c.Question) == "" || strings.TrimSpace(c.Answer) == "" }
	for _, s := range data.Seams {
		if strings.TrimSpace(s.Name) == "" || len(s.Gems) == 0 || len(s.Gems) > 6 {
			return errBadPack
		}
		for _, g := range s.Gems {
			if blank(g) {
				return errBadPack
			}
		}
	}
	if blank(data.Last.clue) {
		return errBadPack
	}
	s := rand.Intn(len(data.Seams))
	*q = quarry{
		seams: data.Seams, last: data.Last, phase: "board",
		mined: map[[2]int]bool{}, locked: map[string]bool{}, entries: map[string]*digEntry{},
		motherlode: [2]int{s, rand.Intn(len(data.Seams[s].Gems))},
	}
	return nil
}

func (q *quarry) value() int {
	value := (q.pick[1] + 1) * quarryGemValue
	if q.pick == q.motherlode {
		value *= 2
	}
	return value
}

func (q *quarry) stakeLimit(t *Table, id string) int {
	if p := t.player(id); p != nil && p.Score > quarryMinStake {
		return p.Score
	}
	return quarryMinStake
}

// reopen gives the clue to whoever is still allowed to buzz, or reveals it when nobody is.
func (q *quarry) reopen(t *Table) {
	q.buzzed = ""
	for _, p := range t.Players {
		if p.Connected && !q.locked[p.ID] {
			q.phase = "open"
			return
		}
	}
	q.phase = "reveal"
}

// goTo switches between the title, the board and the last dig. Mined gems stay mined.
func (q *quarry) goTo(round int) {
	q.buzzed, q.entries = "", map[string]*digEntry{}
	switch round {
	case titleRound:
		q.phase = "ready"
	case 0:
		q.phase = "board"
	default:
		q.phase = "stake"
	}
}

func (q *quarry) Apply(t *Table, who Actor, move string, payload json.RawMessage) error {
	if who.Role == RolePlayer {
		return q.applyPlayer(t, who.ID, move, payload)
	}
	if who.Role != RoleHost {
		return errNotAllowed
	}
	switch {
	case move == "goto":
		round, err := decodeRound(payload, quarryRounds)
		if err != nil {
			return err
		}
		q.goTo(round)
		return nil
	case move == "pick" && q.phase == "board":
		return q.applyPick(t, payload)
	case move == "open" && q.phase == "reading":
		q.phase = "open"
		return nil
	case move == "judge" && q.phase == "answering":
		var in struct {
			Correct bool `json:"correct"`
		}
		if err := decode(payload, &in); err != nil {
			return err
		}
		if in.Correct {
			t.addScore(q.buzzed, q.value())
			q.winner, q.picker, q.phase = q.buzzed, q.buzzed, "reveal"
			t.cue("right")
			return nil
		}
		t.addScore(q.buzzed, -q.value()/2)
		q.locked[q.buzzed] = true
		t.cue("wrong")
		q.reopen(t)
		return nil
	case move == "reveal" && (q.phase == "reading" || q.phase == "open"):
		q.phase = "reveal"
		return nil
	case move == "back" && q.phase == "reveal":
		q.phase, q.buzzed = "board", ""
		return nil
	case move == "ask" && q.phase == "stake":
		q.phase = "dig"
		return nil
	case move == "close" && q.phase == "dig":
		q.phase = "judge"
		for id, entry := range q.entries {
			if entry.Staked && !entry.Answered {
				entry.Judged = true
				t.addScore(id, -entry.Stake)
			}
		}
		return nil
	case move == "score" && q.phase == "judge":
		var in struct {
			ID      string `json:"id"`
			Correct bool   `json:"correct"`
		}
		if err := decode(payload, &in); err != nil {
			return err
		}
		entry := q.entries[in.ID]
		if entry == nil || !entry.Answered || entry.Judged {
			return errNotAllowed
		}
		entry.Judged, entry.Correct = true, in.Correct
		if in.Correct {
			t.addScore(in.ID, entry.Stake)
			t.cue("right")
		} else {
			t.addScore(in.ID, -entry.Stake)
			t.cue("wrong")
		}
		return nil
	case move == "finish" && q.phase == "judge":
		for _, entry := range q.entries {
			if entry.Answered && !entry.Judged {
				return errNotAllowed
			}
		}
		q.phase = "done"
		t.cue("win")
		return nil
	}
	return errNotAllowed
}

func (q *quarry) applyPick(t *Table, payload json.RawMessage) error {
	var in struct {
		Seam int `json:"seam"`
		Gem  int `json:"gem"`
	}
	if err := decode(payload, &in); err != nil {
		return err
	}
	pick := [2]int{in.Seam, in.Gem}
	if in.Seam < 0 || in.Seam >= len(q.seams) || in.Gem < 0 || in.Gem >= len(q.seams[in.Seam].Gems) || q.mined[pick] {
		return errBadInput
	}
	q.pick, q.phase, q.winner, q.buzzed = pick, "reading", "", ""
	q.mined[pick] = true
	q.locked = map[string]bool{}
	if pick == q.motherlode {
		t.cue("motherlode")
	}
	return nil
}

func (q *quarry) applyPlayer(t *Table, id, move string, payload json.RawMessage) error {
	switch {
	case move == "pick" && q.phase == "board" && q.picker == id:
		return q.applyPick(t, payload)
	case move == "buzz" && q.phase == "open" && !q.locked[id]:
		q.phase, q.buzzed = "answering", id
		t.cue("buzz")
		return nil
	case move == "stake" && q.phase == "stake" && q.entries[id] == nil:
		var in struct {
			Amount int `json:"amount"`
		}
		if err := decode(payload, &in); err != nil {
			return err
		}
		if in.Amount < 0 || in.Amount > q.stakeLimit(t, id) {
			return errBadInput
		}
		q.entries[id] = &digEntry{Stake: in.Amount, Staked: true}
		t.cue("lock")
		return nil
	case move == "answer" && q.phase == "dig":
		var in struct {
			Text string `json:"text"`
		}
		if err := decode(payload, &in); err != nil {
			return err
		}
		text := strings.TrimSpace(in.Text)
		entry := q.entries[id]
		if entry == nil || entry.Answered {
			return errNotAllowed
		}
		if text == "" || len([]rune(text)) > 100 {
			return errBadInput
		}
		entry.Answer, entry.Answered = text, true
		t.cue("lock")
		return nil
	}
	return errNotAllowed
}

func (q *quarry) PlayerJoined(*Table, string) {}

func (q *quarry) PlayerLeft(t *Table, id string) {
	delete(q.entries, id)
	if q.picker == id {
		q.picker = ""
	}
	if q.phase == "answering" && q.buzzed == id {
		q.reopen(t)
	}
}

type digView struct {
	ID       string `json:"id"`
	Staked   bool   `json:"staked"`
	Answered bool   `json:"answered"`
	Judged   bool   `json:"judged"`
	Correct  bool   `json:"correct"`
	Stake    *int   `json:"stake,omitempty"`
	Answer   string `json:"answer,omitempty"`
}

func (q *quarry) View(t *Table, who Actor) any {
	type gemView struct {
		Value int  `json:"value"`
		Mined bool `json:"mined"`
	}
	type seamView struct {
		Name string    `json:"name"`
		Gems []gemView `json:"gems"`
	}
	seams := []seamView{}
	for s, source := range q.seams {
		row := seamView{Name: source.Name, Gems: []gemView{}}
		for g := range source.Gems {
			row.Gems = append(row.Gems, gemView{(g + 1) * quarryGemValue, q.mined[[2]int{s, g}]})
		}
		seams = append(seams, row)
	}
	host := who.Role == RoleHost
	view := map[string]any{"phase": q.phase, "seams": seams, "picker": q.picker, "buzzed": q.buzzed, "winner": q.winner}
	locked := []string{}
	for id := range q.locked {
		locked = append(locked, id)
	}
	view["locked"] = locked

	switch q.phase {
	case "reading", "open", "answering", "reveal":
		current := q.seams[q.pick[0]].Gems[q.pick[1]]
		view["topic"] = q.seams[q.pick[0]].Name
		view["value"] = q.value()
		view["motherlode"] = q.pick == q.motherlode
		view["question"] = current.Question
		if host || q.phase == "reveal" {
			view["answer"] = current.Answer
		}
	case "stake", "dig", "judge", "done":
		view["topic"] = q.last.Topic
		if host || q.phase != "stake" {
			view["question"] = q.last.Question
		}
		if host || q.phase == "done" {
			view["answer"] = q.last.Answer
		}
		entries := []digView{}
		for _, p := range t.Players {
			entry := q.entries[p.ID]
			if entry == nil {
				continue
			}
			out := digView{p.ID, entry.Staked, entry.Answered, entry.Judged, entry.Correct, nil, ""}
			if host || who.ID == p.ID || entry.Judged {
				out.Stake, out.Answer = &entry.Stake, entry.Answer
			}
			entries = append(entries, out)
		}
		view["entries"] = entries
		if who.Role == RolePlayer {
			view["stakeLimit"] = q.stakeLimit(t, who.ID)
		}
	}
	return view
}
