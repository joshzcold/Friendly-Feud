package party

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/gorilla/websocket"
)

func seats(ids ...string) *Table {
	t := &Table{}
	for _, id := range ids {
		t.Players = append(t.Players, &Player{ID: id, Name: id, Connected: true})
	}
	return t
}

func must(t *testing.T, err error) {
	t.Helper()
	if err != nil {
		t.Fatal(err)
	}
}

func rejects(t *testing.T, err error) {
	t.Helper()
	if err == nil {
		t.Fatal("expected the move to be rejected")
	}
}

func raw(v any) json.RawMessage {
	b, _ := json.Marshal(v)
	return b
}

func viewText(e Engine, table *Table, who Actor) string { return string(raw(e.View(table, who))) }

var host = Actor{Role: RoleHost}

func player(id string) Actor { return Actor{Role: RolePlayer, ID: id} }

func TestBuiltInPacksLoad(t *testing.T) {
	for game := range engines {
		if _, err := newEngine(game); err != nil {
			t.Errorf("%s: %v", game, err)
		}
	}
}

func TestBadPacksAreRejected(t *testing.T) {
	bad := map[string][]string{
		"wheel":  {`{}`, `null`, `{"puzzles":[{"phrase":"123"}]}`},
		"price":  {`{}`, `{"products":[{"name":"x","price":0}]}`, `{"currency":"dollars","products":[{"name":"x","price":1}]}`},
		"quarry": {`{}`, `{"seams":[{"name":"a","gems":[{"question":"q","answer":"a"}]}]}`},
	}
	for game, packs := range bad {
		for _, pack := range packs {
			if engines[game]().Load([]byte(pack)) == nil {
				t.Errorf("%s accepted %s", game, pack)
			}
		}
	}
}

func newWheel(t *testing.T, table *Table) *wheel {
	w := &wheel{}
	must(t, w.Load([]byte(`{"puzzles":[{"hint":"h","phrase":"Café bee!"},{"hint":"h","phrase":"Zoo"}]}`)))
	must(t, w.Apply(table, host, "next", nil))
	return w
}

func TestWheelScoringAndTurns(t *testing.T) {
	table := seats("a", "b")
	w := newWheel(t, table)
	rejects(t, w.Apply(table, player("b"), "spin", raw(map[string]int{"power": 50})))
	rejects(t, w.Apply(table, player("a"), "letter", raw(map[string]string{"letter": "B"})))

	w.spin(table, 0)
	must(t, w.Apply(table, player("a"), "letter", raw(map[string]string{"letter": "e"})))
	if w.bank["a"] != 150 {
		t.Fatalf("three vowels at half of 100 should bank 150, got %d", w.bank["a"])
	}
	w.spin(table, 6)
	if w.phase != "spin" || !w.double {
		t.Fatal("double should allow another spin")
	}
	w.spin(table, 0)
	rejects(t, w.Apply(table, player("a"), "letter", raw(map[string]string{"letter": "E"})))
	must(t, w.Apply(table, player("a"), "letter", raw(map[string]string{"letter": "B"})))
	if w.bank["a"] != 350 {
		t.Fatalf("doubled consonant should bring the bank to 350, got %d", w.bank["a"])
	}
	w.spin(table, 0)
	must(t, w.Apply(table, player("a"), "letter", raw(map[string]string{"letter": "Z"})))
	if w.turn != "b" {
		t.Fatal("a miss should pass the turn")
	}
	w.spin(table, 3)
	if w.turn != "a" {
		t.Fatal("slip should pass the turn")
	}
	must(t, w.Apply(table, player("a"), "solve", raw(map[string]string{"text": "cafe  BEE"})))
	if w.phase != "solved" || table.player("a").Score != 850 {
		t.Fatalf("solve should pay bank plus bonus, got %s %d", w.phase, table.player("a").Score)
	}
}

func TestWheelSpillAndLeaver(t *testing.T) {
	table := seats("a", "b")
	w := newWheel(t, table)
	w.bank["a"] = 400
	w.spin(table, 9)
	if w.bank["a"] != 0 || w.turn != "b" {
		t.Fatal("spill should clear the bank and pass the turn")
	}
	table.player("b").Connected = false
	w.PlayerLeft(table, "b")
	if w.turn != "a" {
		t.Fatal("turn should move on when the player leaves")
	}
}

func TestWheelLastLetterSolves(t *testing.T) {
	table := seats("a")
	w := newWheel(t, table)
	for _, letter := range []string{"C", "A", "F", "E", "B"} {
		w.spin(table, 0)
		must(t, w.Apply(table, player("a"), "letter", raw(map[string]string{"letter": letter})))
	}
	if w.phase != "solved" || w.winner != "a" {
		t.Fatal("revealing every letter should solve the puzzle")
	}
}

func TestWheelHidesAnswer(t *testing.T) {
	table := seats("a")
	w := newWheel(t, table)
	for _, who := range []Actor{player("a"), {Role: RoleBoard}} {
		if v := viewText(w, table, who); strings.Contains(v, "Caf") || strings.Contains(v, `"C"`) {
			t.Fatalf("answer leaked to %s: %s", who.Role, v)
		}
	}
}

func TestPriceScoring(t *testing.T) {
	for _, c := range []struct {
		guess, points int
		bonus         bool
	}{{1000, 1500, true}, {1020, 1480, true}, {500, 500, false}, {1500, 667, false}, {2000, 500, false}, {5000, 200, false}} {
		points, bonus := scoreGuess(c.guess, 1000)
		if points != c.points || bonus != c.bonus {
			t.Errorf("guess %d: got %d %v", c.guess, points, bonus)
		}
	}
}

func TestPriceRoundHidesGuessesAndPrice(t *testing.T) {
	table := seats("a", "b")
	p := &price{}
	must(t, p.Load([]byte(`{"products":[{"name":"Lamp","price":76.54}]}`)))
	rejects(t, p.Apply(table, player("a"), "next", nil))
	must(t, p.Apply(table, host, "next", nil))
	must(t, p.Apply(table, player("a"), "guess", raw(map[string]int{"cents": 4321})))
	must(t, p.Apply(table, player("a"), "guess", raw(map[string]int{"cents": 4301})))
	rejects(t, p.Apply(table, player("b"), "guess", raw(map[string]int{"cents": -5})))
	if v := viewText(p, table, player("b")); strings.Contains(v, "7700") || strings.Contains(v, "4400") {
		t.Fatal("price or guess leaked: " + v)
	}
	must(t, p.Apply(table, host, "reveal", nil))
	if !strings.Contains(viewText(p, table, player("b")), "7700") || table.player("a").Score == 0 {
		t.Fatal("reveal should show the price and pay out")
	}
	must(t, p.Apply(table, host, "next", nil))
	if p.phase != "done" {
		t.Fatal("expected the game to finish")
	}
}

func newQuarry(t *testing.T) *quarry {
	q := &quarry{}
	must(t, q.Load([]byte(`{"seams":[{"name":"s","gems":[{"question":"q1","answer":"secret1"},{"question":"q2","answer":"secret2"}]}],
		"last":{"topic":"t","question":"lastq","answer":"lasta"}}`)))
	rejects(t, q.Apply(&Table{}, host, "pick", raw(map[string]int{"seam": 0, "gem": 0})))
	must(t, q.Apply(&Table{}, host, "goto", raw(map[string]int{"round": 0})))
	q.motherlode = [2]int{0, 1}
	return q
}

func TestQuarryBuzzing(t *testing.T) {
	table := seats("a", "b")
	q := newQuarry(t)
	pick := func(gem int) json.RawMessage { return raw(map[string]int{"seam": 0, "gem": gem}) }
	rejects(t, q.Apply(table, player("a"), "pick", pick(0)))
	rejects(t, q.Apply(table, host, "pick", pick(9)))
	must(t, q.Apply(table, host, "pick", pick(1)))
	rejects(t, q.Apply(table, player("a"), "buzz", nil))
	must(t, q.Apply(table, host, "open", nil))
	must(t, q.Apply(table, player("a"), "buzz", nil))
	must(t, q.Apply(table, player("b"), "buzz", nil))
	if q.buzzed != "a" {
		t.Fatal("a late buzz should change nothing")
	}
	if strings.Contains(viewText(q, table, player("b")), "secret2") {
		t.Fatal("answer leaked")
	}
	must(t, q.Apply(table, host, "judge", raw(map[string]bool{"correct": false})))
	rejects(t, q.Apply(table, player("a"), "buzz", nil))
	must(t, q.Apply(table, player("b"), "buzz", nil))
	must(t, q.Apply(table, host, "judge", raw(map[string]bool{"correct": true})))
	if table.player("a").Score != -200 || table.player("b").Score != 400 {
		t.Fatalf("got %d and %d", table.player("a").Score, table.player("b").Score)
	}
	must(t, q.Apply(table, host, "back", nil))
	rejects(t, q.Apply(table, player("b"), "pick", pick(1)))
	must(t, q.Apply(table, player("b"), "pick", pick(0)))
}

func TestQuarryRevealsWhenEveryoneIsLockedOut(t *testing.T) {
	table := seats("a")
	q := newQuarry(t)
	must(t, q.Apply(table, host, "pick", raw(map[string]int{"seam": 0, "gem": 0})))
	must(t, q.Apply(table, host, "open", nil))
	must(t, q.Apply(table, player("a"), "buzz", nil))
	must(t, q.Apply(table, host, "judge", raw(map[string]bool{"correct": false})))
	if q.phase != "reveal" {
		t.Fatalf("got %s", q.phase)
	}
}

func TestQuarryLastDig(t *testing.T) {
	table := seats("a", "b", "c")
	table.player("a").Score = 1000
	q := newQuarry(t)
	must(t, q.Apply(table, host, "goto", raw(map[string]int{"round": 1})))
	stake := func(n int) json.RawMessage { return raw(map[string]int{"amount": n}) }
	rejects(t, q.Apply(table, player("b"), "stake", stake(301)))
	must(t, q.Apply(table, player("a"), "stake", stake(777)))
	must(t, q.Apply(table, player("b"), "stake", stake(300)))
	if v := viewText(q, table, player("b")); strings.Contains(v, "777") || strings.Contains(v, "lastq") {
		t.Fatal("stake or question leaked: " + v)
	}
	must(t, q.Apply(table, host, "ask", nil))
	must(t, q.Apply(table, player("a"), "answer", raw(map[string]string{"text": "guess"})))
	rejects(t, q.Apply(table, player("c"), "answer", raw(map[string]string{"text": "late"})))
	must(t, q.Apply(table, host, "close", nil))
	rejects(t, q.Apply(table, host, "finish", nil))
	must(t, q.Apply(table, host, "score", raw(map[string]any{"id": "a", "correct": true})))
	must(t, q.Apply(table, host, "finish", nil))
	if table.player("a").Score != 1777 || table.player("b").Score != -300 || table.player("c").Score != 0 {
		t.Fatalf("got %d %d %d", table.player("a").Score, table.player("b").Score, table.player("c").Score)
	}
}

type client struct {
	t  *testing.T
	ws *websocket.Conn
}

func dial(t *testing.T, url string) client {
	ws, _, err := websocket.DefaultDialer.Dial("ws"+strings.TrimPrefix(url, "http")+"/api/party/ws", nil)
	must(t, err)
	t.Cleanup(func() { ws.Close() })
	return client{t, ws}
}

func (c client) send(v any) { must(c.t, c.ws.WriteJSON(v)) }

func (c client) until(match func(map[string]any) bool) map[string]any {
	c.t.Helper()
	c.ws.SetReadDeadline(time.Now().Add(3 * time.Second))
	for {
		var m map[string]any
		if err := c.ws.ReadJSON(&m); err != nil {
			c.t.Fatal("message never arrived: ", err)
		}
		if match(m) {
			return m
		}
	}
}

func action(name string) func(map[string]any) bool {
	return func(m map[string]any) bool { return m["action"] == name }
}

func TestRoomCodesInUseElsewhereAreAvoided(t *testing.T) {
	refused := ""
	server := NewServer(Config{CodeTaken: func(code string) bool {
		if refused == "" {
			refused = code
		}
		return code == refused
	}})
	room, err := server.createRoom("wheel", "")
	must(t, err)
	if refused == "" || room.code == refused || !server.HasRoom(room.code) || server.HasRoom(refused) {
		t.Fatalf("got code %q after %q was refused", room.code, refused)
	}
}

func TestActivePlayerCountFollowsConnections(t *testing.T) {
	server := NewServer(Config{RoomTimeout: time.Hour})
	mux := http.NewServeMux()
	server.Register(mux)
	ts := httptest.NewServer(mux)
	defer ts.Close()
	count := func(want int) {
		t.Helper()
		for deadline := time.Now().Add(2 * time.Second); server.ActivePlayerCount() != want; time.Sleep(5 * time.Millisecond) {
			if time.Now().After(deadline) {
				t.Fatalf("expected %d active players, got %d", want, server.ActivePlayerCount())
			}
		}
	}

	hostConn := dial(t, ts.URL)
	hostConn.send(map[string]any{"action": "host_room", "game": "wheel"})
	code := hostConn.until(action("session"))["room"]
	count(0)
	guests := []client{dial(t, ts.URL), dial(t, ts.URL)}
	for _, guest := range guests {
		guest.send(map[string]any{"action": "join_room", "room": code, "name": "Ann"})
		guest.until(action("session"))
	}
	count(2)
	guests[0].ws.Close()
	count(1)
	hostConn.send(map[string]any{"action": "quit"})
	count(0)
}

func TestJoiningAgainReturnsToTheSeat(t *testing.T) {
	server := NewServer(Config{RoomTimeout: time.Hour})
	mux := http.NewServeMux()
	server.Register(mux)
	ts := httptest.NewServer(mux)
	defer ts.Close()

	hostConn := dial(t, ts.URL)
	hostConn.send(map[string]any{"action": "host_room", "game": "wheel"})
	code := hostConn.until(action("session"))["room"].(string)
	join := func(id, token any) map[string]any {
		guest := dial(t, ts.URL)
		guest.send(map[string]any{"action": "join_room", "room": code, "name": "Ann", "id": id, "token": token})
		return guest.until(action("session"))
	}
	first := join("", "")
	if again := join(first["id"], first["token"]); again["id"] != first["id"] {
		t.Fatal("joining again should return to the same seat")
	}
	if other := join("", ""); other["id"] == first["id"] {
		t.Fatal("another person with the same name should get their own seat")
	}
	if other := join(first["id"], "wrong"); other["id"] == first["id"] {
		t.Fatal("a wrong token must not open someone else's seat")
	}
	hostConn.send(map[string]any{"action": "remove_player", "id": first["id"]})
	hostConn.until(func(m map[string]any) bool {
		state, ok := m["state"].(map[string]any)
		return ok && !strings.Contains(string(raw(state["players"])), first["id"].(string))
	})
	if fresh := join(first["id"], first["token"]); fresh["id"] == first["id"] {
		t.Fatal("a removed player should get a new seat")
	}
}

func TestRoomLifecycleOverWebsocket(t *testing.T) {
	paused := false
	server := NewServer(Config{RoomTimeout: time.Hour, CreationPaused: func() bool { return paused }})
	mux := http.NewServeMux()
	server.Register(mux)
	ts := httptest.NewServer(mux)
	defer ts.Close()

	hostConn, guest := dial(t, ts.URL), dial(t, ts.URL)
	hostConn.send(map[string]any{"action": "host_room", "game": "price"})
	code := hostConn.until(action("session"))["room"].(string)

	guest.send(map[string]any{"action": "join_room", "room": strings.ToLower(code), "name": "Ann"})
	session := guest.until(action("session"))
	guest.until(action("state"))
	guest.send(map[string]any{"action": "switch_game", "game": "wheel"})
	if got := guest.until(action("error"))["code"]; got != errNotAllowed.Error() {
		t.Fatalf("players must not switch games, got %v", got)
	}

	guest.ws.Close()
	back := dial(t, ts.URL)
	back.send(map[string]any{"action": "get_back_in", "room": code, "id": session["id"], "token": "wrong"})
	back.until(action("error"))
	back.send(map[string]any{"action": "get_back_in", "room": code, "id": session["id"], "token": session["token"]})
	back.until(action("session"))

	hostConn.send(map[string]any{"action": "switch_game", "game": "quarry"})
	back.until(func(m map[string]any) bool {
		state, _ := m["state"].(map[string]any)
		return state != nil && state["game"] == "quarry" && len(state["players"].([]any)) == 1
	})

	paused = true
	other := dial(t, ts.URL)
	other.send(map[string]any{"action": "host_room", "game": "price"})
	if got := other.until(action("error"))["code"]; got != errPaused.Error() {
		t.Fatalf("got %v", got)
	}

	server.expireRooms(time.Now().Add(2 * time.Hour))
	back.until(action("quit"))
	if _, err := server.findRoom(code); err != errNoRoom {
		t.Fatal("room should have expired")
	}
}

func TestHostCanJumpBetweenRounds(t *testing.T) {
	jump := func(round int) json.RawMessage { return raw(map[string]int{"round": round}) }
	for game := range engines {
		engine, err := newEngine(game)
		must(t, err)
		table := seats("a")
		for _, round := range []int{1, 0, -1, 0} {
			must(t, engine.Apply(table, host, "goto", jump(round)))
		}
		rejects(t, engine.Apply(table, player("a"), "goto", jump(0)))
		for _, bad := range []json.RawMessage{jump(-2), jump(1000), raw(map[string]int{}), nil} {
			rejects(t, engine.Apply(table, host, "goto", bad))
		}
	}
}

func TestWheelHostCanPlayInEmptyRoom(t *testing.T) {
	table := seats()
	w := newWheel(t, table)
	rejects(t, w.Apply(table, Actor{Role: RoleBoard}, "spin", nil))
	must(t, w.Apply(table, host, "spin", nil))
	w.spin(table, 0)
	must(t, w.Apply(table, host, "letter", raw(map[string]string{"letter": "B"})))
	if !w.used['B'] || w.phase != "spin" {
		t.Fatal("the host's letter should be marked")
	}
	table.Players = seats("a").Players
	w.PlayerJoined(table, "a")
	must(t, w.Apply(table, player("a"), "spin", raw(map[string]int{"power": 50})))
}

func TestPriceCardPacks(t *testing.T) {
	for _, name := range []string{"price-magic", "price-pokemon"} {
		pack, err := Pack(name)
		must(t, err)
		p := &price{}
		must(t, p.Load(pack))
		if len(p.products) != 10 || p.credit == "" {
			t.Fatalf("%s: expected ten random cards and a credit, got %d", name, len(p.products))
		}
		seen := map[string]bool{}
		for _, card := range p.products {
			seen[card.Name+card.Blurb] = true
		}
		if len(seen) != 10 {
			t.Fatalf("%s repeats a card", name)
		}
	}
	rejects(t, (&price{}).Load([]byte(`{"rounds":2,"products":[{"name":"x","price":1}]}`)))
}

func TestPickPackStaysWithinTheGame(t *testing.T) {
	engine, err := newEngine("price")
	must(t, err)
	room := &Room{game: "price", pack: "price", engine: engine}
	must(t, room.act(host, inbound{Action: "pick_pack", Pack: "price-magic"}))
	rejects(t, room.act(player("a"), inbound{Action: "pick_pack", Pack: "price"}))
	for _, name := range []string{"", "wheel", "price-nope", "price-../wheel"} {
		rejects(t, room.act(host, inbound{Action: "pick_pack", Pack: name}))
	}
	if room.pack != "price-magic" {
		t.Fatalf("a rejected pack should change nothing, got %q", room.pack)
	}
}

func dataURL(data []byte) string {
	return "data:image/png;base64," + base64.StdEncoding.EncodeToString(data)
}

func pngOf(size int) []byte {
	return append([]byte("\x89PNG\r\n\x1a\n"), make([]byte, size-8)...)
}

func picturePack(images ...string) []byte {
	products := []map[string]any{}
	for i, image := range images {
		products = append(products, map[string]any{"name": fmt.Sprint("item", i), "price": 5, "image": image})
	}
	return raw(map[string]any{"products": products})
}

func TestPricePictures(t *testing.T) {
	for name, data := range map[string][]byte{
		"png at the limit": pngOf(maxPictureBytes), "gif": []byte("GIF89a..."), "jpeg": []byte("\xff\xd8\xff\xdb..."),
	} {
		if err := (&price{}).Load(picturePack(dataURL(data))); err != nil {
			t.Errorf("%s was rejected", name)
		}
	}
	for name, image := range map[string]string{
		"too large":  dataURL(pngOf(maxPictureBytes + 1)),
		"webp":       dataURL([]byte("RIFF....WEBPVP8 ")),
		"svg":        dataURL([]byte("<svg xmlns='http://www.w3.org/2000/svg'><script/></svg>")),
		"web link":   "https://example.com/a.png",
		"not base64": "data:image/png;base64,???",
	} {
		if (&price{}).Load(picturePack(dataURL(pngOf(20)), image)) == nil {
			t.Errorf("%s was accepted", name)
		}
	}
}

func TestHostUploadsPicturesAndPlayersFetchThem(t *testing.T) {
	server := NewServer(Config{RoomTimeout: time.Hour})
	mux := http.NewServeMux()
	server.Register(mux)
	ts := httptest.NewServer(mux)
	defer ts.Close()

	hostConn, guest := dial(t, ts.URL), dial(t, ts.URL)
	hostConn.send(map[string]any{"action": "host_room", "game": "price"})
	code := hostConn.until(action("session"))["room"].(string)
	guest.send(map[string]any{"action": "join_room", "room": code, "name": "Ann"})
	guest.until(action("session"))

	big := pngOf(maxPictureBytes)
	pack := picturePack(dataURL(big), dataURL(big), dataURL(big), dataURL(big))
	hostConn.send(map[string]any{"action": "load_pack", "payload": json.RawMessage(pack)})
	hostConn.send(map[string]any{"action": "move", "move": "next"})
	var id string
	guest.until(func(m map[string]any) bool {
		state, _ := m["state"].(map[string]any)
		view, _ := state["view"].(map[string]any)
		product, _ := view["product"].(map[string]any)
		id, _ = product["image"].(string)
		return product["name"] == "item0"
	})

	fetch := func(path string) (*http.Response, []byte) {
		res, err := http.Get(ts.URL + "/api/party/pictures/" + path)
		must(t, err)
		defer res.Body.Close()
		body, err := io.ReadAll(res.Body)
		must(t, err)
		return res, body
	}
	res, body := fetch(code + "/" + id)
	if res.StatusCode != 200 || res.Header.Get("Content-Type") != "image/png" || !bytes.Equal(body, big) {
		t.Fatalf("got %d %s, %d bytes", res.StatusCode, res.Header.Get("Content-Type"), len(body))
	}
	if res, _ := fetch(code + "/wrong"); res.StatusCode != 404 {
		t.Fatalf("got %d", res.StatusCode)
	}

	// The server may hang up before the whole message is written, so a failed write is fine here.
	_ = guest.ws.WriteJSON(map[string]any{"action": "move", "move": strings.Repeat("a", maxMessageSize)})
	guest.ws.SetReadDeadline(time.Now().Add(3 * time.Second))
	for {
		_, _, err := guest.ws.ReadMessage()
		if err == nil {
			continue
		}
		if errors.Is(err, os.ErrDeadlineExceeded) {
			t.Fatal("players should be cut off at the lower limit")
		}
		break
	}

	hostConn.send(map[string]any{"action": "quit"})
	hostConn.until(action("quit"))
	if res, _ := fetch(code + "/" + id); res.StatusCode != 404 {
		t.Fatal("pictures should go away with the room")
	}
}

func TestPricesAndGuessesRoundUp(t *testing.T) {
	for price, want := range map[float64]int{0.01: 100, 0.15: 100, 1: 100, 34.99: 3500, 35: 3500, 35.01: 3600, 1_000_000: priceMaxCents} {
		if got := (product{Price: price}).cents(); got != want {
			t.Errorf("%v: got %d, want %d", price, got, want)
		}
	}
	table := &Table{Players: []*Player{{ID: "a"}}}
	p := &price{}
	must(t, p.Load([]byte(`{"products":[{"name":"Lamp","price":34.99}]}`)))
	must(t, p.Apply(table, host, "next", nil))
	must(t, p.Apply(table, player("a"), "guess", json.RawMessage(`{"cents":3410}`)))
	must(t, p.Apply(table, host, "reveal", nil))
	if got := p.results[0]; got.Cents != 3500 || got.Points != priceMaxPoints+priceBonus {
		t.Fatalf("a guess of 34.10 should count as 35, got %+v", got)
	}
}

func TestPriceCanBeHiddenFromTheHost(t *testing.T) {
	table := seats("a")
	p := &price{}
	pack := []byte(`{"products":[{"name":"Lamp","price":77}]}`)
	must(t, p.Load(pack))
	hide := func(hidden bool) json.RawMessage { return raw(map[string]bool{"hidden": hidden}) }
	rejects(t, p.Apply(table, player("a"), "hide_price", hide(true)))
	must(t, p.Apply(table, host, "hide_price", hide(true)))
	must(t, p.Load(pack))
	must(t, p.Apply(table, host, "next", nil))
	if v := viewText(p, table, host); strings.Contains(v, "7700") {
		t.Fatal("price reached the host: " + v)
	}
	must(t, p.Apply(table, host, "hide_price", hide(false)))
	if !strings.Contains(viewText(p, table, host), "7700") {
		t.Fatal("the host should see the price again")
	}
	must(t, p.Apply(table, host, "hide_price", hide(true)))
	must(t, p.Apply(table, host, "reveal", nil))
	if !strings.Contains(viewText(p, table, host), "7700") {
		t.Fatal("the reveal should show the price to the host")
	}
}

func TestPhraseCanBeHiddenFromTheHost(t *testing.T) {
	table := seats("a")
	w := &wheel{}
	pack := []byte(`{"puzzles":[{"hint":"Food","phrase":"Lemon pie"}]}`)
	must(t, w.Load(pack))
	hide := func(hidden bool) json.RawMessage { return raw(map[string]bool{"hidden": hidden}) }
	rejects(t, w.Apply(table, player("a"), "hide_phrase", hide(true)))
	must(t, w.Apply(table, host, "hide_phrase", hide(true)))
	must(t, w.Load(pack))
	must(t, w.Apply(table, host, "next", nil))
	if v := viewText(w, table, host); strings.Contains(v, "Lemon") {
		t.Fatal("phrase reached the host: " + v)
	}
	must(t, w.Apply(table, host, "hide_phrase", hide(false)))
	if !strings.Contains(viewText(w, table, host), "Lemon pie") {
		t.Fatal("the host should see the phrase again")
	}
	must(t, w.Apply(table, host, "hide_phrase", hide(true)))
	must(t, w.Apply(table, host, "reveal", nil))
	if strings.Contains(viewText(w, table, host), `"hidden":true`) {
		t.Fatal("the reveal should show every letter to the host")
	}
}

func TestWheelPowerDecidesTheWedge(t *testing.T) {
	table := seats("a")
	for power := 1; power <= maxSpinPower; power++ {
		if step := travel(power) - travel(power-1); step < 0 {
			t.Fatalf("more power should never turn the wheel less, %d went back by %d", power, step)
		}
	}
	for _, power := range []int{0, 40, 100} {
		seen := map[int]bool{}
		for range 200 {
			w := newWheel(t, table)
			w.turned = 7
			must(t, w.Apply(table, player("a"), "spin", raw(map[string]int{"power": power})))
			if (w.wedge+w.turned)%len(wedges) != 0 || w.power != power || w.turned <= 7 {
				t.Fatalf("the wedge should match how far the wheel turned: %d after %d", w.wedge, w.turned)
			}
			seen[w.turned] = true
		}
		if len(seen) != 3 {
			t.Fatalf("power %d should land on its wedge or a neighbour, got %d results", power, len(seen))
		}
	}
	w := newWheel(t, table)
	for _, bad := range []json.RawMessage{nil, raw(map[string]int{}), raw(map[string]int{"power": -1}), raw(map[string]int{"power": 101}), []byte(`{"power":"9"}`)} {
		rejects(t, w.Apply(table, player("a"), "spin", bad))
	}
	if w.spins != 0 {
		t.Fatal("a rejected spin should not turn the wheel")
	}
	must(t, w.Apply(table, host, "spin", nil))
	if w.power != randomPower || (w.wedge+w.turned)%len(wedges) != 0 {
		t.Fatal("the host's spin should be random")
	}
}

func TestPriceNearMissesAndReplays(t *testing.T) {
	for _, c := range []struct {
		guess, actual int
		bonus         bool
	}{{1800, 1900, true}, {200, 100, false}, {33000, 32500, true}, {1700, 1900, false}} {
		if _, bonus := scoreGuess(c.guess, c.actual); bonus != c.bonus {
			t.Errorf("%d for %d: bonus should be %v", c.guess, c.actual, c.bonus)
		}
	}
	table := seats("a", "b", "gone")
	table.player("gone").Connected = false
	p := &price{}
	must(t, p.Load([]byte(`{"products":[{"name":"Lamp","price":20},{"name":"Rug","price":90}]}`)))
	jump := func(round int) { must(t, p.Apply(table, host, "goto", raw(map[string]int{"round": round}))) }
	jump(0)
	must(t, p.Apply(table, player("a"), "guess", raw(map[string]int{"cents": 2000})))
	must(t, p.Apply(table, host, "reveal", nil))
	if len(p.results) != 2 || !p.results[1].Skipped || p.results[1].ID != "b" {
		t.Fatalf("a player without a guess should be listed last, got %v", p.results)
	}
	jump(1)
	jump(0)
	if p.phase != "reveal" || len(p.results) != 2 {
		t.Fatal("going back should show the result again")
	}
	rejects(t, p.Apply(table, player("a"), "guess", raw(map[string]int{"cents": 2000})))
	rejects(t, p.Apply(table, host, "reveal", nil))
	if table.player("a").Score != 1500 {
		t.Fatalf("an item should pay once, got %d", table.player("a").Score)
	}
}

func TestQuarryHostCanTakeThingsBack(t *testing.T) {
	table := seats("a", "b")
	q := newQuarry(t)
	pick := raw(map[string]int{"seam": 0, "gem": 0})
	judge := func(correct bool) { must(t, q.Apply(table, host, "judge", raw(map[string]bool{"correct": correct}))) }
	board := raw(map[string]int{"round": 0})

	must(t, q.Apply(table, host, "pick", pick))
	must(t, q.Apply(table, host, "goto", board))
	must(t, q.Apply(table, host, "pick", pick))
	rejects(t, q.Apply(table, host, "undo", nil))
	must(t, q.Apply(table, host, "open", nil))
	must(t, q.Apply(table, player("a"), "buzz", nil))
	judge(false)
	must(t, q.Apply(table, host, "undo", nil))
	if table.player("a").Score != 0 || q.phase != "answering" || q.buzzed != "a" || q.locked["a"] {
		t.Fatal("undo should put the wrong answer back to be judged")
	}
	judge(true)
	must(t, q.Apply(table, host, "undo", nil))
	if table.player("a").Score != 0 || q.picker != "" || q.winner != "" {
		t.Fatal("undo should take back a right answer")
	}
	must(t, q.Apply(table, host, "release", nil))
	if q.phase != "open" || q.locked["a"] || table.player("a").Score != 0 {
		t.Fatal("releasing the buzzer should cost nothing")
	}
	must(t, q.Apply(table, player("a"), "buzz", nil))
	judge(false)
	must(t, q.Apply(table, player("b"), "buzz", nil))
	rejects(t, q.Apply(table, host, "undo", nil))
	must(t, q.Apply(table, host, "goto", board))
	rejects(t, q.Apply(table, host, "pick", pick))
}

func TestQuarryLastDigKeepsStakesAndDrafts(t *testing.T) {
	table := seats("a", "b")
	q := newQuarry(t)
	dig := raw(map[string]int{"round": 1})
	must(t, q.Apply(table, host, "goto", dig))
	for _, id := range []string{"a", "b"} {
		must(t, q.Apply(table, player(id), "stake", raw(map[string]int{"amount": 200})))
	}
	must(t, q.Apply(table, host, "goto", dig))
	must(t, q.Apply(table, host, "goto", raw(map[string]int{"round": 0})))
	must(t, q.Apply(table, host, "goto", dig))
	if q.phase != "stake" || len(q.entries) != 2 {
		t.Fatal("stakes should survive leaving the last dig")
	}
	must(t, q.Apply(table, host, "ask", nil))
	must(t, q.Apply(table, player("a"), "draft", raw(map[string]string{"text": " lasta "})))
	must(t, q.Apply(table, host, "close", nil))
	if !q.entries["a"].Answered || q.entries["a"].Answer != "lasta" || table.player("b").Score != -200 {
		t.Fatal("a draft should count as the answer when time is up")
	}
	if strings.Contains(viewText(q, table, player("b")), `"answer":"lasta"`) {
		t.Fatal("the answer should stay hidden until everyone is judged")
	}
	score := raw(map[string]any{"id": "a", "correct": false})
	must(t, q.Apply(table, host, "score", score))
	must(t, q.Apply(table, host, "unscore", raw(map[string]string{"id": "a"})))
	must(t, q.Apply(table, host, "score", raw(map[string]any{"id": "a", "correct": true})))
	if table.player("a").Score != 200 || !strings.Contains(viewText(q, table, player("b")), `"answer":"lasta"`) {
		t.Fatalf("got %d", table.player("a").Score)
	}
}

func TestQuarryDrawsTopics(t *testing.T) {
	pack, err := Pack("quarry")
	must(t, err)
	q := &quarry{}
	must(t, q.Load(pack))
	if len(q.seams) != 5 {
		t.Fatalf("expected five topics, got %d", len(q.seams))
	}
}

func TestQuittingKeepsASeatWithPoints(t *testing.T) {
	engine, err := newEngine("price")
	must(t, err)
	room := &Room{game: "price", pack: "price", engine: engine, table: *seats("Ann", "Bo")}
	room.table.player("Ann").Score = 700
	room.leave("Ann")
	room.leave("Bo")
	if len(room.table.Players) != 1 || room.table.Players[0].Connected {
		t.Fatal("only the player with points should keep a seat")
	}
	if name := room.table.uniqueName("ann"); name != "ann 2" {
		t.Fatalf("got %q", name)
	}
	room.table.Players[0].Name = "Maximilianus"
	if name := room.table.uniqueName("Maximilianus"); name != "Maximilian 2" {
		t.Fatalf("got %q", name)
	}
	rejects(t, room.act(player("Ann"), inbound{Action: "replay"}))
	must(t, room.act(host, inbound{Action: "replay"}))
	if room.table.Players[0].Score != 0 {
		t.Fatal("a new game should start from zero")
	}
	must(t, room.act(host, inbound{Action: "load_pack", Payload: []byte(`{"products":[{"name":"Lamp","price":20}]}`)}))
	must(t, room.act(host, inbound{Action: "replay"}))
	if engine.(*price).products[0].Name != "Lamp" {
		t.Fatal("playing again should keep the host's own pack")
	}
}

func TestRandomDecksMixPrices(t *testing.T) {
	cards, order := []cardInfo{}, []int{}
	for i := range 400 {
		cents := 300
		if i%20 == 0 {
			cents = []int{2000, 9000, 30000}[i/20%3]
		}
		cards, order = append(cards, cardInfo{Ref: fmt.Sprint(i), Cents: cents}), append(order, i)
	}
	cheap := 0
	for _, card := range spread(cards, order, 10) {
		if card.Cents < 1000 {
			cheap++
		}
	}
	if cheap > 4 {
		t.Fatalf("a deck of ten should not hold %d cheap cards", cheap)
	}
	if got := len(spread(cards[1:3], []int{0, 1}, 10)); got != 2 {
		t.Fatalf("a short list should be used up, got %d", got)
	}
}

func TestWheelSolvedPuzzlesStaySolved(t *testing.T) {
	table := seats("a", "b")
	w := newWheel(t, table)
	must(t, w.Apply(table, player("a"), "solve", raw(map[string]string{"text": "cafe bee"})))
	must(t, w.Apply(table, host, "next", nil))
	must(t, w.Apply(table, host, "goto", raw(map[string]int{"round": 0})))
	if w.phase != "solved" || w.winner != "a" {
		t.Fatal("going back should show the solved puzzle")
	}
	rejects(t, w.Apply(table, player("b"), "solve", raw(map[string]string{"text": "cafe bee"})))
	must(t, w.Apply(table, host, "next", nil))
	if w.phase != "spin" || w.turn == "" {
		t.Fatal("the next puzzle should open as usual")
	}
}

func TestWheelIgnoresADoubleTapOnALetter(t *testing.T) {
	table := seats("a")
	w := newWheel(t, table)
	w.spin(table, 0)
	letter := raw(map[string]string{"letter": "B"})
	must(t, w.Apply(table, player("a"), "letter", letter))
	bank := w.bank["a"]
	must(t, w.Apply(table, player("a"), "letter", letter))
	rejects(t, w.Apply(table, player("a"), "letter", raw(map[string]string{"letter": "C"})))
	if w.bank["a"] != bank {
		t.Fatal("a double tap should pay once")
	}
}

func TestOnlyTheHostHidesTheCharacters(t *testing.T) {
	engine, err := newEngine("price")
	must(t, err)
	room := &Room{game: "price", engine: engine}
	hide := inbound{Action: "hide_characters", Hidden: true}
	rejects(t, room.act(Actor{Role: RolePlayer, ID: "a"}, hide))
	if room.charactersHidden {
		t.Fatal("a player hid the characters")
	}
	must(t, room.act(Actor{Role: RoleHost}, hide))
	must(t, room.act(Actor{Role: RoleHost}, inbound{Action: "pick_pack", Pack: "price-magic"}))
	if !room.charactersHidden {
		t.Fatal("the choice should outlive a change of pack")
	}
	must(t, room.act(Actor{Role: RoleHost}, inbound{Action: "hide_characters"}))
	if room.charactersHidden {
		t.Fatal("the characters did not come back")
	}
	rejects(t, room.act(Actor{Role: RolePlayer, ID: "a"}, inbound{Action: "hide_mascot", Hidden: true}))
	must(t, room.act(Actor{Role: RoleHost}, inbound{Action: "hide_mascot", Hidden: true}))
	if !room.mascotHidden || room.charactersHidden {
		t.Fatal("the mascot should be hidden on its own")
	}
}

func TestWheelRevealedPuzzlesStayRevealed(t *testing.T) {
	table := seats("a")
	w := newWheel(t, table)
	must(t, w.Apply(table, host, "reveal", nil))
	must(t, w.Apply(table, host, "next", nil))
	must(t, w.Apply(table, host, "goto", raw(map[string]int{"round": 0})))
	if w.phase != "solved" || w.winner != "" || w.event != "" {
		t.Fatalf("everyone has seen this phrase, got %s by %q (%s)", w.phase, w.winner, w.event)
	}
	rejects(t, w.Apply(table, player("a"), "solve", raw(map[string]string{"text": "cafe bee"})))
}

func TestQuittingKeepsUnsolvedWheelPoints(t *testing.T) {
	table := seats("a", "b")
	w := newWheel(t, table)
	room := &Room{game: "wheel", engine: w, table: *table}
	w.bank["a"] = 2000
	room.leave("a")
	room.leave("b")
	if len(room.table.Players) != 1 || w.bank["a"] != 2000 {
		t.Fatal("points in the bank should keep the seat")
	}
}

func TestPlayingAgainDrawsFromTheWholePack(t *testing.T) {
	for game, pack := range map[string]string{
		"wheel":  `{"rounds":1,"puzzles":[{"phrase":"one"},{"phrase":"two"}]}`,
		"price":  `{"rounds":1,"products":[{"name":"one","price":1},{"name":"two","price":2}]}`,
		"quarry": `{"topics":1,"seams":[{"name":"one","gems":[{"question":"q","answer":"a"}]},{"name":"two","gems":[{"question":"q","answer":"a"}]}],"last":{"question":"q","answer":"a"}}`,
	} {
		engine, err := newEngine(game)
		must(t, err)
		must(t, engine.Load([]byte(pack)))
		seen := map[string]bool{}
		for range 60 {
			engine.Restart()
			switch e := engine.(type) {
			case *wheel:
				seen[e.puzzles[0].Phrase] = len(e.puzzles) == 1
			case *price:
				seen[e.products[0].Name] = len(e.products) == 1
			case *quarry:
				seen[e.seams[0].Name] = len(e.seams) == 1
			}
		}
		if !seen["one"] || !seen["two"] {
			t.Fatalf("%s: got %v", game, seen)
		}
	}
}
