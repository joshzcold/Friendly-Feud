package party

import (
	"encoding/base64"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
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
