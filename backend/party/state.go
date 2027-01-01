package party

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"strconv"
)

// The states below hold what Load and Restart do not rebuild. They include the drawn content,
// so that a game goes on unchanged when a new release comes with a different built-in pack.

type wheelState struct {
	Puzzles                            []puzzle
	Index, Wedge, Turned, Power, Spins int
	Phase, Turn, Opener                string
	Bank                               map[string]int
	Used                               map[rune]bool
	Double                             bool
	Winner, Event, Letter              string
	Ended                              map[int]ending
	HideFromHost                       bool
}

func (w *wheel) Save() any {
	return wheelState{
		Puzzles: w.puzzles, Index: w.index, Wedge: w.wedge, Turned: w.turned, Power: w.power, Spins: w.spins,
		Phase: w.phase, Turn: w.turn, Opener: w.opener, Bank: w.bank, Used: w.used, Double: w.double,
		Winner: w.winner, Event: w.event, Letter: w.letter, Ended: w.ended, HideFromHost: w.hideFromHost,
	}
}

func (w *wheel) Restore(pack, state []byte) error {
	if err := w.Load(pack); err != nil {
		return err
	}
	s := wheelState{Bank: w.bank, Used: w.used, Ended: w.ended}
	if json.Unmarshal(state, &s) != nil || !within(s.Index, len(s.Puzzles)) || !within(s.Wedge, len(wedges)) {
		return errBadPack
	}
	*w = wheel{
		puzzles: s.Puzzles, index: s.Index, wedge: s.Wedge, turned: s.Turned, power: s.Power, spins: s.Spins,
		phase: s.Phase, turn: s.Turn, opener: s.Opener, bank: s.Bank, used: s.Used, double: s.Double,
		winner: s.Winner, event: s.Event, letter: s.Letter, ended: s.Ended, hideFromHost: s.HideFromHost, restart: w.restart,
	}
	return nil
}

type priceState struct {
	Seed         string
	Currency     string
	Credit       string
	Cards        string
	Products     []product
	Index        int
	Phase        string
	Guesses      map[string]int
	Results      []priceResult
	Finished     map[int][]priceResult
	HideFromHost bool
}

// pictureID is hard to guess without the seed, and stays the same when a saved game loads its pack again.
func pictureID(seed string, item int) string {
	sum := sha256.Sum256([]byte(seed + ":" + strconv.Itoa(item)))
	return hex.EncodeToString(sum[:16])
}

func (p *price) Save() any {
	return priceState{
		Seed: p.seed, Currency: p.currency, Credit: p.credit, Cards: p.cards, Products: p.products, Index: p.index, Phase: p.phase,
		Guesses: p.guesses, Results: p.results, Finished: p.finished, HideFromHost: p.hideFromHost,
	}
}

func (p *price) Restore(pack, state []byte) error {
	s := priceState{Guesses: map[string]int{}, Finished: map[int][]priceResult{}}
	if json.Unmarshal(state, &s) != nil || !within(s.Index, len(s.Products)) {
		return errBadPack
	}
	if err := p.load(pack, s.Seed); err != nil {
		return err
	}
	for _, item := range s.Products {
		// A new release can have other cards in its built-in pack than the ones being played.
		if item.Card != "" && cardRef.MatchString(item.Card) {
			p.pictures[item.Image] = picture{card: item.Card}
		}
	}
	*p = price{
		seed: s.Seed, currency: s.Currency, credit: s.Credit, cards: s.Cards, products: s.Products, pictures: p.pictures, index: s.Index, phase: s.Phase,
		guesses: s.Guesses, results: s.Results, finished: s.Finished, hideFromHost: s.HideFromHost, restart: p.restart,
	}
	return nil
}

type quarryState struct {
	Seams      []seam
	Last       lastDig
	Mined      [][2]int
	Motherlode [2]int
	Phase      string
	Pick       [2]int
	Picker     string
	Buzzed     string
	Locked     map[string]bool
	Winner     string
	Entries    map[string]*digEntry
	DigPhase   string
	Verdict    *verdict
}

func (q *quarry) Save() any {
	mined := [][2]int{}
	for gem := range q.mined {
		mined = append(mined, gem)
	}
	return quarryState{
		Seams: q.seams, Last: q.last, Mined: mined, Motherlode: q.motherlode, Phase: q.phase, Pick: q.pick, Picker: q.picker,
		Buzzed: q.buzzed, Locked: q.locked, Winner: q.winner, Entries: q.entries, DigPhase: q.digPhase, Verdict: q.verdict,
	}
}

func (q *quarry) Restore(pack, state []byte) error {
	if err := q.Load(pack); err != nil {
		return err
	}
	s := quarryState{Locked: q.locked, Entries: q.entries}
	if json.Unmarshal(state, &s) != nil || s.Pick[0] < 0 || s.Pick[0] >= len(s.Seams) || !within(s.Pick[1], len(s.Seams[s.Pick[0]].Gems)) {
		return errBadPack
	}
	mined := map[[2]int]bool{}
	for _, gem := range s.Mined {
		mined[gem] = true
	}
	*q = quarry{
		seams: s.Seams, last: s.Last, mined: mined, motherlode: s.Motherlode, phase: s.Phase, pick: s.Pick, picker: s.Picker,
		buzzed: s.Buzzed, locked: s.Locked, winner: s.Winner, entries: s.Entries, digPhase: s.DigPhase, verdict: s.Verdict, restart: q.restart,
	}
	return nil
}

// within allows titleRound, which engines use as the index before the first round.
func within(index, total int) bool { return index >= titleRound && index < total }
