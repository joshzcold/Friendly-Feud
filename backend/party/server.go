// Package party runs several game formats over one room, host and player websocket protocol.
package party

import (
	"crypto/rand"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"io"
	"log"
	"math/big"
	"net/http"
	"regexp"
	"strings"
	"sync"
	"time"

	"github.com/gorilla/websocket"
)

const (
	maxPlayers     = 40
	maxNameLength  = 12
	maxMessageSize = 1 << 20
	// Hosts upload packs with pictures. The client stops at MAX_PACK_BYTES in src/lib/party/packs.ts, a little lower.
	maxHostMessageSize = 21 << 20
	writeWait          = 10 * time.Second
	pongWait           = 60 * time.Second
	pingPeriod         = 50 * time.Second
)

var themeName = regexp.MustCompile(`^[A-Za-z0-9_-]{1,30}$`)

type Config struct {
	RoomTimeout    time.Duration
	CheckOrigin    func(*http.Request) bool
	CreationPaused func() bool
}

type Server struct {
	cards    *cardStore
	cfg      Config
	upgrader websocket.Upgrader
	mu       sync.Mutex
	rooms    map[string]*Room
	uploads  *quota
}

type Room struct {
	mu               sync.Mutex
	code             string
	hostToken        string
	game             string
	pack             string // built-in pack in play, or "" for an uploaded one
	engine           Engine
	theme            string // chosen by the host for the game window, or "" to leave it alone
	mascotHidden     bool
	charactersHidden bool   // the little ones that stand for players
	codeHidden       bool   // from the game window
	logo             string // id of the uploaded logo, or ""
	music            music
	media            map[string]picture // the uploaded logo and track
	quota            *quota
	held             map[string]int // what each kind of upload takes from the quota
	table            Table
	conns            map[*conn]Actor
	lastActive       time.Time
	closed           bool
}

type conn struct {
	ws   *websocket.Conn
	send chan []byte
	// room is only touched by the goroutine that reads this connection.
	room *Room
}

type inbound struct {
	Action  string          `json:"action"`
	Room    string          `json:"room"`
	Game    string          `json:"game"`
	Pack    string          `json:"pack"`
	Name    string          `json:"name"`
	ID      string          `json:"id"`
	Token   string          `json:"token"`
	Move    string          `json:"move"`
	Points  int             `json:"points"`
	Hidden  bool            `json:"hidden"`
	Payload json.RawMessage `json:"payload"`
}

func NewServer(cfg Config) *Server {
	return &Server{
		cfg:      cfg,
		upgrader: websocket.Upgrader{CheckOrigin: cfg.CheckOrigin},
		rooms:    map[string]*Room{},
		cards:    newCardStore(),
		uploads:  &quota{max: maxUploadBytes},
	}
}

func (s *Server) Register(mux *http.ServeMux) {
	mux.HandleFunc("/api/party/ws", s.serveWs)
	mux.HandleFunc("GET /api/party/packs/{game}", func(w http.ResponseWriter, r *http.Request) {
		pack, err := Pack(r.PathValue("game"))
		if err != nil {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		w.Write(pack)
	})
	mux.HandleFunc("GET /api/party/pictures/{room}/{id}", s.servePicture)
	mux.HandleFunc("GET /api/party/media/{room}/{id}", s.serveMedia)
	s.cards.register(mux)
	go func() {
		for range time.Tick(time.Minute) {
			s.expireRooms(time.Now())
		}
	}()
}

func secret() string {
	b := make([]byte, 16)
	rand.Read(b)
	return hex.EncodeToString(b)
}

func newCode() string {
	b := make([]byte, 4)
	for i := range b {
		n, err := rand.Int(rand.Reader, big.NewInt(26))
		if err != nil {
			panic(err)
		}
		b[i] = byte('A' + n.Int64())
	}
	return string(b)
}

func sameToken(a, b string) bool {
	return a != "" && subtle.ConstantTimeCompare([]byte(a), []byte(b)) == 1
}

func (s *Server) expireRooms(now time.Time) {
	s.mu.Lock()
	expired := []*Room{}
	for code, room := range s.rooms {
		room.mu.Lock()
		if now.Sub(room.lastActive) > s.cfg.RoomTimeout {
			delete(s.rooms, code)
			expired = append(expired, room)
		}
		room.mu.Unlock()
	}
	s.mu.Unlock()
	for _, room := range expired {
		room.close()
	}
}

func (s *Server) createRoom(game, pack string) (*Room, error) {
	engine, err := newEngine(game)
	if err != nil {
		return nil, err
	}
	if pack == "" {
		pack = game
	} else if err := loadBuiltIn(engine, game, pack); err != nil {
		return nil, err
	}
	room := &Room{hostToken: secret(), game: game, pack: pack, engine: engine, music: music{Volume: defaultVolume}, conns: map[*conn]Actor{}, lastActive: time.Now(), quota: s.uploads}
	s.mu.Lock()
	defer s.mu.Unlock()
	if len(s.rooms) >= maxRooms {
		return nil, errServerFull
	}
	room.code = newCode()
	for s.rooms[room.code] != nil {
		room.code = newCode()
	}
	s.rooms[room.code] = room
	return room, nil
}

func (s *Server) findRoom(code string) *Room {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.rooms[strings.ToUpper(strings.TrimSpace(code))]
}

// push never blocks: a client too slow to drain its queue is dropped and can reconnect.
func (c *conn) push(message any) {
	data, err := json.Marshal(message)
	if err != nil {
		log.Println("party: marshal failed:", err)
		return
	}
	select {
	case c.send <- data:
	default:
		c.ws.Close()
	}
}

func (c *conn) fail(err error) {
	c.push(map[string]string{"action": "error", "code": err.Error()})
}

// broadcast must be called with the room lock held.
func (r *Room) broadcast() {
	for c, who := range r.conns {
		c.push(map[string]any{
			"action": "state",
			"state": map[string]any{
				"room": r.code, "game": r.game, "pack": r.pack, "role": who.Role, "you": who.ID, "theme": r.theme, "mascotHidden": r.mascotHidden, "charactersHidden": r.charactersHidden,
				"codeHidden": r.codeHidden, "logo": r.logo, "music": r.music,
				"players": r.table.Players, "cue": r.table.Cue, "view": r.engine.View(&r.table, who),
			},
		})
	}
}

func (r *Room) close() {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.closed = true
	for kind := range r.held {
		r.hold(kind, 0)
	}
	for c := range r.conns {
		c.push(map[string]string{"action": "quit"})
	}
	r.conns = map[*conn]Actor{}
}

// attach must be called with the room lock held.
func (r *Room) attach(c *conn, who Actor, token string) {
	r.conns[c] = who
	c.room = r
	if who.Role == RoleHost {
		c.ws.SetReadLimit(maxHostMessageSize)
	} else {
		c.ws.SetReadLimit(maxMessageSize)
	}
	if p := r.table.player(who.ID); p != nil {
		p.Connected = true
		r.engine.PlayerJoined(&r.table, who.ID)
	}
	if token != "" {
		c.push(map[string]any{"action": "session", "role": who.Role, "room": r.code, "id": who.ID, "token": token})
	}
	r.broadcast()
}

func (r *Room) detach(c *conn) {
	r.mu.Lock()
	defer r.mu.Unlock()
	who, ok := r.conns[c]
	if !ok {
		return
	}
	delete(r.conns, c)
	if p := r.table.player(who.ID); p != nil {
		p.Connected = false
		for _, other := range r.conns {
			if other.ID == who.ID {
				p.Connected = true
			}
		}
	}
	r.broadcast()
}

// removePlayer must be called with the room lock held.
func (r *Room) removePlayer(id string) error {
	if r.table.player(id) == nil {
		return errNoPlayer
	}
	// Engines still see the seat, but as disconnected, so they can work out whose turn is next.
	r.table.player(id).Connected = false
	r.engine.PlayerLeft(&r.table, id)
	kept := []*Player{}
	for _, p := range r.table.Players {
		if p.ID != id {
			kept = append(kept, p)
		}
	}
	r.table.Players = kept
	for c, who := range r.conns {
		if who.ID == id {
			c.push(map[string]string{"action": "quit"})
			delete(r.conns, c)
		}
	}
	return nil
}

// leave lets a player quit. Anyone with points keeps their seat, so a stray tap does not cost them the game.
// It must be called with the room lock held.
func (r *Room) leave(id string) {
	p := r.table.player(id)
	if p == nil {
		return
	}
	engine, ok := r.engine.(unsavedPoints)
	if p.Score == 0 && !(ok && engine.Unsaved(id)) {
		r.removePlayer(id)
		return
	}
	p.Connected = false
	r.engine.PlayerAway(&r.table, id)
	for c, who := range r.conns {
		if who.ID == id {
			c.push(map[string]any{"action": "quit", "keep": true})
			delete(r.conns, c)
		}
	}
}

// replay starts the same game over with everyone still seated.
func (r *Room) replay() {
	r.engine.Restart()
	for _, p := range r.table.Players {
		p.Score = 0
	}
}

func (s *Server) enter(c *conn, in inbound) error {
	if in.Action == "host_room" {
		if s.cfg.CreationPaused != nil && s.cfg.CreationPaused() {
			return errPaused
		}
		room, err := s.createRoom(in.Game, in.Pack)
		if err != nil {
			return err
		}
		room.mu.Lock()
		defer room.mu.Unlock()
		room.attach(c, Actor{Role: RoleHost}, room.hostToken)
		return nil
	}

	room := s.findRoom(in.Room)
	if room == nil {
		return errNoRoom
	}
	room.mu.Lock()
	defer room.mu.Unlock()
	if room.closed {
		return errNoRoom
	}
	switch in.Action {
	case "watch_room":
		room.attach(c, Actor{Role: RoleBoard}, "")
	case "join_room":
		name := strings.TrimSpace(in.Name)
		if name == "" || len([]rune(name)) > maxNameLength {
			return errBadInput
		}
		if len(room.table.Players) >= maxPlayers {
			return errRoomFull
		}
		player := &Player{ID: secret()[:12], Name: room.table.uniqueName(name), token: secret()}
		room.table.Players = append(room.table.Players, player)
		room.lastActive = time.Now()
		room.attach(c, Actor{Role: RolePlayer, ID: player.ID}, player.token)
	case "get_back_in":
		if sameToken(in.Token, room.hostToken) {
			room.attach(c, Actor{Role: RoleHost}, room.hostToken)
			return nil
		}
		player := room.table.player(in.ID)
		if player == nil || !sameToken(in.Token, player.token) {
			return errNoPlayer
		}
		room.attach(c, Actor{Role: RolePlayer, ID: player.ID}, player.token)
	}
	return nil
}

func (s *Server) handle(c *conn, in inbound) error {
	switch in.Action {
	case "host_room", "join_room", "watch_room", "get_back_in":
		if c.room != nil {
			c.room.detach(c)
			c.room = nil
		}
		return s.enter(c, in)
	}
	room := c.room
	if room == nil {
		return errNoRoom
	}
	if in.Action == "quit" {
		room.mu.Lock()
		who, ok := room.conns[c]
		if ok && who.Role == RolePlayer {
			room.leave(who.ID)
			room.broadcast()
		}
		room.mu.Unlock()
		if ok && who.Role == RoleHost {
			s.mu.Lock()
			delete(s.rooms, room.code)
			s.mu.Unlock()
			room.close()
		}
		c.room = nil
		return nil
	}

	room.mu.Lock()
	defer room.mu.Unlock()
	who, ok := room.conns[c]
	if !ok {
		return errNoRoom
	}
	room.lastActive = time.Now()
	if err := room.act(who, in); err != nil {
		return err
	}
	room.broadcast()
	return nil
}

func (r *Room) act(who Actor, in inbound) error {
	if in.Action == "move" {
		return r.engine.Apply(&r.table, who, in.Move, in.Payload)
	}
	if who.Role != RoleHost {
		return errNotAllowed
	}
	switch in.Action {
	case "switch_game":
		engine, err := newEngine(in.Game)
		if err != nil {
			return err
		}
		r.game, r.pack, r.engine = in.Game, in.Game, engine
		r.hold("pack", 0)
	case "pick_pack":
		if err := loadBuiltIn(r.engine, r.game, in.Pack); err != nil {
			return err
		}
		r.pack = in.Pack
		r.hold("pack", 0)
	case "load_pack":
		before := r.held["pack"]
		if err := r.hold("pack", len(in.Payload)); err != nil {
			return err
		}
		if err := r.engine.Load(in.Payload); err != nil {
			r.hold("pack", before)
			return err
		}
		r.pack = ""
	case "set_theme":
		if !themeName.MatchString(in.Name) {
			return errBadInput
		}
		r.theme = in.Name
	case "hide_characters":
		r.charactersHidden = in.Hidden
	case "hide_mascot":
		r.mascotHidden = in.Hidden
	case "hide_code":
		r.codeHidden = in.Hidden
	case "upload_logo":
		return r.swapMedia("logo", &r.logo, in.Payload, decodePicture)
	case "upload_music":
		return r.swapMedia("music", &r.music.Track, in.Payload, decodeTrack)
	case "set_music":
		return r.setMusic(in.Payload)
	case "replay":
		r.replay()
	case "adjust_score":
		if in.Points < -10000 || in.Points > 10000 {
			return errBadInput
		}
		if r.table.player(in.ID) == nil {
			return errNoPlayer
		}
		r.table.addScore(in.ID, in.Points)
	case "reset_scores":
		for _, p := range r.table.Players {
			p.Score = 0
		}
	case "remove_player":
		return r.removePlayer(in.ID)
	default:
		return errNotAllowed
	}
	return nil
}

// slowReader pushes the deadline back while a message is still arriving, since pongs cannot get through until it ends.
type slowReader struct {
	ws      *websocket.Conn
	message io.Reader
}

func (r slowReader) Read(p []byte) (int, error) {
	r.ws.SetReadDeadline(time.Now().Add(pongWait))
	return r.message.Read(p)
}

func (s *Server) serveWs(w http.ResponseWriter, r *http.Request) {
	ws, err := s.upgrader.Upgrade(w, r, nil)
	if err != nil {
		log.Println("party: upgrade failed:", err)
		return
	}
	c := &conn{ws: ws, send: make(chan []byte, 64)}
	done := make(chan struct{})
	go c.writePump(done)

	defer func() {
		close(done)
		if c.room != nil {
			c.room.detach(c)
		}
		ws.Close()
	}()
	ws.SetReadLimit(maxMessageSize)
	ws.SetReadDeadline(time.Now().Add(pongWait))
	ws.SetPongHandler(func(string) error { return ws.SetReadDeadline(time.Now().Add(pongWait)) })
	for {
		_, message, err := ws.NextReader()
		if err != nil {
			return
		}
		data, taken, err := s.uploads.readWithin(slowReader{ws, message})
		if err == errServerFull {
			c.fail(err)
			continue
		}
		if err != nil {
			return
		}
		var in inbound
		if json.Unmarshal(data, &in) != nil {
			err = errBadInput
		} else {
			err = s.handle(c, in)
		}
		s.uploads.take(-taken)
		if err != nil {
			c.fail(err)
		}
	}
}

func (c *conn) writePump(done chan struct{}) {
	ticker := time.NewTicker(pingPeriod)
	defer func() {
		ticker.Stop()
		c.ws.Close()
	}()
	for {
		select {
		case message := <-c.send:
			c.ws.SetWriteDeadline(time.Now().Add(writeWait))
			if c.ws.WriteMessage(websocket.TextMessage, message) != nil {
				return
			}
		case <-ticker.C:
			c.ws.SetWriteDeadline(time.Now().Add(writeWait))
			if c.ws.WriteMessage(websocket.PingMessage, nil) != nil {
				return
			}
		case <-done:
			return
		}
	}
}
