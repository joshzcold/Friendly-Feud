package party

import (
	"encoding/base64"
	"encoding/json"
	"net/http"
	"strings"
)

const (
	maxMusicBytes = 8 << 20
	defaultVolume = 40 // low enough to hear the game over it
)

// music is what the game window plays in the background.
type music struct {
	Track   string `json:"track"` // id of the uploaded track, or "" for the built-in one
	Playing bool   `json:"playing"`
	Volume  int    `json:"volume"`
}

// isMP3 is stricter about plain frames than http.DetectContentType, which does not know them at all.
func isMP3(data []byte) bool {
	if len(data) < 3 {
		return false
	}
	return string(data[:3]) == "ID3" || (data[0] == 0xFF && data[1]&0xE6 == 0xE2)
}

// decodeTrack reads a data URL. The type comes from the bytes, not from what the URL claims.
func decodeTrack(url string) (picture, error) {
	_, body, found := strings.Cut(url, ";base64,")
	if !found || len(body) > base64.StdEncoding.EncodedLen(maxMusicBytes) {
		return picture{}, errBadInput
	}
	data, err := base64.StdEncoding.DecodeString(body)
	if err != nil || len(data) > maxMusicBytes || !isMP3(data) {
		return picture{}, errBadInput
	}
	return picture{mime: "audio/mpeg", data: data}, nil
}

// swapMedia stores an upload under a new id and drops the one it replaces. An empty upload only drops.
func (r *Room) swapMedia(kind string, id *string, payload json.RawMessage, decode func(string) (picture, error)) error {
	var url string
	if err := json.Unmarshal(payload, &url); err != nil {
		return errBadInput
	}
	next := ""
	if url != "" {
		media, err := decode(url)
		if err != nil {
			return errBadInput
		}
		if err := r.hold(kind, len(media.data)); err != nil {
			return err
		}
		next = secret()[:16]
		if r.media == nil {
			r.media = map[string]picture{}
		}
		r.media[next] = media
		r.stage(kind, partyUpload{MediaID: next, Mime: media.mime, Data: media.data})
	} else {
		r.hold(kind, 0)
		r.stage(kind, partyUpload{})
	}
	delete(r.media, *id)
	*id = next
	return nil
}

func (r *Room) setMusic(payload json.RawMessage) error {
	in := struct {
		Playing *bool `json:"playing"`
		Volume  *int  `json:"volume"`
	}{}
	if err := json.Unmarshal(payload, &in); err != nil {
		return errBadInput
	}
	if in.Volume != nil && (*in.Volume < 0 || *in.Volume > 100) {
		return errBadInput
	}
	if in.Playing != nil {
		r.music.Playing = *in.Playing
	}
	if in.Volume != nil {
		r.music.Volume = *in.Volume
	}
	return nil
}

func (s *Server) serveMedia(w http.ResponseWriter, r *http.Request) {
	room, err := s.findRoom(r.PathValue("room"))
	if err != nil {
		notFound(w, r, err)
		return
	}
	room.mu.Lock()
	media, ok := room.media[r.PathValue("id")]
	room.mu.Unlock()
	if !ok {
		http.NotFound(w, r)
		return
	}
	if media.data == nil {
		if media.data, err = s.store.media(room.code, r.PathValue("id")); err != nil {
			notFound(w, r, err)
			return
		}
	}
	media.serve(w, r)
}
