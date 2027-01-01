# Party games plan

Goal: host several game formats on the same site, using the formula that already works for Friendly Feud:
a room code, a host console, phones as controllers, and a projector window, all kept in sync over a websocket.

These are original games. They share a broad genre with TV game shows, but the names, rules, layouts, colors,
puzzles, products and questions are our own. Contributions should keep it that way: no show logos, music, art or
transcribed clues.

The screens share Friendly Feud's own look: framed boards, theme colored tiles, score boxes, the oval logo, and
the admin panels and buttons. Each game stands in its own set (`fx/Backdrop.tsx`): rays around the wheel, a shop with an
awning, the back of a card, or layers of rock. `fx/Room.tsx` fills the page
behind the board on the big screen and on phones, except on the green screen theme. The lobby stays plain so the logos
stand out. Use the theme colors from `tailwind.config.js` so every theme keeps working.

## Decision: one deployment, one shared engine

| Option                                          | Verdict                                                                                                       |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Extend the Feud `game` struct                   | Rejected. It is Feud-specific, and every client receives the whole struct, answers included.                  |
| One deployment per game plus a shared library   | Rejected for now. It adds images, proxies and release steps, and players would need a different URL per game. |
| One deployment, new `party` package beside Feud | **Chosen.** Feud is untouched, and a room can switch games while keeping its players and scores.              |

`backend/party` does not import `backend/api`, so it can still be split out later.

## Architecture

- `/party/create` builds and edits packs in the browser. Its checks in `src/lib/party/packs.ts` mirror each `Load`.
- `/party` is the lobby, host console and phone controller. `/party/board?room=CODE` is the projector window.
- Players can also join from the home page. When Friendly Feud does not know the room code, the home page tries the party
  games and moves the player to `/party`. New rooms avoid the codes that the other side is using. Both
  pages offer the way back to the last party room of that browser, and joining it again returns to the same seat.
- `/api/party/ws` is the websocket. It is covered by the existing `/api` nginx rule.
- `/api/party/packs/{game}` downloads the built-in content as a JSON template.
- `/api/party/pictures/{room}/{id}` serves a photo from an uploaded price pack. Photos sit in the pack as data URLs and
  follow the Feud logo rules: PNG, JPEG or GIF, up to 2 MB each. A whole pack can be up to 20 MB, and is kept in memory
  until the room closes or another pack is loaded.
- `/api/party/media/{room}/{id}` serves the host's own logo (the photo rules above) and music (MP3, up to 8 MB). Both are
  kept in memory with the room, along with the other game window settings: hidden room code, music volume and play state.
- Anyone can host a room, so the uploads of all rooms together may use up to 512 MB, and there can be 2000 rooms. Both
  limits are in `quota.go`.
- With the sqlite store, rooms are saved to `party_rooms` in the same database as Friendly Feud, about a second after they
  change and when the backend is told to stop. A saved room is opened again when somebody returns to it, so a restart or an
  update does not end the game. Uploads are in `party_uploads`, and are only written when they change. Closing a room deletes
  it, and so does `ROOM_TIMEOUT_SECONDS` without activity. With the memory store, a restart drops the rooms.
- The server owns all game state. Clients send moves, and the server decides the outcome.
- `src/lib/party/useMoment.ts` turns the server's cues into moments that the mascots, particles and sounds react to. It
  holds back the outcome of a spin or a reveal until its animation has finished, and `src/components/party/fx/` draws it.
- Every client gets a view built for its role, so answers and prices never reach a player's browser early.
- A game implements the `Engine` interface: `Apply` a move, build a `View`, `Load` a pack, react to `PlayerLeft`,
  and `Save` and `Restore` its state. New fields of a game must be added to its state in `state.go`, which a test checks.

## The games

**Wheel of Competition**: spin, then guess a letter in a hidden phrase. Vowels are allowed at half value. The wheel
also has double, slip (lose the turn) and spill (lose the round's points). Solving banks the round's points plus a bonus.
Players spin by stopping a power bar on their phone. The power decides how far the wheel turns from where it rests, and
a quarter of the spins slip by one wedge. The bar does not show which wedge a power would reach. The host's own spin button is random, for an empty room or a stuck player.
The host can hide the phrase from their own console until the round is over, so they can play along.

**The Price is Close**: everyone locks in a guess at the same time. Points scale with how close the guess is, and
twice the price counts the same as half of it. Landing within 2%, or within a dollar from $10 up, earns a bonus. Prices and guesses are rounded up to the nearest dollar.
The host can hide the price from their own console until the reveal, so they can guess along. A guess can be changed until the reveal.

**Quiz Quarry**: the trivia board game. Topics are rock seams and deeper gems are worth more. Players buzz in; a wrong
answer costs half the value and locks that player out of the clue. One hidden motherlode is worth double. The Last Dig
is a closing question where everyone stakes points in secret.
The host can take back a judgement or release the buzzer.

The built-in packs hold more than one game needs. `rounds` (wheel and price) and `topics` (quarry) in a pack say how
many to draw at random, and leaving them out plays everything in order. "Play again" draws from the same pack again and sets the
scores to 0. Players who quit with points keep their seat, so they can come back to it.

## Product data for The Price is Close

Scraping Amazon is not an option: it breaks their terms and breaks often. Their Product Advertising API has been
replaced by the Creators API, which needs an approved Associates account. The prototype uses packs instead: a built-in
list of invented products with example prices, or a JSON file the host uploads. An Amazon importer can later generate the same JSON.

The Magic and Pokémon packs are dated snapshots of TCGplayer market prices, from
[MTGJSON](https://mtgjson.com) and [TCGdex](https://tcgdex.dev). Refresh them with
`python3 scripts/update_card_packs.py`, then rebuild the backend. Scryfall is not used because its terms do not allow its data in new games.

Card pictures are not stored in the project. The server fetches them when a card is shown, from Wizards' Gatherer site
for Magic and from TCGdex for Pokémon, and keeps recent ones in memory. The emoji is shown if a picture is missing. The
Wizards fan content policy says not to use its content in other games, and no clear permission was found for Pokémon
art, so check the rights before running this on a public site.

The creator can search for cards or add random ones. Magic search uses `backend/party/cards/magic.json.gz`, which the
script also refreshes. Pokémon search and prices come live from TCGdex.

## Status

- [x] Shared room engine, roles, reconnects, host scoring controls
- [x] Three playable games with host, phone and board views
- [x] Uploadable content packs
- [x] In-browser creator that builds, edits and saves packs
- [x] Magic and Pokémon card packs for The Price is Close
- [x] Rooms saved in the sqlite store
- [x] Unit tests and an end-to-end test per game

## Next steps

- [ ] Show party rooms in the site admin console
- [ ] Buzzer latency compensation, as Feud has
- [ ] Packs in other languages
- [ ] Teams
