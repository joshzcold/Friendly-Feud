package party

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"reflect"
	"strings"
	"sync"
	"testing"
	"time"

	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
)

func openDB(t *testing.T, path string) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(path), &gorm.Config{})
	must(t, err)
	pool, err := db.DB()
	must(t, err)
	t.Cleanup(func() { pool.Close() })
	return db
}

// start runs a server on a database file. Starting another one on the same file is like restarting the backend.
func start(t *testing.T, path string) (*Server, string) {
	t.Helper()
	server := NewServer(Config{RoomTimeout: time.Hour, DB: openDB(t, path)})
	if server.store == nil {
		t.Fatal("the database was not used")
	}
	mux := http.NewServeMux()
	server.Register(mux)
	ts := httptest.NewServer(mux)
	t.Cleanup(ts.Close)
	return server, ts.URL
}

func inUse(s *Server) int {
	s.uploads.mu.Lock()
	defer s.uploads.mu.Unlock()
	return s.uploads.used
}

func TestEveryEngineFieldIsSaved(t *testing.T) {
	// These are built again from the pack.
	rebuilt := map[string]bool{"restart": true, "pictures": true}
	for game, create := range engines {
		engine := create()
		state := reflect.TypeOf(engine.Save())
		fields := reflect.TypeOf(engine).Elem()
		for i := range fields.NumField() {
			name := fields.Field(i).Name
			_, saved := state.FieldByNameFunc(func(other string) bool { return strings.EqualFold(other, name) })
			if !saved && !rebuilt[name] {
				t.Errorf("%s.%s is not saved", game, name)
			}
		}
	}
}

func TestEnginesContinueWhereTheyWere(t *testing.T) {
	type step struct {
		who  Actor
		move string
		in   any
	}
	games := map[string][]step{
		"wheel": {
			{host, "hide_phrase", map[string]bool{"hidden": true}}, {host, "next", nil}, {host, "reveal", nil}, {host, "next", nil},
			{player("b"), "spin", map[string]int{"power": 40}}, {host, "pass", nil}, {host, "spin", nil},
		},
		"price": {
			{host, "hide_price", map[string]bool{"hidden": true}}, {host, "next", nil},
			{player("a"), "guess", map[string]int{"cents": 1200}}, {host, "reveal", nil}, {host, "next", nil},
			{player("b"), "guess", map[string]int{"cents": 5000}},
		},
		"quarry": {
			{host, "goto", map[string]int{"round": 1}}, {player("a"), "stake", map[string]int{"amount": 200}}, {host, "ask", nil},
			{player("a"), "draft", map[string]string{"text": "half an ans"}}, {host, "goto", map[string]int{"round": 0}},
			{host, "pick", map[string]int{"seam": 1, "gem": 1}}, {host, "open", nil}, {player("a"), "buzz", nil},
			{host, "judge", map[string]bool{"correct": false}},
		},
	}
	for game, steps := range games {
		table := seats("a", "b")
		pack, err := Pack(game)
		must(t, err)
		before, err := newEngine(game)
		must(t, err)
		check := func(when string) {
			t.Helper()
			after := engines[game]()
			must(t, after.Restore(pack, raw(before.Save())))
			if !reflect.DeepEqual(before.Save(), after.Save()) {
				t.Errorf("%s changed after %s:\n%s\n%s", game, when, raw(before.Save()), raw(after.Save()))
			}
			for _, who := range []Actor{host, player("a"), player("b"), {Role: RoleBoard}} {
				if was, is := viewText(before, table, who), viewText(after, table, who); was != is {
					t.Errorf("%s looks different to the %s after %s:\n%s\n%s", game, who.Role, when, was, is)
				}
			}
			after.Restart()
		}
		check("loading")
		for _, s := range steps {
			if err := before.Apply(table, s.who, s.move, raw(s.in)); err != nil {
				t.Fatalf("%s: %s: %v", game, s.move, err)
			}
			check(s.move)
		}
	}
}

func TestSavedCardsOutliveAPackUpdate(t *testing.T) {
	before := &price{}
	must(t, before.Load([]byte(`{"products":[{"name":"Old card","card":"magic:1","price":5}]}`)))
	after := &price{}
	must(t, after.Restore([]byte(`{"products":[{"name":"New card","card":"magic:2","price":9}]}`), raw(before.Save())))
	if pic, ok := after.Picture(before.products[0].Image); !ok || pic.card != "magic:1" {
		t.Fatalf("the card being played should keep its picture, got %+v", pic)
	}
	after.Restart()
	if after.products[0].Name != "New card" {
		t.Fatal("playing again should use the new pack")
	}
}

func TestRoomsSurviveARestart(t *testing.T) {
	path := filepath.Join(t.TempDir(), "famf.db")
	server, url := start(t, path)
	hostConn, guest := dial(t, url), dial(t, url)
	hostConn.send(map[string]any{"action": "host_room", "game": "price"})
	hostSession := hostConn.until(action("session"))
	code := hostSession["room"].(string)
	guest.send(map[string]any{"action": "join_room", "room": code, "name": "Ann"})
	session := guest.until(action("session"))
	id := session["id"].(string)

	image := pngOf(100)
	hostConn.send(map[string]any{"action": "load_pack", "payload": json.RawMessage(picturePack(dataURL(image)))})
	hostConn.send(map[string]any{"action": "upload_logo", "payload": dataURL(pngOf(200))})
	hostConn.send(map[string]any{"action": "upload_music", "payload": trackURL("ID3 song")})
	hostConn.send(map[string]any{"action": "hide_code", "hidden": true})
	hostConn.send(map[string]any{"action": "adjust_score", "id": id, "points": 700})
	hostConn.send(map[string]any{"action": "move", "move": "next"})
	playing := func(m map[string]any) bool {
		state, _ := m["state"].(map[string]any)
		return state != nil && state["view"].(map[string]any)["phase"] == "guess"
	}
	was := hostConn.until(playing)["state"].(map[string]any)
	server.Save()

	server, url = start(t, path)
	back := dial(t, url)
	back.send(map[string]any{"action": "get_back_in", "room": code, "id": id, "token": "wrong"})
	if got := back.until(action("error"))["code"]; got != errNoPlayer.Error() {
		t.Fatalf("a wrong token should not work after a restart, got %v", got)
	}
	back.send(map[string]any{"action": "get_back_in", "room": code, "id": id, "token": session["token"]})
	back.until(action("session"))
	hostConn = dial(t, url)
	hostConn.send(map[string]any{"action": "get_back_in", "room": code, "token": hostSession["token"]})
	if role := hostConn.until(action("session"))["role"]; role != "host" {
		t.Fatalf("the host came back as %v", role)
	}
	is := hostConn.until(playing)["state"].(map[string]any)
	if !reflect.DeepEqual(was, is) {
		t.Fatalf("the room changed:\n%s\n%s", raw(was), raw(is))
	}

	get := func(path string) string {
		t.Helper()
		response, err := http.Get(url + "/api/party/" + path)
		must(t, err)
		defer response.Body.Close()
		body, _ := io.ReadAll(response.Body)
		if response.StatusCode != http.StatusOK {
			t.Fatalf("%s: %d", path, response.StatusCode)
		}
		return string(body)
	}
	product := is["view"].(map[string]any)["product"].(map[string]any)["image"].(string)
	if get("pictures/"+code+"/"+product) != string(image) || get("media/"+code+"/"+is["logo"].(string)) != string(pngOf(200)) ||
		get("media/"+code+"/"+is["music"].(map[string]any)["track"].(string)) != "ID3 song" {
		t.Fatal("an upload changed")
	}
	if used := inUse(server); used < len(image)+200 {
		t.Fatalf("restored uploads should count towards the limit, got %d", used)
	}

	back.send(map[string]any{"action": "move", "move": "guess", "payload": map[string]int{"cents": 500}})
	hostConn.until(func(m map[string]any) bool {
		state, _ := m["state"].(map[string]any)
		return state != nil && len(state["view"].(map[string]any)["locked"].([]any)) == 1
	})

	hostConn.send(map[string]any{"action": "quit"})
	back.until(action("quit"))
	deadline := time.Now().Add(3 * time.Second)
	for {
		var uploads int64
		must(t, server.store.db.Model(&partyUpload{}).Count(&uploads).Error)
		rooms, err := server.store.count()
		must(t, err)
		if rooms == 0 && uploads == 0 {
			break
		}
		if time.Now().After(deadline) {
			t.Fatalf("a closed room left %d rooms and %d uploads behind", rooms, uploads)
		}
		time.Sleep(10 * time.Millisecond)
	}
	if used := inUse(server); used != 0 {
		t.Fatalf("a closed room should give its space back, %d left", used)
	}
}

func TestReplacedUploadsLeaveTheDatabase(t *testing.T) {
	path := filepath.Join(t.TempDir(), "famf.db")
	server, _ := start(t, path)
	room, err := server.createRoom("price", "")
	must(t, err)
	act := func(in inbound) {
		t.Helper()
		must(t, room.act(host, in))
		room.dirty = true
		server.save(room)
	}
	kinds := func() string {
		var found []string
		must(t, server.store.db.Model(&partyUpload{}).Order("kind").Pluck("kind", &found).Error)
		return strings.Join(found, " ")
	}
	act(inbound{Action: "load_pack", Payload: picturePack(dataURL(pngOf(50)))})
	act(inbound{Action: "upload_logo", Payload: raw(dataURL(pngOf(50)))})
	act(inbound{Action: "upload_logo", Payload: raw(dataURL(pngOf(60)))})
	if got := kinds(); got != "logo pack" {
		t.Fatalf("got %q", got)
	}
	act(inbound{Action: "pick_pack", Pack: "price-magic"})
	act(inbound{Action: "upload_logo", Payload: raw("")})
	if got := kinds(); got != "" {
		t.Fatalf("got %q", got)
	}
}

func TestSavedRoomsExpireAndCount(t *testing.T) {
	path := filepath.Join(t.TempDir(), "famf.db")
	server, _ := start(t, path)
	room, err := server.createRoom("wheel", "")
	must(t, err)
	room.dirty = true
	server.Save()

	server, _ = start(t, path)
	if total, _ := server.store.count(); total != 1 {
		t.Fatalf("a recent room should survive a restart, got %d", total)
	}
	if found, err := server.lookUp(room.code); err != nil || !found {
		t.Fatal("the code of a saved room must not be given out again")
	}
	rows := []partyRoom{}
	for i := range maxRooms - 1 {
		rows = append(rows, partyRoom{Code: fmt.Sprint(i), LastActive: time.Now().Unix()})
	}
	must(t, server.store.db.CreateInBatches(rows, 200).Error)
	if _, err := server.createRoom("wheel", ""); err != errServerFull {
		t.Fatalf("saved rooms should count towards the limit, got %v", err)
	}
	server.expireRooms(time.Now().Add(2 * time.Hour))
	if _, err := server.findRoom(room.code); err != errNoRoom {
		t.Fatalf("an old room should be gone, got %v", err)
	}
}

func TestADatabaseProblemDoesNotLoseTheSeat(t *testing.T) {
	server, _ := start(t, filepath.Join(t.TempDir(), "famf.db"))
	room, err := server.createRoom("wheel", "")
	must(t, err)
	must(t, server.store.db.Migrator().RenameTable("party_rooms", "elsewhere"))
	room.mu.Lock()
	must(t, room.act(host, inbound{Action: "upload_logo", Payload: raw(dataURL(pngOf(50)))}))
	room.broadcast()
	room.mu.Unlock()
	server.save(room)
	if _, err := server.findRoom("ZZZZ"); err != errServerFull {
		t.Fatalf("browsers forget their seat when a room is not found, got %v", err)
	}
	must(t, server.store.db.Migrator().RenameTable("elsewhere", "party_rooms"))
	server.save(room)
	if _, uploads, err := server.store.load(room.code); err != nil || len(uploads) != 1 {
		t.Fatalf("a failed save should be tried again with its uploads, got %d and %v", len(uploads), err)
	}
}

func TestClosingWhileSavingStaysClosed(t *testing.T) {
	server, _ := start(t, filepath.Join(t.TempDir(), "famf.db"))
	for range 20 {
		room, err := server.createRoom("quarry", "")
		must(t, err)
		var wait sync.WaitGroup
		wait.Add(2)
		go func() {
			defer wait.Done()
			for range 5 {
				room.mu.Lock()
				room.broadcast()
				room.mu.Unlock()
				server.Save()
			}
		}()
		go func() {
			defer wait.Done()
			server.end(room)
		}()
		wait.Wait()
		if _, err := server.findRoom(room.code); err != errNoRoom {
			t.Fatalf("a closed room came back, got %v", err)
		}
	}
}

func TestSavedMediaIsServedFromTheDatabase(t *testing.T) {
	server, _ := start(t, filepath.Join(t.TempDir(), "party.db"))
	room, err := server.createRoom("wheel", "")
	must(t, err)
	get := func(id string) *httptest.ResponseRecorder {
		r := httptest.NewRequest("GET", "/", nil)
		r.SetPathValue("room", room.code)
		r.SetPathValue("id", id)
		w := httptest.NewRecorder()
		server.serveMedia(w, r)
		return w
	}
	upload := func(data []byte) string {
		room.mu.Lock()
		defer room.mu.Unlock()
		url, _ := json.Marshal(string(data))
		must(t, room.swapMedia("logo", &room.logo, url, func(s string) (picture, error) {
			return picture{mime: "image/png", data: []byte(s)}, nil
		}))
		room.dirty = true
		return room.logo
	}
	inMemory := func(id string) bool {
		room.mu.Lock()
		defer room.mu.Unlock()
		return room.media[id].data != nil
	}

	first := upload([]byte("first logo"))
	if got := get(first); got.Body.String() != "first logo" {
		t.Fatalf("unsaved logo: %d %q", got.Code, got.Body)
	}
	server.Save()
	if inMemory(first) {
		t.Error("saved logo is still in memory")
	}
	if got := get(first); got.Body.String() != "first logo" || got.Header().Get("Content-Type") != "image/png" {
		t.Errorf("saved logo: %d %q", got.Code, got.Body)
	}
	used := inUse(server)
	if used != len("first logo") {
		t.Errorf("%d bytes count towards the quota", used)
	}
	second := upload([]byte("second"))
	server.Save()
	if get(first).Code != 404 || get(second).Body.String() != "second" {
		t.Error("replacing the logo did not work")
	}

	pool, err := server.store.db.DB()
	must(t, err)
	pool.Close()
	if got := get(second); got.Code != 503 {
		t.Errorf("a database error gave %d, so browsers would not try again", got.Code)
	}
}
