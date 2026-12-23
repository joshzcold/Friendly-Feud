# Party games plan

Goal: host several game formats on the same site, using the formula that already works for Friendly Feud:
a room code, a host console, phones as controllers, and a projector window, all kept in sync over a websocket.

These are original games. They share a broad genre with TV game shows, but the names, rules, layouts, colors,
puzzles, products and questions are our own. Contributions should keep it that way: no show logos, music, art or
transcribed clues.

The screens share Friendly Feud's own look: black framed boards, theme colored tiles, score boxes, the oval logo, and
the admin panels and buttons. Use the theme colors from `tailwind.config.js` so every theme keeps working.

## Decision: one deployment, one shared engine

| Option | Verdict |
| --- | --- |
| Extend the Feud `game` struct | Rejected. It is Feud-specific, and every client receives the whole struct, answers included. |
| One deployment per game plus a shared library | Rejected for now. It adds images, proxies and release steps, and players would need a different URL per game. |
| One deployment, new `party` package beside Feud | **Chosen.** Feud is untouched, and a room can switch games while keeping its players and scores. |

`backend/party` does not import `backend/api`, so it can still be split out later.

## Architecture

- `/party` is the lobby, host console and phone controller. `/party/board?room=CODE` is the projector window.
- `/api/party/ws` is the websocket. It is covered by the existing `/api` nginx rule.
- `/api/party/packs/{game}` downloads the built-in content as a JSON template.
- The server owns all game state. Clients send moves, and the server decides the outcome.
- Every client gets a view built for its role, so answers and prices never reach a player's browser early.
- A game implements the `Engine` interface: `Apply` a move, build a `View`, `Load` a pack, react to `PlayerLeft`.

## The games

**Wheel of Competition**: spin, then guess a letter in a hidden phrase. Vowels are allowed at half value. The wheel
also has double, slip (lose the turn) and spill (lose the round's points). Solving banks the round's points plus a bonus.

**The Price is Close**: everyone locks in a guess at the same time. Points scale with how close the guess is, high or
low, with a bonus for landing within 2%.

**Quiz Quarry**: the trivia board game. Topics are rock seams and deeper gems are worth more. Players buzz in; a wrong
answer costs half the value and locks that player out of the clue. One hidden motherlode is worth double. The Last Dig
is a closing question where everyone stakes points in secret.

## Product data for The Price is Close

Scraping Amazon is not an option: it breaks their terms and breaks often. Their Product Advertising API has been
replaced by the Creators API, which needs an approved Associates account. The prototype uses packs instead: a built-in
list of invented products with example prices, or a JSON file the host uploads. An Amazon importer can later generate the same JSON.

## Status

- [x] Shared room engine, roles, reconnects, host scoring controls
- [x] Three playable games with host, phone and board views
- [x] Uploadable content packs
- [x] Unit tests and an end-to-end test per game

## Next steps

- [ ] Persist party rooms in the sqlite store (they are in memory, so a restart drops them)
- [ ] Show party rooms in the site admin console
- [ ] Buzzer latency compensation, as Feud has
- [ ] In-browser pack editor, and packs in other languages
- [ ] Product importer, once there is an approved data source
- [ ] Teams
