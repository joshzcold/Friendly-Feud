package party

import (
	"bytes"
	"compress/gzip"
	"context"
	_ "embed"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"math"
	"math/rand"
	"net/http"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode"

	"golang.org/x/text/unicode/norm"
)

const (
	maxCardResults   = 24
	printingsPerName = 3
	manyNames        = 6 // from here on, each name is listed once to leave room for the others
	maxRandomCards   = 20
	minRandomCents   = 200
	maxRandomTries   = 12 // cards looked up for each one wanted, as many have no price
	cardTTL          = 12 * time.Hour
	cardRetry        = 5 * time.Minute // how long an old result is used before trying to refresh it again
	userAgent        = "party-price-game/1.0"
)

var (
	errNoCard = errors.New("card not found")
	cardRef   = regexp.MustCompile(`^(magic:[0-9]{1,9}|pokemon:[A-Za-z0-9.]{1,20}-[A-Za-z0-9]{1,12})$`)

	//go:embed cards/magic.json.gz
	magicIndex []byte
)

// cardInfo is one printing. Cents is 0 when the price is only known after looking the card up.
type cardInfo struct {
	Ref    string `json:"card"`
	Name   string `json:"name"`
	Set    string `json:"set"`
	Year   string `json:"year"`
	Rarity string `json:"rarity"`
	Cents  int    `json:"cents,omitempty"`

	image string
	name  string
	words string
}

func (c cardInfo) product() map[string]any {
	blurb := c.Set
	if c.Year != "" {
		blurb += ", " + c.Year
	}
	blurb += "."
	if c.Rarity != "" {
		blurb += " " + strings.ToUpper(c.Rarity[:1]) + c.Rarity[1:] + "."
	}
	return map[string]any{"name": c.Name, "blurb": blurb, "icon": "🃏", "card": c.Ref, "price": float64(c.Cents) / 100}
}

type cardList struct {
	credit string
	cards  []cardInfo
	byRef  map[string]int
}

func newCardList(credit string, cards []cardInfo) *cardList {
	list := &cardList{credit, cards, make(map[string]int, len(cards))}
	for i := range cards {
		cards[i].name = plain(cards[i].Name)
		cards[i].words = " " + cards[i].name + " " + plain(cards[i].Set+" "+cards[i].Year)
		list.byRef[cards[i].Ref] = i
	}
	return list
}

func (l *cardList) find(ref string) (cardInfo, bool) {
	i, ok := l.byRef[ref]
	if !ok {
		return cardInfo{}, false
	}
	return l.cards[i], true
}

// plain drops case, accents and punctuation, so "jotun" finds "Jötun" and "gaeas" finds "Gaea's".
func plain(s string) string {
	var b strings.Builder
	for _, r := range norm.NFD.String(strings.ToLower(s)) {
		switch {
		case unicode.IsLetter(r) || unicode.IsDigit(r):
			b.WriteRune(r)
		case unicode.IsSpace(r) || r == '-' || r == '/':
			b.WriteByte(' ')
		}
	}
	return strings.Join(strings.Fields(b.String()), " ")
}

// search needs every word to start a word of the card's name, set or year, so "bolt alpha" narrows down the printing.
func (l *cardList) search(query string) []cardInfo {
	query = plain(query)
	words := strings.Fields(query)
	if len(words) == 0 {
		return []cardInfo{}
	}
	type match struct{ rank, index int }
	matches := []match{}
next:
	for i, card := range l.cards {
		for _, word := range words {
			if !strings.Contains(card.words, " "+word) {
				continue next
			}
		}
		rank := 3
		switch {
		case card.name == query:
			rank = 0
		case strings.HasPrefix(card.name, query):
			rank = 1
		case strings.Contains(" "+card.name, " "+words[0]):
			rank = 2
		}
		matches = append(matches, match{rank, i})
	}
	sort.SliceStable(matches, func(a, b int) bool {
		x, y := matches[a], matches[b]
		if x.rank != y.rank {
			return x.rank < y.rank
		}
		// Inside a name, the best known cards are nearly always the dearest: "lotus" should offer Black Lotus early.
		if x.rank == 2 && l.cards[x.index].Cents != l.cards[y.index].Cents {
			return l.cards[x.index].Cents > l.cards[y.index].Cents
		}
		if l.cards[x.index].name != l.cards[y.index].name {
			return l.cards[x.index].name < l.cards[y.index].name
		}
		return l.cards[x.index].Cents > l.cards[y.index].Cents
	})
	starting := map[string]bool{}
	for _, m := range matches {
		if m.rank == 1 {
			starting[l.cards[m.index].name] = true
		}
	}
	limit := printingsPerName
	if len(starting) > manyNames {
		limit = 1
	}
	found, printings := []cardInfo{}, map[string]int{}
	for _, m := range matches {
		card := l.cards[m.index]
		if printings[card.name]++; (m.rank == 1 || m.rank == 2) && printings[card.name] > limit {
			continue
		}
		if found = append(found, card); len(found) == maxCardResults {
			break
		}
	}
	return found
}

func loadMagic(packed []byte) (*cardList, error) {
	reader, err := gzip.NewReader(bytes.NewReader(packed))
	if err != nil {
		return nil, err
	}
	var index struct {
		Date  string      `json:"date"`
		Sets  [][2]string `json:"sets"`
		Cards []struct {
			Name   string `json:"n"`
			Set    int    `json:"s"`
			Rarity string `json:"r"`
			ID     int    `json:"i"`
			Cents  int    `json:"c"`
		} `json:"cards"`
	}
	if err := json.NewDecoder(reader).Decode(&index); err != nil {
		return nil, err
	}
	cards := make([]cardInfo, len(index.Cards))
	for i, c := range index.Cards {
		cards[i] = cardInfo{
			Ref: "magic:" + strconv.Itoa(c.ID), Name: c.Name, Set: index.Sets[c.Set][0], Year: index.Sets[c.Set][1],
			Rarity: c.Rarity, Cents: c.Cents,
		}
	}
	return newCardList("TCGplayer market prices via MTGJSON, "+index.Date+". Unofficial. Not endorsed by Wizards of the Coast.", cards), nil
}

// memo keeps recent results and makes callers that want the same thing share one request.
// When a result is too old and cannot be fetched again, the old one stays in use.
type memo[T any] struct {
	mu    sync.Mutex
	max   int
	items map[string]*memoItem[T]
}

type memoItem[T any] struct {
	done  chan struct{}
	at    time.Time
	value T
	err   error
}

func newMemo[T any](max int) *memo[T] { return &memo[T]{max: max, items: map[string]*memoItem[T]{}} }

func (m *memo[T]) get(key string, load func() (T, error)) (T, error) {
	m.mu.Lock()
	item := m.items[key]
	last := item
	if item != nil && time.Since(item.at) < cardTTL {
		m.mu.Unlock()
		<-item.done
		return item.value, item.err
	}
	if len(m.items) >= m.max {
		oldest := ""
		for k, v := range m.items {
			if oldest == "" || v.at.Before(m.items[oldest].at) {
				oldest = k
			}
		}
		delete(m.items, oldest)
	}
	item = &memoItem[T]{done: make(chan struct{}), at: time.Now()}
	m.items[key] = item
	m.mu.Unlock()

	item.value, item.err = load()
	if item.err != nil && last != nil {
		if <-last.done; last.err == nil {
			item.value, item.err = last.value, nil
			m.mu.Lock()
			item.at = time.Now().Add(cardRetry - cardTTL)
			m.mu.Unlock()
		}
	}
	close(item.done)
	if item.err != nil {
		m.mu.Lock()
		if m.items[key] == item {
			delete(m.items, key)
		}
		m.mu.Unlock()
	}
	return item.value, item.err
}

type cardStore struct {
	gatherer, tcgdex, tcgdexImages string

	client  *http.Client
	slots   chan struct{}
	magic   func() (*cardList, error)
	lists   *memo[*cardList]
	details *memo[cardInfo]
	images  *memo[picture]
}

func newCardStore() *cardStore {
	return &cardStore{
		gatherer:     "https://gatherer.wizards.com/Handlers/Image.ashx?type=card&multiverseid=",
		tcgdex:       "https://api.tcgdex.net/v2/en",
		tcgdexImages: "https://assets.tcgdex.net/",
		client:       &http.Client{Timeout: 15 * time.Second},
		slots:        make(chan struct{}, 8),
		magic:        sync.OnceValues(func() (*cardList, error) { return loadMagic(magicIndex) }),
		lists:        newMemo[*cardList](1),
		details:      newMemo[cardInfo](2000),
		images:       newMemo[picture](300),
	}
}

func (s *cardStore) fetch(url string, limit int64) ([]byte, error) {
	s.slots <- struct{}{}
	defer func() { <-s.slots }()
	request, err := http.NewRequestWithContext(context.Background(), http.MethodGet, url, nil)
	if err != nil {
		return nil, err
	}
	request.Header.Set("User-Agent", userAgent)
	response, err := s.client.Do(request)
	if err != nil {
		return nil, err
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("%s answered %d", request.URL.Host, response.StatusCode)
	}
	data, err := io.ReadAll(io.LimitReader(response.Body, limit+1))
	if err == nil && int64(len(data)) > limit {
		err = fmt.Errorf("%s sent too much", request.URL.Host)
	}
	return data, err
}

func (s *cardStore) fetchJSON(path string, into any) error {
	data, err := s.fetch(s.tcgdex+path, 16<<20)
	if err != nil {
		return err
	}
	return json.Unmarshal(data, into)
}

func (s *cardStore) list(kind string) (*cardList, error) {
	if kind == "magic" {
		return s.magic()
	}
	return s.lists.get(kind, s.loadPokemon)
}

func (s *cardStore) loadPokemon() (*cardList, error) {
	var cards []struct{ ID, Name, Image string }
	var sets []struct{ ID, Name string }
	var digital struct{ Sets []struct{ ID string } }
	var wait sync.WaitGroup
	failed := make([]error, 3)
	for i, request := range []struct {
		path string
		into any
	}{{"/cards", &cards}, {"/sets", &sets}, {"/series/tcgp", &digital}} {
		wait.Go(func() { failed[i] = s.fetchJSON(request.path, request.into) })
	}
	wait.Wait()
	if err := errors.Join(failed...); err != nil {
		return nil, err
	}
	names := map[string]string{}
	for _, set := range sets {
		names[set.ID] = set.Name
	}
	for _, set := range digital.Sets {
		delete(names, set.ID)
	}
	list := []cardInfo{}
	for _, card := range cards {
		ref := "pokemon:" + card.ID
		cut := strings.LastIndex(card.ID, "-")
		if cut < 0 || names[card.ID[:cut]] == "" || !strings.HasPrefix(card.Image, s.tcgdexImages) || !cardRef.MatchString(ref) {
			continue
		}
		list = append(list, cardInfo{Ref: ref, Name: card.Name, Set: names[card.ID[:cut]], image: card.Image})
	}
	credit := "TCGplayer market prices via TCGdex, " + time.Now().UTC().Format(time.DateOnly) + ". Unofficial. Not endorsed by Nintendo or The Pokémon Company."
	return newCardList(credit, list), nil
}

// lookup returns a card with its price. Only cards from the list are accepted, so nobody can steer what the server fetches.
func (s *cardStore) lookup(ref string) (cardInfo, error) {
	kind, id, _ := strings.Cut(ref, ":")
	if !cardRef.MatchString(ref) {
		return cardInfo{}, errNoCard
	}
	list, err := s.list(kind)
	if err != nil {
		return cardInfo{}, err
	}
	card, ok := list.find(ref)
	if !ok {
		return cardInfo{}, errNoCard
	}
	if kind == "magic" {
		return card, nil
	}
	return s.details.get(ref, func() (cardInfo, error) {
		var detail struct {
			Rarity  string
			Set     struct{ ID string }
			Pricing struct{ Tcgplayer map[string]json.RawMessage }
		}
		if err := s.fetchJSON("/cards/"+id, &detail); err != nil {
			return card, err
		}
		if detail.Rarity != "None" {
			card.Rarity = detail.Rarity
		}
		for _, finish := range []string{"holofoil", "unlimited-holofoil", "normal", "unlimited", "reverse-holofoil"} {
			var price struct{ MarketPrice float64 }
			if json.Unmarshal(detail.Pricing.Tcgplayer[finish], &price) == nil && price.MarketPrice > 0 {
				card.Cents = int(math.Round(price.MarketPrice * 100))
				break
			}
		}
		var set struct{ ReleaseDate string }
		if s.fetchJSON("/sets/"+detail.Set.ID, &set) == nil && len(set.ReleaseDate) >= 4 {
			card.Year = set.ReleaseDate[:4]
		}
		return card, nil
	})
}

func (s *cardStore) image(ref string) (picture, error) {
	kind, id, _ := strings.Cut(ref, ":")
	if !cardRef.MatchString(ref) {
		return picture{}, errNoCard
	}
	list, err := s.list(kind)
	if err != nil {
		return picture{}, err
	}
	card, ok := list.find(ref)
	if !ok {
		return picture{}, errNoCard
	}
	return s.images.get(ref, func() (picture, error) {
		url := s.gatherer + id
		if kind == "pokemon" {
			url = card.image + "/high.webp"
		}
		data, err := s.fetch(url, maxPictureBytes)
		if err != nil {
			return picture{}, err
		}
		mime := http.DetectContentType(data)
		if !strings.HasPrefix(mime, "image/") {
			return picture{}, fmt.Errorf("%s has no picture", ref)
		}
		return picture{mime: mime, data: data}, nil
	})
}

// priceBands are the lowest prices of each band, and bandOrder how often a random deck draws from it.
var (
	priceBands = []int{minRandomCents, 1000, 5000, 20000}
	bandOrder  = []int{0, 1, 2, 1, 0, 3, 1, 2, 0, 1}
)

// spread mixes cheap and dear cards. An even draw would be mostly cards of a few dollars.
func spread(cards []cardInfo, order []int, count int) []cardInfo {
	bands := make([][]cardInfo, len(priceBands))
	for _, i := range order {
		for band := len(priceBands) - 1; band >= 0; band-- {
			if cards[i].Cents >= priceBands[band] {
				bands[band] = append(bands[band], cards[i])
				break
			}
		}
	}
	picked := []cardInfo{}
	for step, empty := 0, 0; len(picked) < count && empty < len(bandOrder); step++ {
		band := bandOrder[step%len(bandOrder)]
		if len(bands[band]) == 0 {
			empty++
			continue
		}
		empty = 0
		picked = append(picked, bands[band][0])
		bands[band] = bands[band][1:]
	}
	rand.Shuffle(len(picked), func(i, j int) { picked[i], picked[j] = picked[j], picked[i] })
	return picked
}

// random skips cards worth next to nothing, because guessing between ten and twenty cents is no fun.
func (s *cardStore) random(kind string, count int) ([]cardInfo, error) {
	list, err := s.list(kind)
	if err != nil {
		return nil, err
	}
	picked := []cardInfo{}
	order := rand.Perm(len(list.cards))
	if kind == "magic" {
		return spread(list.cards, order, count), nil
	}
	// The deck is ready with the first cards that have a price, so one slow answer does not hold up the rest.
	order = order[:min(maxRandomTries*count, len(order))]
	next, found, enough := make(chan int), make(chan cardInfo), make(chan struct{})
	defer close(enough)
	go func() {
		defer close(next)
		for _, i := range order {
			select {
			case next <- i:
			case <-enough:
				return
			}
		}
	}()
	for range cap(s.slots) {
		go func() {
			for i := range next {
				card, _ := s.lookup(list.cards[i].Ref)
				select {
				case found <- card:
				case <-enough:
					return
				}
			}
		}()
	}
	for range order {
		if card := <-found; card.Cents >= minRandomCents {
			if picked = append(picked, card); len(picked) == count {
				break
			}
		}
	}
	if len(picked) < count {
		return nil, errors.New("too few priced cards")
	}
	return picked, nil
}

func (s *cardStore) register(mux *http.ServeMux) {
	reply := func(w http.ResponseWriter, value any, err error) {
		if errors.Is(err, errNoCard) {
			http.Error(w, err.Error(), http.StatusNotFound)
			return
		}
		if err != nil {
			log.Println("party: card lookup failed:", err)
			http.Error(w, "card lookup failed", http.StatusBadGateway)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(value)
	}
	mux.HandleFunc("GET /api/party/cards/{kind}", func(w http.ResponseWriter, r *http.Request) {
		kind := r.PathValue("kind")
		if kind != "magic" && kind != "pokemon" {
			http.NotFound(w, r)
			return
		}
		list, err := s.list(kind)
		if err != nil {
			reply(w, nil, err)
			return
		}
		if count, _ := strconv.Atoi(r.URL.Query().Get("random")); count > 0 {
			cards, err := s.random(kind, min(count, maxRandomCards))
			products := []map[string]any{}
			for _, card := range cards {
				products = append(products, card.product())
			}
			reply(w, map[string]any{"credit": list.credit, "currency": "USD", "products": products}, err)
			return
		}
		query := r.URL.Query().Get("q")
		if len(query) > 100 {
			query = ""
		}
		reply(w, list.search(query), nil)
	})
	mux.HandleFunc("GET /api/party/card/{ref}", func(w http.ResponseWriter, r *http.Request) {
		card, err := s.lookup(r.PathValue("ref"))
		if err == nil && card.Cents == 0 {
			err = errNoCard
		}
		if err != nil {
			reply(w, nil, err)
			return
		}
		list, err := s.list(strings.Split(card.Ref, ":")[0])
		if err != nil {
			reply(w, nil, err)
			return
		}
		reply(w, map[string]any{"credit": list.credit, "currency": "USD", "products": []any{card.product()}}, nil)
	})
	mux.HandleFunc("GET /api/party/card/{ref}/image", func(w http.ResponseWriter, r *http.Request) {
		pic, err := s.image(r.PathValue("ref"))
		if err != nil {
			reply(w, nil, err)
			return
		}
		w.Header().Set("Content-Type", pic.mime)
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Cache-Control", "public, max-age=86400")
		w.Write(pic.data)
	})
}
