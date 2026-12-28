package party

import (
	"embed"
	"encoding/json"
	"errors"
	"math/rand"
	"slices"
	"strconv"
	"strings"
)

type Role string

const (
	RoleHost   Role = "host"
	RolePlayer Role = "player"
	RoleBoard  Role = "board"
)

var (
	errNotAllowed = errors.New("errors.party_not_allowed")
	errBadInput   = errors.New("errors.party_bad_input")
	errBadPack    = errors.New("errors.party_bad_pack")
	errNoGame     = errors.New("errors.party_unknown_game")
	errRoomFull   = errors.New("errors.party_room_full")
	errNoRoom     = errors.New("errors.room_not_found")
	errNoPlayer   = errors.New("errors.player_not_found")
	errPaused     = errors.New("errors.room_creation_paused")
	errServerFull = errors.New("errors.party_server_full")
)

type Actor struct {
	Role Role
	ID   string
}

// Engine holds the rules and state of one game. Calls are serialized by the room lock.
type Engine interface {
	Load(pack []byte) error
	// Restart plays the loaded pack from the beginning, with a new draw if the pack asks for one.
	Restart()
	// Save returns the state as something that can be written as JSON, and Restore continues from it with the same pack.
	Save() any
	Restore(pack, state []byte) error
	Apply(t *Table, who Actor, move string, payload json.RawMessage) error
	// View must leave out anything the actor should not know yet.
	View(t *Table, who Actor) any
	PlayerJoined(t *Table, id string)
	PlayerLeft(t *Table, id string)
	// PlayerAway is called when a player quits but keeps their seat and score.
	PlayerAway(t *Table, id string)
}

// unsavedPoints is an engine whose players can have points that are not in their score yet.
type unsavedPoints interface {
	Unsaved(id string) bool
}

var engines = map[string]func() Engine{
	"wheel":  func() Engine { return &wheel{} },
	"price":  func() Engine { return &price{} },
	"quarry": func() Engine { return &quarry{} },
}

//go:embed packs/*.json
var packFiles embed.FS

// Pack returns built-in content by file name: a game's own name for its default pack, or "price-magic" for an extra one.
func Pack(name string) ([]byte, error) {
	data, err := packFiles.ReadFile("packs/" + name + ".json")
	if err != nil {
		return nil, errNoGame
	}
	return data, nil
}

// loadBuiltIn only accepts packs that belong to the game.
func loadBuiltIn(engine Engine, game, name string) error {
	if name != game && !strings.HasPrefix(name, game+"-") {
		return errBadInput
	}
	pack, err := Pack(name)
	if err != nil {
		return err
	}
	return engine.Load(pack)
}

func newEngine(game string) (Engine, error) {
	create, ok := engines[game]
	if !ok {
		return nil, errNoGame
	}
	pack, err := Pack(game)
	if err != nil {
		return nil, err
	}
	engine := create()
	return engine, engine.Load(pack)
}

type Player struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Score     int    `json:"score"`
	Connected bool   `json:"connected"`
	token     string
}

type Cue struct {
	Seq  int    `json:"seq"`
	Name string `json:"name"`
}

// Table is the part of a room that engines may use.
type Table struct {
	Players []*Player
	Cue     Cue
}

func (t *Table) player(id string) *Player {
	for _, p := range t.Players {
		if p.ID == id {
			return p
		}
	}
	return nil
}

func (t *Table) addScore(id string, points int) {
	if p := t.player(id); p != nil {
		p.Score += points
	}
}

func (t *Table) cue(name string) {
	t.Cue = Cue{Seq: t.Cue.Seq + 1, Name: name}
}

// uniqueName adds a number when somebody already uses the name, shortening it to stay within the limit.
func (t *Table) uniqueName(name string) string {
	taken := func(candidate string) bool {
		return slices.ContainsFunc(t.Players, func(p *Player) bool { return strings.EqualFold(p.Name, candidate) })
	}
	candidate := name
	for n := 2; taken(candidate); n++ {
		suffix := " " + strconv.Itoa(n)
		base := []rune(name)
		candidate = strings.TrimSpace(string(base[:min(len(base), maxNameLength-len(suffix))])) + suffix
	}
	return candidate
}

// nextPlayer returns the connected player seated after id, or "" if nobody is connected.
func (t *Table) nextPlayer(id string) string {
	start := -1
	for i, p := range t.Players {
		if p.ID == id {
			start = i
		}
	}
	for step := 1; step <= len(t.Players); step++ {
		p := t.Players[(start+step)%len(t.Players)]
		if p.Connected {
			return p.ID
		}
	}
	return ""
}

// titleRound is the round number of the title screen, before the first round.
const titleRound = -1

func decodeRound(payload json.RawMessage, total int) (int, error) {
	var in struct {
		Round *int `json:"round"`
	}
	if err := decode(payload, &in); err != nil {
		return 0, err
	}
	if in.Round == nil || *in.Round < titleRound || *in.Round >= total {
		return 0, errBadInput
	}
	return *in.Round, nil
}

func decode(payload json.RawMessage, into any) error {
	if len(payload) == 0 || json.Unmarshal(payload, into) != nil {
		return errBadInput
	}
	return nil
}

// draw picks count random items, or keeps all of them in order when count is 0. The list itself stays as it is.
func draw[T any](list []T, count int) []T {
	if count == 0 {
		return list
	}
	drawn := slices.Clone(list)
	rand.Shuffle(len(drawn), func(i, j int) { drawn[i], drawn[j] = drawn[j], drawn[i] })
	return drawn[:min(count, len(drawn))]
}
