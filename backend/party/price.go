package party

import (
	"encoding/json"
	"math"
	"sort"
	"strings"
)

const (
	priceMaxPoints   = 1000
	priceBonus       = 500
	priceBonusWithin = 0.02
	// A dollar off also earns the bonus once an item costs this much, since 2% of it is less than a dollar.
	priceDollarFrom = 1000
	priceMaxCents   = 100_000_000
)

type product struct {
	Name  string  `json:"name"`
	Blurb string  `json:"blurb"`
	Icon  string  `json:"icon"`
	Image string  `json:"image"` // a data URL in the pack, swapped for a picture id by Load
	Card  string  `json:"card"`  // a trading card such as "magic:195297", used when there is no image
	Price float64 `json:"price"`
}

// wholeUnits rounds up, so 34.99 plays as 35.
func wholeUnits(cents int) int { return (cents + 99) / 100 * 100 }

func (p product) cents() int { return wholeUnits(int(math.Round(p.Price * 100))) }

type priceResult struct {
	ID     string `json:"id"`
	Cents  int    `json:"cents"`
	Points int    `json:"points"`
	Bonus  bool   `json:"bonus"`
	// Skipped is set for players who were there but did not guess.
	Skipped bool `json:"skipped"`
}

type price struct {
	seed     string // decides the picture ids
	currency string
	credit   string
	cards    string // "magic" or "pokemon" when every product is such a card
	products []product
	pictures map[string]picture
	index    int
	phase    string // ready, guess, reveal, done
	guesses  map[string]int
	results  []priceResult
	finished map[int][]priceResult // results by item, so going back shows them instead of paying out twice
	// hideFromHost lets the host guess along, so it outlives a change of pack.
	hideFromHost bool
	restart      func()
}

func cardKind(products []product) string {
	kind := ""
	for i, item := range products {
		if !cardRef.MatchString(item.Card) {
			return ""
		}
		found, _, _ := strings.Cut(item.Card, ":")
		if i > 0 && found != kind {
			return ""
		}
		kind = found
	}
	return kind
}

func (p *price) Load(pack []byte) error { return p.load(pack, secret()) }

func (p *price) load(pack []byte, seed string) error {
	var data struct {
		Currency string    `json:"currency"`
		Products []product `json:"products"`
		Credit   string    `json:"credit"`
		Rounds   int       `json:"rounds"`
	}
	if json.Unmarshal(pack, &data) != nil || len(data.Products) == 0 {
		return errBadPack
	}
	for _, item := range data.Products {
		if strings.TrimSpace(item.Name) == "" || item.cents() <= 0 || item.cents() > priceMaxCents {
			return errBadPack
		}
	}
	if data.Currency == "" {
		data.Currency = "USD"
	}
	if len(data.Currency) != 3 || strings.ContainsFunc(data.Currency, func(r rune) bool { return r < 'A' || r > 'Z' }) {
		return errBadPack
	}
	if data.Rounds < 0 || data.Rounds > len(data.Products) || len(data.Credit) > 300 {
		return errBadPack
	}
	pictures := map[string]picture{}
	for i := range data.Products {
		item := &data.Products[i]
		var pic picture
		switch {
		case item.Image != "":
			var err error
			if pic, err = decodePicture(item.Image); err != nil {
				return err
			}
		case cardRef.MatchString(item.Card):
			pic.card = item.Card
		case item.Card != "":
			return errBadPack
		default:
			continue
		}
		// Secret ids keep players from looking up the pictures of later items.
		item.Image = pictureID(seed, i)
		pictures[item.Image] = pic
	}
	cards := cardKind(data.Products)
	p.restart = func() {
		restart := p.restart
		*p = price{seed: seed, hideFromHost: p.hideFromHost, currency: data.Currency, credit: data.Credit, cards: cards, products: draw(data.Products, data.Rounds), pictures: pictures, index: -1, phase: "ready", guesses: map[string]int{}, finished: map[int][]priceResult{}, restart: restart}
	}
	p.restart()
	return nil
}

func (p *price) Restart() { p.restart() }

func (p *price) Picture(id string) (picture, bool) {
	pic, ok := p.pictures[id]
	return pic, ok
}

// scoreGuess treats half the price and twice the price as equally far off.
func scoreGuess(guess, actual int) (points int, bonus bool) {
	low, high := float64(min(guess, actual)), float64(max(guess, actual))
	points = int(math.Round(low / high * priceMaxPoints))
	off := high - low
	if off <= priceBonusWithin*float64(actual) || (off <= 100 && actual >= priceDollarFrom) {
		return points + priceBonus, true
	}
	return points, false
}

func (p *price) reveal(t *Table) {
	actual := p.products[p.index].cents()
	p.results = []priceResult{}
	for _, player := range t.Players {
		guess, ok := p.guesses[player.ID]
		if !ok {
			if player.Connected {
				p.results = append(p.results, priceResult{ID: player.ID, Skipped: true})
			}
			continue
		}
		points, bonus := scoreGuess(guess, actual)
		player.Score += points
		p.results = append(p.results, priceResult{ID: player.ID, Cents: guess, Points: points, Bonus: bonus})
	}
	sort.SliceStable(p.results, func(i, j int) bool {
		a, b := p.results[i], p.results[j]
		if a.Skipped != b.Skipped {
			return b.Skipped
		}
		return a.Points > b.Points
	})
	p.finished[p.index] = p.results
	p.phase = "reveal"
	t.cue("right")
}

func (p *price) goTo(round int) {
	p.index, p.phase, p.guesses, p.results = round, "guess", map[string]int{}, nil
	if round == titleRound {
		p.phase = "ready"
	} else if results, ok := p.finished[round]; ok {
		p.phase, p.results = "reveal", results
	}
}

func (p *price) Apply(t *Table, who Actor, move string, payload json.RawMessage) error {
	switch {
	case who.Role == RoleHost && move == "goto":
		round, err := decodeRound(payload, len(p.products))
		if err != nil {
			return err
		}
		p.goTo(round)
		return nil
	case who.Role == RoleHost && move == "next" && (p.phase == "ready" || p.phase == "reveal"):
		if p.index+1 >= len(p.products) {
			p.phase = "done"
			t.cue("win")
			return nil
		}
		p.goTo(p.index + 1)
		return nil
	case who.Role == RoleHost && move == "hide_price":
		var in struct {
			Hidden bool `json:"hidden"`
		}
		if err := decode(payload, &in); err != nil {
			return err
		}
		p.hideFromHost = in.Hidden
		return nil
	case who.Role == RoleHost && move == "reveal" && p.phase == "guess":
		p.reveal(t)
		return nil
	case who.Role == RolePlayer && move == "guess" && p.phase == "guess":
		var in struct {
			Cents int `json:"cents"`
		}
		if err := decode(payload, &in); err != nil {
			return err
		}
		if in.Cents <= 0 || in.Cents > priceMaxCents {
			return errBadInput
		}
		p.guesses[who.ID] = wholeUnits(in.Cents)
		t.cue("lock")
		return nil
	}
	return errNotAllowed
}

func (p *price) PlayerJoined(*Table, string) {}

func (p *price) PlayerLeft(_ *Table, id string) { delete(p.guesses, id) }

func (p *price) PlayerAway(*Table, string) {}

func (p *price) View(t *Table, who Actor) any {
	locked := []string{}
	for _, player := range t.Players {
		if _, ok := p.guesses[player.ID]; ok {
			locked = append(locked, player.ID)
		}
	}
	view := map[string]any{
		"phase": p.phase, "number": p.index + 1, "total": len(p.products),
		"currency": p.currency, "credit": p.credit, "cards": p.cards, "locked": locked, "results": p.results,
	}
	if p.index >= 0 {
		item := p.products[p.index]
		view["product"] = map[string]string{"name": item.Name, "blurb": item.Blurb, "icon": item.Icon, "image": item.Image}
		if p.phase == "reveal" || (who.Role == RoleHost && !p.hideFromHost) {
			view["cents"] = item.cents()
		}
	}
	if who.Role == RoleHost {
		view["hideFromHost"] = p.hideFromHost
	}
	if guess, ok := p.guesses[who.ID]; ok && who.Role == RolePlayer {
		view["myGuess"] = guess
	}
	return view
}
