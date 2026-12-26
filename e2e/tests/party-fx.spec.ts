import { expect, test, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";

async function openRoom(browser: Browser, game: string, names: string[], options: BrowserContextOptions = {}) {
  const newPage = async () => (await browser.newContext(options)).newPage();
  const host = await newPage();
  await host.goto("/party");
  await host.locator(`#host-${game}`).click();
  const room = (await host.locator("#partyRoomCode").innerText()).trim();
  const board = await newPage();
  await board.goto(`/party/board?room=${room}`);
  await expect(board.getByText(room)).toBeVisible();
  const players = await Promise.all(
    names.map(async (name) => {
      const page = await newPage();
      await page.goto("/party");
      await page.locator("#partyRoomInput").fill(room);
      await page.locator("#partyNameInput").fill(name);
      await page.locator("#partyJoin").click();
      await expect(page.locator("#partyLeave")).toBeVisible();
      return page;
    })
  );
  return { host, board, players };
}

/** Characters only appear in trading card games, so this makes one out of plain prices. */
async function loadCards(host: Page, board: Page, prices: number[]) {
  const products = prices.map((price, i) => ({ name: `Card ${i + 1}`, price, icon: "🃏", card: "pokemon:base1-4" }));
  await host.locator("#partyPack").setInputFiles({
    name: "pack.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ products })),
  });
  await expect(board.locator('[data-logo="pokemon"]')).toBeVisible();
  await expect(board.locator("[data-mascot]")).toHaveCount(0);
}

async function guess(player: Page, amount: string) {
  await player.locator("#priceGuess").fill(amount);
  await player.locator("#priceLock").click();
  await expect(player.locator("#priceGuess")).toHaveCount(0);
}

const moment = (board: Page, name: string) => expect(board.locator(`main[data-moment="${name}"]`)).toBeVisible();

// The canvas is only sized once something is thrown.
const thrown = (board: Page) => board.locator("canvas").evaluate((el: HTMLCanvasElement) => el.width === innerWidth);

test("effects: the mascot and the scores wait for the price to finish counting", async ({ browser }) => {
  const { host, board, players } = await openRoom(browser, "price", ["Ann"]);
  const mascot = board.locator("[data-mascot]");
  await loadCards(host, board, [35]);
  await host.locator("#partyStart").click();
  await guess(players[0], "35");
  await moment(board, "lock");
  await host.locator("#priceReveal").click();
  await moment(board, "roll");
  await expect(mascot).toHaveAttribute("data-mood", "tense");
  await expect(board.getByText("1,500", { exact: true })).toHaveCount(0);
  await moment(board, "win");
  await expect(mascot).toHaveAttribute("data-mood", "meh");
  await expect(board.locator("#actualPrice")).toHaveText("$35");
  await expect(board.getByText("1,500", { exact: true })).toHaveCount(2);
  expect(await thrown(board)).toBe(false);

  await board.reload();
  await expect(board.locator("#actualPrice")).toHaveText("$35");
  await expect(mascot).toHaveAttribute("data-mood", "idle");
  await expect(board.locator("main")).toHaveAttribute("data-moment", "");
});

test("effects: characters grow more amazed as the price climbs, and confetti waits for the podium", async ({
  browser,
}) => {
  const { host, board } = await openRoom(browser, "price", ["Ann"]);
  await loadCards(host, board, [2500]);
  await host.locator("#partyStart").click();
  await expect(board.getByText("Card 1")).toBeVisible();
  await board.evaluate(() => {
    const mascot = document.querySelector("[data-mascot]")!;
    const seen: { mood: string | null; price: number }[] = [];
    Object.assign(window, { seen });
    new MutationObserver(() => {
      const text = document.querySelector("#actualPrice")?.textContent ?? "";
      seen.push({ mood: mascot.getAttribute("data-mood"), price: Number(text.replace(/[^0-9]/g, "")) });
    }).observe(mascot, { attributes: true });
  });
  await host.locator("#priceReveal").click();
  await expect(board.locator("#actualPrice")).toHaveText("$2,500", { timeout: 8000 });
  await expect(board.locator("[data-mascot]")).toHaveAttribute("data-mood", "idle");
  const seen = await board.evaluate(() => (window as unknown as { seen: { mood: string; price: number }[] }).seen);
  const steps = seen.filter(({ mood }, i) => mood !== seen[i - 1]?.mood);
  expect(steps.map(({ mood }) => mood)).toEqual(["tense", "happy", "wow", "shock", "star", "idle"]);
  // The reaction must not run ahead of the number on screen, give or take a slow frame.
  expect(steps[1].price).toBeGreaterThan(25);
  expect(steps[4].price).toBeGreaterThan(600);
  expect(await thrown(board)).toBe(false);

  await host.locator("#priceNext").click();
  await expect(board.locator("#partyPodium li")).toHaveCount(1);
  await expect.poll(() => thrown(board)).toBe(true);
});

test("effects: the game ends on a podium", async ({ browser }) => {
  const { host, board, players } = await openRoom(browser, "price", ["Ann", "Bo"]);
  await host.locator("#partyStart").click();
  await expect(host.locator("#priceReveal")).toBeVisible();
  const last = await host.locator("#partyRound option").last().getAttribute("value");
  await host.locator("#partyRound").selectOption(last!);
  await expect(players[0].locator("#priceGuess")).toBeVisible();
  await guess(players[0], "1");
  await host.locator("#priceReveal").click();
  await host.locator("#priceNext").click();
  await moment(board, "win");
  await expect(board.locator("#partyPodium li")).toHaveCount(2);
  await expect(board.locator("#partyPodium")).toContainText("Ann");
});

test("effects: the overlay never blocks clicks", async ({ browser }) => {
  const { board } = await openRoom(browser, "wheel", []);
  expect(await board.locator("canvas").evaluate((el) => getComputedStyle(el).pointerEvents)).toBe("none");
});

async function fitsEveryScreen(board: Page) {
  for (const [width, height] of [
    [1280, 720],
    [1920, 1080],
    [2560, 1300],
    [1024, 768],
  ]) {
    await board.setViewportSize({ width, height });
    await expect(async () => {
      const cut = await board.evaluate(() => {
        const page = document.documentElement;
        const outside = [...document.querySelectorAll("[data-mascot], [data-critter], main li")].filter((el) => {
          const box = el.getBoundingClientRect();
          return box.top < -1 || box.left < -1 || box.bottom > innerHeight + 1 || box.right > innerWidth + 1;
        });
        return { outside: outside.length, scrolls: page.scrollHeight > innerHeight || page.scrollWidth > innerWidth };
      });
      expect(cut).toEqual({ outside: 0, scrolls: false });
    }).toPass({ timeout: 6000 });
  }
}

const crowd = ["Ann", "Bo", "Cy", "Di", "Ed", "Flo", "Gus", "Hal"];

for (const game of ["wheel", "price", "quarry"]) {
  test(`effects: the ${game} board fits every screen and has no characters`, async ({ browser }) => {
    const { host, board, players } = await openRoom(browser, game, crowd.slice(0, 6));
    await expect(board.getByText("Flo")).toBeVisible();
    await expect(board.locator("[data-mascot], [data-critter]")).toHaveCount(0);
    await host.locator(game === "quarry" ? "#quarryBoard" : "#partyStart").click();
    await expect(board.locator("main li")).not.toHaveCount(0);
    await fitsEveryScreen(board);
    for (const page of [board, host, players[0]]) {
      await expect(page.locator("[data-mascot], [data-critter]")).toHaveCount(0);
    }
  });
}

test("effects: card games fit every screen with their characters, up to the podium", async ({ browser }) => {
  const { host, board, players } = await openRoom(browser, "price", crowd);
  await loadCards(host, board, [5]);
  await fitsEveryScreen(board);
  await host.locator("#partyStart").click();
  await expect(board.locator("#priceStatus")).toBeVisible();
  await expect(board.locator("[data-mascot]")).toBeVisible();
  await expect(players[0].locator("[data-critter]").first()).toBeVisible();
  await fitsEveryScreen(board);
  await host.locator("#priceReveal").click();
  await host.locator("#priceNext").click();
  await expect(board.locator("#partyPodium [data-critter]")).toHaveCount(3);
  await fitsEveryScreen(board);
});

test("effects: the host can hide the mascot and the player characters separately", async ({ browser }) => {
  const { host, board, players } = await openRoom(browser, "price-pokemon", ["Ann"]);
  const mascot = board.locator("[data-mascot]");
  const critters = board.locator("[data-critter]");
  await host.locator("#partyStart").click();
  await expect(mascot).toBeVisible();
  await host.locator("#hideMascot").click();
  await expect(host.locator("#hideMascot")).toBeChecked();
  await expect(mascot).toHaveCount(0);
  await expect(critters.first()).toBeVisible();

  await host.locator("#hideCharacters").click();
  for (const page of [board, host, players[0]]) await expect(page.locator("[data-critter]")).toHaveCount(0);
  await board.reload();
  await expect(board.locator("#priceStatus")).toBeVisible();
  await expect(board.locator("[data-mascot], [data-critter]")).toHaveCount(0);

  await host.reload();
  await expect(host.locator("#hideCharacters")).toBeChecked();
  await host.locator("#hideMascot").click();
  await expect(mascot).toBeVisible();
  await expect(critters).toHaveCount(0);
  await host.locator("#hideCharacters").click();
  await expect(players[0].locator("[data-critter]").first()).toBeVisible();
});

test("effects: only card games offer to hide the characters", async ({ browser }) => {
  const { host } = await openRoom(browser, "price", []);
  await expect(host.locator("#hideCode")).toBeVisible();
  await expect(host.locator("#hideMascot, #hideCharacters")).toHaveCount(0);
});

test("effects: reduced motion skips the count up", async ({ browser }) => {
  const { host, board } = await openRoom(browser, "price", [], { reducedMotion: "reduce" });
  await loadCards(host, board, [35]);
  await host.locator("#partyStart").click();
  await host.locator("#priceReveal").click();
  await expect(board.locator("#actualPrice")).toHaveText("$35", { timeout: 1200 });
  const running = await board
    .locator("[data-mascot] g")
    .first()
    .evaluate((el) => getComputedStyle(el).animationName);
  expect(running).toBe("none");
});
