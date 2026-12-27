package party

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

const tinyPNG = "\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR"

func fakeCards(t *testing.T) (*cardStore, *atomic.Int32) {
	t.Helper()
	var images atomic.Int32
	mux := http.NewServeMux()
	upstream := httptest.NewServer(mux)
	t.Cleanup(upstream.Close)
	text := func(path, body string) {
		mux.HandleFunc("GET "+path, func(w http.ResponseWriter, _ *http.Request) { w.Write([]byte(body)) })
	}
	text("/cards", `[
		{"id":"base1-4","name":"Charizard","image":"`+upstream.URL+`/img/base1/4"},
		{"id":"base1-5","name":"Clefairy","image":"`+upstream.URL+`/img/base1/5"},
		{"id":"base1-6","name":"Charizard elsewhere","image":"http://evil.example/6"},
		{"id":"A1-001","name":"Charizard digital","image":"`+upstream.URL+`/img/A1/001"}]`)
	text("/sets", `[{"id":"base1","name":"Base Set"},{"id":"A1","name":"Pocket"}]`)
	text("/series/tcgp", `{"sets":[{"id":"A1"}]}`)
	text("/sets/base1", `{"releaseDate":"1999-01-09"}`)
	text("/cards/base1-4", `{"rarity":"Rare","set":{"id":"base1"},"pricing":{"tcgplayer":{"unit":"USD","holofoil":{"marketPrice":1019.67}}}}`)
	text("/cards/base1-5", `{"rarity":"None","set":{"id":"base1"},"pricing":{"tcgplayer":null}}`)
	mux.HandleFunc("GET /img/", func(w http.ResponseWriter, _ *http.Request) {
		images.Add(1)
		w.Write([]byte(tinyPNG))
	})
	store := newCardStore()
	store.tcgdex, store.tcgdexImages, store.gatherer = upstream.URL, upstream.URL+"/img/", upstream.URL+"/img/"
	return store, &images
}

func TestMagicSearch(t *testing.T) {
	list, err := newCardStore().list("magic")
	must(t, err)
	if len(list.cards) < 50_000 {
		t.Fatalf("the index looks incomplete: %d", len(list.cards))
	}
	for query, want := range map[string]string{
		"jace, the mind": "Jace, the Mind Sculptor", "gaeas cradle": "Gaea's Cradle", "LIGHTNING BOLT": "Lightning Bolt",
	} {
		found := list.search(query)
		if len(found) == 0 || found[0].Name != want || len(found) > maxCardResults {
			t.Fatalf("%q: got %v", query, found)
		}
	}
	if found := list.search("lightning bolt alpha"); len(found) != 1 || found[0].Ref != "magic:209" {
		t.Fatalf("a set name should narrow it down, got %v", found)
	}
	for _, query := range []string{"", "  ,", "zzzzqqq"} {
		if len(list.search(query)) != 0 {
			t.Fatalf("%q should find nothing", query)
		}
	}
}

func TestPokemonLookup(t *testing.T) {
	store, images := fakeCards(t)
	list, err := store.list("pokemon")
	must(t, err)
	if found := list.search("char"); len(found) != 1 || found[0].Ref != "pokemon:base1-4" {
		t.Fatalf("digital cards and foreign pictures should be left out, got %v", found)
	}
	card, err := store.lookup("pokemon:base1-4")
	must(t, err)
	if card.Cents != 101967 || card.product()["blurb"] != "Base Set, 1999. Rare." {
		t.Fatalf("got %+v", card)
	}
	for range 3 {
		pic, err := store.image("pokemon:base1-4")
		must(t, err)
		if pic.mime != "image/png" {
			t.Fatalf("got %s", pic.mime)
		}
	}
	if images.Load() != 1 {
		t.Fatalf("the picture should be fetched once, not %d times", images.Load())
	}
	for _, ref := range []string{"", "pokemon:base1-6", "pokemon:../sets", "magic:1/../2", "magic:999999999", "other:1"} {
		if _, err := store.image(ref); err == nil {
			t.Fatalf("%q should be refused", ref)
		}
	}
}

func TestCardRoutes(t *testing.T) {
	store, _ := fakeCards(t)
	mux := http.NewServeMux()
	store.register(mux)
	get := func(path string) *httptest.ResponseRecorder {
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, httptest.NewRequest("GET", path, nil))
		return w
	}
	var pack struct {
		Credit   string
		Products []product
	}
	w := get("/api/party/cards/magic?random=500")
	must(t, json.Unmarshal(w.Body.Bytes(), &pack))
	if len(pack.Products) != maxRandomCards || !strings.Contains(pack.Credit, "MTGJSON") {
		t.Fatalf("got %d cards, credit %q", len(pack.Products), pack.Credit)
	}
	for _, card := range pack.Products {
		if card.cents() < minRandomCents {
			t.Fatalf("%s is too cheap", card.Name)
		}
	}
	for path, want := range map[string]int{
		"/api/party/cards/magic?q=bolt":         200,
		"/api/party/cards/chess?q=bolt":         404,
		"/api/party/card/pokemon:base1-4":       200,
		"/api/party/card/pokemon:base1-5":       404,
		"/api/party/card/pokemon:base1-4/image": 200,
		"/api/party/cards/pokemon?random=1":     200,
		"/api/party/cards/pokemon?random=5":     502,
		"/api/party/card/pokemon:unknown1-1":    404,
	} {
		if w := get(path); w.Code != want {
			t.Errorf("%s: got %d, want %d", path, w.Code, want)
		}
	}
}

// Set PARTY_LIVE_CARDS=1 to check the real card sites.
func TestLiveCards(t *testing.T) {
	if os.Getenv("PARTY_LIVE_CARDS") == "" {
		t.Skip("needs the internet")
	}
	store := newCardStore()
	for _, name := range []string{"price-magic", "price-pokemon"} {
		data, err := Pack(name)
		must(t, err)
		var pack struct{ Products []struct{ Name, Card string } }
		must(t, json.Unmarshal(data, &pack))
		for _, card := range pack.Products {
			pic, err := store.image(card.Card)
			if err != nil {
				t.Errorf("%s: %v", card.Name, err)
				continue
			}
			t.Log(card.Name, pic.mime, len(pic.data))
		}
	}
	cards, err := store.random("pokemon", 10)
	must(t, err)
	t.Log(cards)
}

func TestCardPicturesInARoom(t *testing.T) {
	server := NewServer(Config{})
	server.cards, _ = fakeCards(t)
	room, err := server.createRoom("price", "price-pokemon")
	must(t, err)
	if room.pack != "price-pokemon" {
		t.Fatalf("got pack %q", room.pack)
	}
	for _, name := range []string{"wheel", "price-nope"} {
		if _, err := server.createRoom("price", name); err == nil {
			t.Fatalf("%q should be refused", name)
		}
	}
	must(t, room.engine.Load([]byte(`{"products":[{"name":"x","price":1,"card":"pokemon:base1-4"}]}`)))
	must(t, room.engine.Apply(&room.table, host, "next", nil))
	view, _ := json.Marshal(room.engine.View(&room.table, player("a")))
	if strings.Contains(string(view), "base1-4") {
		t.Fatalf("players should not get the card id, which the lookup would turn into a price: %s", view)
	}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/party/pictures/{room}/{id}", server.servePicture)
	for id := range room.engine.(*price).pictures {
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, httptest.NewRequest("GET", "/api/party/pictures/"+room.code+"/"+id, nil))
		if w.Code != 200 || w.Body.String() != tinyPNG {
			t.Fatalf("got %d", w.Code)
		}
	}
	rejects(t, room.engine.Load([]byte(`{"products":[{"name":"x","price":1,"card":"https://example.com"}]}`)))
}

func TestPriceKnowsWhichCardsAreInPlay(t *testing.T) {
	for pack, want := range map[string]string{
		`{"products":[{"name":"a","price":1,"card":"magic:1"},{"name":"b","price":1,"card":"magic:2"}]}`:         "magic",
		`{"products":[{"name":"a","price":1,"card":"pokemon:base1-4"}]}`:                                         "pokemon",
		`{"products":[{"name":"a","price":1,"card":"magic:1"},{"name":"b","price":1,"card":"pokemon:base1-4"}]}`: "",
		`{"products":[{"name":"a","price":1,"card":"magic:1"},{"name":"b","price":1}]}`:                          "",
		// One random item from a mixed pack must not pass for a pack of cards.
		`{"rounds":1,"products":[{"name":"a","price":1,"card":"magic:1"},{"name":"b","price":1,"card":"pokemon:base1-4"}]}`: "",
	} {
		p := &price{}
		must(t, p.Load([]byte(pack)))
		if p.cards != want {
			t.Errorf("%s: got %q", pack, p.cards)
		}
	}
}

func TestOldCardsOutliveAnOutage(t *testing.T) {
	store, images := fakeCards(t)
	_, err := store.image("pokemon:base1-4")
	must(t, err)
	store.tcgdex, store.tcgdexImages = "http://127.0.0.1:1", "http://127.0.0.1:1/"
	for _, item := range store.lists.items {
		item.at = item.at.Add(-2 * cardTTL)
	}
	picture, err := store.image("pokemon:base1-4")
	must(t, err)
	if string(picture.data) != tinyPNG || images.Load() != 1 {
		t.Fatal("the picture in memory should be used")
	}
	for _, item := range store.lists.items {
		if left := cardTTL - time.Since(item.at); left <= 0 || left > cardRetry {
			t.Fatalf("the list should be refreshed again soon, not in %v", left)
		}
	}
}
