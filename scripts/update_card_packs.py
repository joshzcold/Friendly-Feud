#!/usr/bin/env python3
"""Refreshes the trading card packs and the Magic card index for The Price is Close. Needs Python 3.10+ and no extra packages.

Usage: python3 scripts/update_card_packs.py [magic] [pokemon]
"""

import gzip
import json
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path

PARTY = Path(__file__).resolve().parent.parent / "backend/party"
PACKS = PARTY / "packs"
MAGIC_INDEX = PARTY / "cards/magic.json.gz"
MTGJSON = "https://mtgjson.com/api/v5"
TCGDEX = "https://api.tcgdex.net/v2/en"
ROUNDS = 10

# Set code, collector number, card name, icon, note
MAGIC = [
    ("LEA", "161", "Lightning Bolt", "⚡", "Three damage from the very first print run."),
    ("2ED", "233", "Black Lotus", "🪷", "The most famous card in the hobby, in its white-bordered printing."),
    ("LEG", "307", "The Tabernacle at Pendrell Vale", "⛪", "A land that taxes every creature on the table."),
    ("ARN", "76", "Library of Alexandria", "📜", "Rewards you for keeping seven cards in hand."),
    ("4ED", "220", "Shivan Dragon", "🐉", "The dragon every kid in the nineties wanted."),
    ("4ED", "50", "Serra Angel", "👼", "Flies, and still guards the house."),
    ("ICE", "154", "Necropotence", "💀", "Pay life, draw cards, regret nothing."),
    ("ALL", "28", "Force of Will", "🛑", "Says no, even with no mana left."),
    ("TMP", "330", "Wasteland", "🏜️", "A land that ruins somebody else's land."),
    ("STH", "129", "Sliver Queen", "👑", "She will never be printed again."),
    ("STH", "138", "Mox Diamond", "💎", "Trade a land for speed."),
    ("EXO", "143", "City of Traitors", "🏙️", "Two mana now, trouble later."),
    ("USG", "321", "Gaea's Cradle", "🌳", "The more creatures you have, the sillier it gets."),
    ("PCY", "45", "Rhystic Study", "📚", "Do you pay the one?"),
    ("MRD", "150", "Chalice of the Void", "🏆", "Shuts off a whole number."),
    ("CHK", "268", "Sensei's Divining Top", "🪀", "Makes every turn take five minutes longer."),
    ("CSP", "145", "Dark Depths", "🧊", "Something very large is frozen in there."),
    ("FUT", "153", "Tarmogoyf", "🦎", "Two mana, and it once cost more than a console."),
    ("9ED", "100", "Storm Crow", "🐦", "Feared by all. Mostly as a joke."),
    ("M10", "146", "Lightning Bolt", "🌩️", "The same three damage, sixteen years later."),
    ("ZEN", "223", "Scalding Tarn", "🌋", "Goes and fetches an island or a mountain."),
    ("WWK", "31", "Jace, the Mind Sculptor", "🧠", "Four abilities and once banned for it."),
    ("ROE", "4", "Emrakul, the Aeons Torn", "🦑", "Fifteen mana of bad news."),
    ("DOM", "168", "Llanowar Elves", "🧝", "One green mana, every turn, since 1993."),
    ("C21", "263", "Sol Ring", "💍", "Found in almost every Commander deck."),
    ("MH2", "138", "Ragavan, Nimble Pilferer", "🐒", "A monkey that steals cards and leaves treasure."),
    ("LTR", "246", "The One Ring", "🌀", "The regular printing, not the one-of-a-kind."),
    ("LTR", "103", "Orcish Bowmasters", "🏹", "Punishes anybody who draws too much."),
]

# TCGdex card id, card name, icon, note
POKEMON = [
    ("base1-4", "Charizard", "🔥", "The holo everybody claims they used to own."),
    ("base1-2", "Blastoise", "🐢", "Holo, with water cannons included."),
    ("base1-15", "Venusaur", "🌿", "Holo, and usually the last starter picked."),
    ("base1-10", "Mewtwo", "🧬", "Holo, straight out of the lab."),
    ("base1-58", "Pikachu", "⚡", "The ordinary one with yellow cheeks."),
    ("base1-1", "Alakazam", "🥄", "Holo. Card number one of the first set."),
    ("base1-16", "Zapdos", "🌩️", "Holo legendary bird."),
    ("base1-88", "Professor Oak", "🧑‍🔬", "Throw away your hand and draw seven."),
    ("base1-70", "Clefairy Doll", "🧸", "A rare that is technically a toy."),
    ("base1-35", "Magikarp", "🐟", "Thirty hit points of potential."),
    ("base1-102", "Water Energy", "💧", "You had a shoebox full of these."),
    ("base2-11", "Snorlax", "😴", "Holo, unlimited print. Blocks the road."),
    ("base2-3", "Flareon", "🦊", "Holo, unlimited print."),
    ("base3-3", "Ditto", "🫠", "Holo, unlimited print. Pretends to be something else."),
    ("base3-4", "Dragonite", "🐲", "Holo, unlimited print."),
    ("base3-5", "Gengar", "👻", "Holo, unlimited print, big grin."),
    ("base5-4", "Dark Charizard", "🌑", "Holo, unlimited print. Works for the villains."),
    ("gym2-2", "Blaine's Charizard", "🎩", "Holo, unlimited print, with a gym leader's name on it."),
    ("neo1-9", "Lugia", "🌊", "Holo, unlimited print. Guardian of the sea."),
    ("neo2-13", "Umbreon", "🌙", "Holo, unlimited print."),
    ("neo3-65", "Shining Gyarados", "🐉", "Unlimited print, in red."),
    ("dp1-1", "Dialga", "⏳", "Holo. Lord of time."),
    ("swsh3-136", "Furret", "🚶", "Known for walking."),
    ("swsh7-215", "Umbreon VMAX", "🌕", "The alternate art, reaching for the moon."),
    ("swsh11-186", "Giratina V", "🕳️", "The alternate art, very busy and very loved."),
    ("swsh12.5-160", "Pikachu", "🎨", "A secret rare from a holiday set."),
    ("sv03.5-199", "Charizard ex", "🌋", "The special illustration version."),
    ("sv03.5-151", "Mew ex", "🫧", "Number 151 of 151."),
    ("sv08-238", "Pikachu ex", "🌈", "The special illustration version."),
]
POKEMON_FINISHES = ("holofoil", "unlimited-holofoil", "normal")


def fetch(url: str):
    request = urllib.request.Request(url, headers={"User-Agent": "party-price-game/1.0"})
    with urllib.request.urlopen(request, timeout=60) as response:
        body = response.read()
    return json.loads(gzip.decompress(body) if url.endswith(".gz") else body)


def product(name, icon, card, set_name, released, rarity, note, price, label):
    if not price:
        raise SystemExit(f"No price for {label}. Swap the card or try again tomorrow.")
    blurb = f"{set_name}, {released[:4]}. {rarity.capitalize()}. {note}"
    return {"name": name, "blurb": blurb, "icon": icon, "card": card, "price": round(price, 2)}


def magic_price(prices, card):
    market = prices.get(card["uuid"], {}).get("paper", {}).get("tcgplayer", {})
    return next(iter(market.get("retail", {}).get("normal", {}).values()), None)


def write_magic_index(sets, prices):
    """Lists every printing that has both a price and a picture on Gatherer."""
    set_rows, cards, seen = [], [], set()
    for card_set in sorted(sets.values(), key=lambda s: s["releaseDate"], reverse=True):
        if card_set.get("isOnlineOnly"):
            continue
        for card in card_set["cards"]:
            number = card["identifiers"].get("multiverseId")
            price = magic_price(prices, card)
            if not number or not price or number in seen or card.get("side", "a") != "a":
                continue
            seen.add(number)
            row = {"n": card["name"], "s": len(set_rows), "r": card["rarity"], "i": int(number), "c": round(price * 100)}
            cards.append(row)
        set_rows.append([card_set["name"], card_set["releaseDate"][:4]])
    index = {"date": date.today().isoformat(), "sets": set_rows, "cards": cards}
    MAGIC_INDEX.parent.mkdir(exist_ok=True)
    packed = json.dumps(index, ensure_ascii=False, separators=(",", ":")).encode()
    MAGIC_INDEX.write_bytes(gzip.compress(packed, 9, mtime=0))
    print(f"{MAGIC_INDEX.name}: {len(cards)} printings")


def magic():
    with ThreadPoolExecutor(2) as pool:
        prices = pool.submit(fetch, f"{MTGJSON}/AllPricesToday.json.gz")
        sets = pool.submit(fetch, f"{MTGJSON}/AllPrintings.json.gz")
        prices, sets = prices.result()["data"], sets.result()["data"]
    write_magic_index(sets, prices)
    products = []
    for code, number, name, icon, note in MAGIC:
        card = next((c for c in sets[code]["cards"] if c["number"] == number), None)
        if not card or card["name"] != name:
            raise SystemExit(f"{code} {number} is not {name}")
        ref = f"magic:{card['identifiers']['multiverseId']}"
        price = magic_price(prices, card)
        products.append(
            product(name, icon, ref, sets[code]["name"], sets[code]["releaseDate"], card["rarity"], note, price, name)
        )
    return products, "MTGJSON", "Wizards of the Coast"


def pokemon():
    with ThreadPoolExecutor(4) as pool:
        cards = list(pool.map(lambda card: fetch(f"{TCGDEX}/cards/{card[0]}"), POKEMON))
        ids = sorted({card["set"]["id"] for card in cards})
        sets = dict(zip(ids, pool.map(lambda set_id: fetch(f"{TCGDEX}/sets/{set_id}"), ids)))
    products = []
    for (card_id, name, icon, note), card in zip(POKEMON, cards):
        if card["name"] != name:
            raise SystemExit(f"{card_id} is {card['name']}, not {name}")
        market = (card.get("pricing") or {}).get("tcgplayer") or {}
        price = next((market[f]["marketPrice"] for f in POKEMON_FINISHES if market.get(f)), None)
        card_set = sets[card["set"]["id"]]
        products.append(
            product(
                name,
                icon,
                f"pokemon:{card_id}",
                card_set["name"],
                card_set["releaseDate"],
                card["rarity"],
                note,
                price,
                card_id,
            )
        )
    return products, "TCGdex", "Nintendo or The Pokémon Company"


def main():
    builders = {"magic": magic, "pokemon": pokemon}
    for name in sys.argv[1:] or builders:
        if name not in builders:
            raise SystemExit(__doc__)
        products, source, owner = builders[name]()
        pack = {
            "currency": "USD",
            "rounds": ROUNDS,
            "credit": f"TCGplayer market prices via {source}, {date.today().isoformat()}. "
            f"Unofficial. Not endorsed by {owner}.",
        }
        head = json.dumps(pack, ensure_ascii=False, indent=2)[:-2]
        rows = ",\n".join("    " + json.dumps(p, ensure_ascii=False) for p in products)
        path = PACKS / f"price-{name}.json"
        path.write_text(f'{head},\n  "products": [\n{rows}\n  ]\n}}\n', encoding="utf-8")
        print(f"{path.name}: {len(products)} cards, ${min(p['price'] for p in products)} to ${max(p['price'] for p in products)}")


if __name__ == "__main__":
    main()
