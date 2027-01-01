package party

import (
	"encoding/json"
	"log"
	"time"
)

const saveEvery = time.Second

type savedPlayer struct {
	ID, Name, Token string
	Score           int
}

// savedRoom is the State of a partyRoom.
type savedRoom struct {
	HostToken        string
	Pack             string
	Theme            string
	MascotHidden     bool
	CharactersHidden bool
	CodeHidden       bool
	Logo             string
	Music            music
	Players          []savedPlayer
	Cue              Cue
	Engine           json.RawMessage
}

// stage remembers a changed upload until the room is saved. Without data the stored one is deleted.
// It must be called with the room lock held.
func (r *Room) stage(kind string, upload partyUpload) {
	if !r.stored {
		return
	}
	if r.staged == nil {
		r.staged = map[string]partyUpload{}
	}
	r.staged[kind] = upload
}

// snapshot must be called with the room lock held.
func (r *Room) snapshot() (partyRoom, error) {
	engine, err := json.Marshal(r.engine.Save())
	if err != nil {
		return partyRoom{}, err
	}
	saved := savedRoom{
		HostToken: r.hostToken, Pack: r.pack, Theme: r.theme, Logo: r.logo, Music: r.music, Cue: r.table.Cue, Engine: engine,
		MascotHidden: r.mascotHidden, CharactersHidden: r.charactersHidden, CodeHidden: r.codeHidden,
	}
	for _, p := range r.table.Players {
		saved.Players = append(saved.Players, savedPlayer{ID: p.ID, Name: p.Name, Token: p.token, Score: p.Score})
	}
	state, err := json.Marshal(saved)
	return partyRoom{Code: r.code, Game: r.game, State: state, LastActive: r.lastActive.Unix()}, err
}

// save writes the room if it changed. Play goes on during the write, because only the snapshot needs the room lock.
func (s *Server) save(r *Room) {
	if s.store == nil {
		return
	}
	r.saving.Lock()
	defer r.saving.Unlock()
	r.mu.Lock()
	if r.closed || !r.dirty {
		r.mu.Unlock()
		return
	}
	row, err := r.snapshot()
	staged := r.staged
	r.dirty, r.staged = false, nil
	r.mu.Unlock()

	if err == nil {
		err = s.store.save(row, staged)
	}
	if err == nil {
		r.unload(staged)
		return
	}
	log.Println("party: saving a room failed:", err)
	r.mu.Lock()
	defer r.mu.Unlock()
	r.dirty = true
	for kind, upload := range staged {
		if _, newer := r.staged[kind]; !newer {
			r.stage(kind, upload)
		}
	}
}

// unload drops saved media from memory. serveMedia reads it from the store instead.
func (r *Room) unload(saved map[string]partyUpload) {
	r.mu.Lock()
	defer r.mu.Unlock()
	for _, upload := range saved {
		if media, ok := r.media[upload.MediaID]; ok {
			media.data = nil
			r.media[upload.MediaID] = media
		}
	}
}

// Save writes every room that changed since it was last saved.
func (s *Server) Save() {
	s.mu.Lock()
	rooms := make([]*Room, 0, len(s.rooms))
	for _, room := range s.rooms {
		rooms = append(rooms, room)
	}
	s.mu.Unlock()
	for _, room := range rooms {
		s.save(room)
	}
}

// end closes a room for everyone and forgets it.
func (s *Server) end(r *Room) {
	r.close()
	if s.store != nil {
		// A save that is still running would bring the room back, so the delete waits for it.
		r.saving.Lock()
		if err := s.store.delete(r.code); err != nil {
			log.Println("party: deleting a room failed:", err)
		}
		r.saving.Unlock()
	}
	s.mu.Lock()
	delete(s.rooms, r.code)
	s.mu.Unlock()
}

// restore builds a room from its row, with everyone disconnected until they get back in.
func (s *Server) restore(row partyRoom, uploads map[string]partyUpload) (*Room, error) {
	var saved savedRoom
	if err := json.Unmarshal(row.State, &saved); err != nil {
		return nil, err
	}
	create, ok := engines[row.Game]
	if !ok {
		return nil, errNoGame
	}
	pack := uploads["pack"].Data
	if saved.Pack != "" {
		var err error
		if pack, err = Pack(saved.Pack); err != nil {
			return nil, err
		}
	}
	engine := create()
	if err := engine.Restore(pack, saved.Engine); err != nil {
		return nil, err
	}
	r := &Room{
		code: row.Code, hostToken: saved.HostToken, game: row.Game, pack: saved.Pack, engine: engine, theme: saved.Theme,
		mascotHidden: saved.MascotHidden, charactersHidden: saved.CharactersHidden, codeHidden: saved.CodeHidden,
		logo: saved.Logo, music: saved.Music, media: map[string]picture{}, quota: s.uploads, stored: true,
		table: Table{Cue: saved.Cue}, conns: map[*conn]Actor{}, lastActive: time.Unix(row.LastActive, 0),
	}
	for _, p := range saved.Players {
		r.table.Players = append(r.table.Players, &Player{ID: p.ID, Name: p.Name, Score: p.Score, token: p.Token})
	}
	for kind, upload := range uploads {
		if err := r.hold(kind, upload.Size); err != nil {
			for held := range r.held {
				r.hold(held, 0)
			}
			return nil, err
		}
		if kind != "pack" {
			r.media[upload.MediaID] = picture{mime: upload.Mime}
		}
	}
	return r, nil
}
