package party

import (
	"encoding/base64"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func trackURL(data string) string {
	return "data:audio/mpeg;base64," + base64.StdEncoding.EncodeToString([]byte(data))
}

func TestLogoAndMusicUploads(t *testing.T) {
	server := NewServer(Config{})
	room, err := server.createRoom("wheel", "")
	must(t, err)
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/party/media/{room}/{id}", server.serveMedia)
	get := func(id, span string) *httptest.ResponseRecorder {
		r := httptest.NewRequest("GET", "/api/party/media/"+room.code+"/"+id, nil)
		if span != "" {
			r.Header.Set("Range", span)
		}
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, r)
		return w
	}

	must(t, room.act(host, inbound{Action: "upload_logo", Payload: raw(dataURL(pngOf(64)))}))
	must(t, room.act(host, inbound{Action: "upload_music", Payload: raw(trackURL("ID3 a song"))}))
	logo, track := room.logo, room.music.Track
	if w := get(logo, ""); w.Code != 200 || w.Header().Get("Content-Type") != "image/png" {
		t.Fatalf("logo: %d %s", w.Code, w.Header().Get("Content-Type"))
	}
	if w := get(track, "bytes=4-5"); w.Code != 206 || w.Body.String() != "a " || w.Header().Get("Content-Type") != "audio/mpeg" {
		t.Fatalf("track: %d %q", w.Code, w.Body.String())
	}

	rejects(t, room.act(player("a"), inbound{Action: "upload_logo", Payload: raw("")}))
	for _, bad := range []any{"nonsense", trackURL("RIFF wave"), trackURL("\xff\xf1 aac"), 5} {
		rejects(t, room.act(host, inbound{Action: "upload_music", Payload: raw(bad)}))
	}
	rejects(t, room.act(host, inbound{Action: "upload_music", Payload: raw(trackURL("ID3" + strings.Repeat("x", maxMusicBytes)))}))
	rejects(t, room.act(host, inbound{Action: "upload_logo", Payload: raw(trackURL("ID3"))}))
	if room.logo != logo || room.music.Track != track {
		t.Fatal("a rejected upload should change nothing")
	}

	must(t, room.act(host, inbound{Action: "switch_game", Game: "quarry"}))
	if room.logo != logo {
		t.Fatal("the logo should outlive a change of game")
	}
	must(t, room.act(host, inbound{Action: "upload_logo", Payload: raw("")}))
	must(t, room.act(host, inbound{Action: "upload_music", Payload: raw(trackURL("\xff\xfb frames"))}))
	if len(room.media) != 1 || get(logo, "").Code != 404 || get(track, "").Code != 404 {
		t.Fatal("replaced uploads should be dropped")
	}
}

func TestMusicSettings(t *testing.T) {
	server := NewServer(Config{})
	room, err := server.createRoom("price", "")
	must(t, err)
	must(t, room.act(host, inbound{Action: "set_music", Payload: raw(map[string]any{"playing": true})}))
	if !room.music.Playing || room.music.Volume != defaultVolume {
		t.Fatalf("got %+v", room.music)
	}
	must(t, room.act(host, inbound{Action: "set_music", Payload: raw(map[string]any{"volume": 0})}))
	rejects(t, room.act(host, inbound{Action: "set_music", Payload: raw(map[string]any{"volume": 101})}))
	rejects(t, room.act(player("a"), inbound{Action: "set_music", Payload: raw(map[string]any{"playing": false})}))
	if !room.music.Playing || room.music.Volume != 0 {
		t.Fatalf("got %+v", room.music)
	}
	rejects(t, room.act(player("a"), inbound{Action: "hide_code", Hidden: true}))
	must(t, room.act(host, inbound{Action: "hide_code", Hidden: true}))
	if !room.codeHidden {
		t.Fatal("the code is still showing")
	}
}

func TestUploadsShareOneLimit(t *testing.T) {
	server := NewServer(Config{RoomTimeout: time.Hour})
	server.uploads.max = 3000
	room, err := server.createRoom("price", "")
	must(t, err)
	other, err := server.createRoom("price", "")
	must(t, err)
	logo := inbound{Action: "upload_logo", Payload: raw(dataURL(pngOf(2000)))}
	must(t, room.act(host, logo))
	must(t, room.act(host, logo))
	kept := other.logo
	if err := other.act(host, logo); err != errServerFull || other.logo != kept {
		t.Fatalf("the limit should count every room, got %v", err)
	}
	pack := []byte(`{"products":[{"name":"Lamp","price":20}]}`)
	must(t, room.act(host, inbound{Action: "load_pack", Payload: pack}))
	rejects(t, room.act(host, inbound{Action: "load_pack", Payload: []byte(`{"products":[]}`)}))
	if room.held["pack"] != len(pack) {
		t.Fatal("a rejected pack should not change what is held")
	}
	must(t, room.act(host, inbound{Action: "pick_pack", Pack: "price"}))
	if server.uploads.used != room.held["logo"] {
		t.Fatalf("a replaced pack should be given back, %d bytes in use", server.uploads.used)
	}
	room.close()
	if server.uploads.used != 0 {
		t.Fatalf("a closed room should give everything back, %d bytes in use", server.uploads.used)
	}
	must(t, other.act(host, logo))
}

func TestArrivingUploadsCountTowardsTheLimit(t *testing.T) {
	q := &quota{max: 1000}
	small, taken, err := q.readWithin(strings.NewReader("hello"))
	if string(small) != "hello" || taken != 0 || err != nil {
		t.Fatal("an ordinary message should be free")
	}
	message := strings.NewReader(strings.Repeat("x", maxMessageSize+1001))
	if _, taken, err := q.readWithin(message); err != errServerFull || taken != 0 || message.Len() != 0 || q.used != 0 {
		t.Fatalf("a message over the limit should be read to its end and dropped: %v, %d left, %d used", err, message.Len(), q.used)
	}
	data, taken, err := q.readWithin(strings.NewReader(strings.Repeat("x", maxMessageSize+1000)))
	must(t, err)
	if len(data) != maxMessageSize+1000 || taken != 1000 || q.used != 1000 {
		t.Fatalf("got %d bytes with %d taken", len(data), taken)
	}
}

func TestRoomsAreLimited(t *testing.T) {
	server := NewServer(Config{RoomTimeout: time.Hour})
	for i := range maxRooms {
		server.rooms[fmt.Sprint(i)] = &Room{}
	}
	if _, err := server.createRoom("wheel", ""); err != errServerFull {
		t.Fatalf("got %v", err)
	}
}
