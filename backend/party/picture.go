package party

import (
	"bytes"
	"encoding/base64"
	"log"
	"net/http"
	"slices"
	"strings"
	"time"
)

// Pictures follow the rules for Feud logos in backend/api/logo.go: the same size limit and the same file types.
const maxPictureBytes = 2098 * 1024

var pictureTypes = []string{"image/png", "image/gif", "image/jpeg"}

type picture struct {
	mime string
	data []byte
	card string // set instead of data for a trading card, whose picture is fetched when it is first shown
}

// pictureHolder is an engine whose content can include uploaded pictures.
type pictureHolder interface {
	Picture(id string) (picture, bool)
}

// decodePicture reads a data URL. The type comes from the bytes, not from what the URL claims.
func decodePicture(url string) (picture, error) {
	head, body, found := strings.Cut(url, ",")
	if !found || !strings.HasPrefix(head, "data:image/") || !strings.HasSuffix(head, ";base64") ||
		len(body) > base64.StdEncoding.EncodedLen(maxPictureBytes) {
		return picture{}, errBadPack
	}
	data, err := base64.StdEncoding.DecodeString(body)
	if err != nil || len(data) > maxPictureBytes {
		return picture{}, errBadPack
	}
	mime := http.DetectContentType(data)
	if !slices.Contains(pictureTypes, mime) {
		return picture{}, errBadPack
	}
	return picture{mime: mime, data: data}, nil
}

// notFound tells the browser to try again later when the room may still exist.
func notFound(w http.ResponseWriter, r *http.Request, err error) {
	if err == errNoRoom {
		http.NotFound(w, r)
		return
	}
	http.Error(w, "try again later", http.StatusServiceUnavailable)
}

func (s *Server) servePicture(w http.ResponseWriter, r *http.Request) {
	room, err := s.findRoom(r.PathValue("room"))
	if err != nil {
		notFound(w, r, err)
		return
	}
	room.mu.Lock()
	holder, ok := room.engine.(pictureHolder)
	var pic picture
	if ok {
		pic, ok = holder.Picture(r.PathValue("id"))
	}
	room.mu.Unlock()
	if !ok {
		http.NotFound(w, r)
		return
	}
	if pic.card != "" {
		var err error
		if pic, err = s.cards.image(pic.card); err != nil {
			log.Println("party: card picture failed:", err)
			http.Error(w, "picture not available", http.StatusBadGateway)
			return
		}
	}
	pic.serve(w, r)
}

// serve answers range requests too, which some browsers insist on for audio.
func (p picture) serve(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", p.mime)
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Cache-Control", "private, max-age=86400, immutable")
	http.ServeContent(w, r, "", time.Time{}, bytes.NewReader(p.data))
}
