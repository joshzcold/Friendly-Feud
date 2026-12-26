package party

import (
	"encoding/json"
	"math/rand"
	"slices"
	"strings"
)

const (
	quarryRounds   = 2 // the board and the last dig
	quarryGemValue = 100
	maxSeams       = 8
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
	Draft    string // typed but not sent yet, which counts when the host closes the answers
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
	digPhase   string // where the last dig was left, so going there again picks it up
	verdict    *verdict
}

// verdict is the last judgement on a gem, kept so the host can take it back.
type verdict struct {
	id, picker string
	points     int
}

func (q *quarry) Load(pack []byte) error {
	var data struct {
		Seams  []seam    `json:"seams"`
		Last   lastDig   `json:"last"`
		Lasts  []lastDig `json:"lasts"`  // more endings, one of which is drawn at random together with last
		Topics int       `json:"topics"` // how many random topics to play, or 0 for all of them in order
	}
	if json.Unmarshal(pack, &data) != nil || len(data.Seams) == 0 ||
		data.Topics < 0 || (data.Topics == 0 && len(data.Seams) > maxSeams) || data.Topics > maxSeams {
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
	lasts := append([]lastDig{data.Last}, data.Lasts...)
	if slices.ContainsFunc(lasts, func(l lastDig) bool { return blank(l.clue) }) {
		return errBadPack
	}
	if data.Topics > 0 {
		data.Topics = min(data.Topics, len(data.Seams))
		rand.Shuffle(len(data.Seams), func(i, j int) { data.Seams[i], data.Seams[j] = data.Seams[j], data.Seams[i] })
		data.Seams = data.Seams[:data.Topics]
	}
	s := rand.Intn(len(data.Seams))
	*q = quarry{
		seams: data.Seams, last: lasts[rand.Intn(len(lasts))], phase: "ready", digPhase: "stake",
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

func (q *quarry) inLastDig() bool {
	return slices.Contains([]string{"stake", "dig", "judge", "done"}, q.phase)
}

// goTo switches between the title, the board and the last dig. Mined gems stay mined, but one nobody has answered goes back.
func (q *quarry) goTo(round int) {
	if q.inLastDig() {
		q.digPhase = q.phase
	}
	if slices.Contains([]string{"reading", "open", "answering"}, q.phase) && len(q.locked) == 0 {
		delete(q.mined, q.pick)
	}
	q.buzzed, q.verdict = "", nil
	switch round {
	case titleRound:
		q.phase = "ready"
	case 0:
		q.phase = "board"
	default:
		q.phase = q.digPhase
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
		q.verdict = &verdict{q.buzzed, q.picker, q.value()}
		if in.Correct {
			t.addScore(q.buzzed, q.value())
			q.winner, q.picker, q.phase = q.buzzed, q.buzzed, "reveal"
			t.cue("right")
			return nil
		}
		q.verdict.points = -q.value() / 2
		t.addScore(q.buzzed, q.verdict.points)
		q.locked[q.buzzed] = true
		t.cue("wrong")
		q.reopen(t)
		return nil
	case move == "undo" && q.canUndo(t):
		last := q.verdict
		t.addScore(last.id, -last.points)
		delete(q.locked, last.id)
		q.phase, q.buzzed, q.winner, q.picker, q.verdict = "answering", last.id, "", last.picker, nil
		return nil
	case move == "release" && q.phase == "answering":
		q.reopen(t)
		return nil
	case move == "reveal" && (q.phase == "reading" || q.phase == "open"):
		q.phase = "reveal"
		return nil
	case move == "back" && q.phase == "reveal":
		q.phase, q.buzzed, q.verdict = "board", "", nil
		return nil
	case move == "ask" && q.phase == "stake":
		q.phase = "dig"
		return nil
	case move == "close" && q.phase == "dig":
		q.phase = "judge"
		for id, entry := range q.entries {
			if entry.Draft != "" && !entry.Answered {
				entry.Answer, entry.Answered = entry.Draft, true
			}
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
	case move == "unscore" && q.phase == "judge":
		var in struct {
			ID string `json:"id"`
		}
		if err := decode(payload, &in); err != nil {
			return err
		}
		entry := q.entries[in.ID]
		if entry == nil || !entry.Answered || !entry.Judged {
			return errNotAllowed
		}
		stake := entry.Stake
		if entry.Correct {
			stake = -stake
		}
		t.addScore(in.ID, stake)
		entry.Judged, entry.Correct = false, false
		return nil
	case move == "finish" && q.phase == "judge":
		if !q.allJudged() {
			return errNotAllowed
		}
		q.phase = "done"
		t.cue("win")
		return nil
	}
	return errNotAllowed
}

func (q *quarry) allJudged() bool {
	for _, entry := range q.entries {
		if !entry.Judged {
			return false
		}
	}
	return true
}

// canUndo is false once somebody else has buzzed in, since their answer would be lost.
func (q *quarry) canUndo(t *Table) bool {
	return q.verdict != nil && t.player(q.verdict.id) != nil && (q.phase == "open" || q.phase == "reveal")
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
	q.pick, q.phase, q.winner, q.buzzed, q.verdict = pick, "reading", "", "", nil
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
	case move == "buzz" && q.phase == "answering":
		// Somebody was faster, which is no mistake worth an error message.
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
	case move == "draft" && (q.phase == "dig" || q.phase == "judge"):
		var in struct {
			Text string `json:"text"`
		}
		if err := decode(payload, &in); err != nil {
			return err
		}
		text := strings.TrimSpace(in.Text)
		if entry := q.entries[id]; entry != nil && !entry.Answered && q.phase == "dig" && len([]rune(text)) <= 100 {
			entry.Draft = text
		}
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
	q.PlayerAway(t, id)
}

func (q *quarry) PlayerAway(t *Table, id string) {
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
	if host {
		view["canUndo"] = q.canUndo(t)
	}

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
		if host || q.phase == "done" || (q.phase == "judge" && q.allJudged()) {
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
