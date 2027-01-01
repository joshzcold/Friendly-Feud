import { expect, test, type Browser, type Page } from "@playwright/test";

async function openRoom(browser: Browser, game: string, names: string[]) {
  const newPage = async () => (await browser.newContext()).newPage();
  const host = await newPage();
  await host.goto("/party");
  await host.locator(`#host-${game}`).click({ timeout: 15000 });
  const room = (await host.locator("#partyRoomCode").innerText()).trim();

  const board = await newPage();
  await board.goto(`/party/board?room=${room}`);
  await expect(board.getByText(room)).toBeVisible();

  const players: Page[] = [];
  for (const name of names) {
    const page = await newPage();
    await page.goto("/party");
    await page.locator("#partyRoomInput").fill(room);
    await page.locator("#partyNameInput").fill(name);
    await page.locator("#partyJoin").click();
    await expect(page.locator("#partyLeave")).toBeVisible();
    players.push(page);
  }
  return { host, board, players, room };
}

test("home: the join form also opens party rooms", async ({ browser }) => {
  const { host, board, room } = await openRoom(browser, "wheel", []);
  const ann = await (await browser.newContext()).newPage();
  await ann.goto("/");
  await ann.locator("#playerNameInput").fill("Ann");
  await ann.locator("#roomCodeInput").fill("1234");
  const opened = ann.waitForEvent("websocket", (socket) => socket.url().endsWith("/api/party/ws"));
  await ann.locator("#joinRoomButton").click();
  const attempt = await opened;
  await expect.poll(() => attempt.isClosed()).toBe(true);
  await expect(ann.getByText("Room not found")).toHaveCount(1);
  await expect(ann).toHaveURL("/");

  await ann.locator("#roomCodeInput").fill(room.toLowerCase());
  await ann.locator("#joinRoomButton").click();
  await expect(ann.locator("#partyLeave")).toBeVisible();
  await expect(ann).toHaveURL("/party");
  await expect(board.getByText("Ann")).toHaveCount(1);
  await host.locator("#partyStart").click();
  await expect(ann.locator("#wheelSpin")).toBeEnabled();
});

test("home: a player who closed the tab returns to their seat", async ({ browser }) => {
  const { host, players, room } = await openRoom(browser, "wheel", ["Ann"]);
  const [ann] = players;
  await host.getByRole("button", { name: "Give 100 points to Ann" }).click();
  await expect(ann.locator("main li").first()).toContainText("100");
  const context = ann.context();
  await ann.close();

  const back = await context.newPage();
  const mismatches: string[] = [];
  back.on("pageerror", (error) => mismatches.push(error.message));
  await back.goto("/");
  await expect(back.locator("#partyReturn")).toContainText(room);
  expect(mismatches).toEqual([]);
  await back.locator("#partyReturn").click();
  await expect(back.locator("#partyLeave")).toBeVisible();
  await expect(back).toHaveURL("/party");
  await expect(back.locator("main li").first()).toContainText("100");
  await expect(host.getByTitle("Ann 2")).toHaveCount(0);

  await back.close();
  const typed = await context.newPage();
  await typed.goto("/");
  await typed.locator("#playerNameInput").fill("Ann");
  await typed.locator("#roomCodeInput").fill(room);
  await typed.locator("#joinRoomButton").click();
  await expect(typed.locator("main li").first()).toContainText("100");
  await expect(host.getByTitle("Ann 2")).toHaveCount(0);

  const namesake = await (await browser.newContext()).newPage();
  await namesake.goto("/");
  await namesake.locator("#playerNameInput").fill("Ann");
  await namesake.locator("#roomCodeInput").fill(room);
  await namesake.locator("#joinRoomButton").click();
  await expect(host.getByTitle("Ann 2")).toBeVisible();

  const late = await context.newPage();
  await late.goto("/");
  host.once("dialog", (dialog) => dialog.accept());
  await host.locator("#partyQuit").click();
  await expect(typed.locator("#partyJoin")).toBeVisible();
  await late.reload();
  await expect(late.locator("#joinRoomButton")).toBeVisible();
  await expect(late.locator("#partyReturn")).toHaveCount(0);
});

test("wheel: a player spins and solves the phrase", async ({ browser }) => {
  const { host, board, players } = await openRoom(browser, "wheel", ["Ann"]);
  const [ann] = players;
  await host.locator("#partyStart").click();
  await ann.locator("#wheelSpin").click();
  await expect(board.locator("#wheelStatus")).toContainText("spinning");
  await expect(ann.locator("#wheelSolution")).toBeVisible({ timeout: 10000 });

  const answer = await host.locator("#wheelAnswer").innerText();
  await expect(ann.getByText(answer)).toHaveCount(0);
  await ann.locator("#wheelSolution").fill(answer.toLowerCase());
  await ann.locator("#wheelSolve").click();
  await expect(board.locator("#wheelStatus")).toContainText("Ann solved it");
  await expect(board.locator("#wheelPhrase")).toHaveText(answer.replaceAll(" ", ""), { ignoreCase: true });
});

test("price: guesses stay hidden until the reveal", async ({ browser }) => {
  const { host, board, players } = await openRoom(browser, "price", ["Ann", "Bo"]);
  const [ann, bo] = players;
  await host.locator("#partyPack").setInputFiles({
    name: "pack.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ products: [{ name: "Toaster", price: 34.99 }] })),
  });
  await expect(host.locator("#pack-price")).toHaveAttribute("aria-pressed", "false");
  await host.locator("#partyStart").click();
  await ann.locator("#priceGuess").fill("34.99");
  await ann.locator("#priceLock").click();
  await expect(board.locator("#priceStatus")).toContainText("1 of 2");
  await expect(board.getByText("$35")).toHaveCount(0);
  await bo.locator("#priceGuess").fill("17,50");
  await bo.locator("#priceLock").click();
  await expect(board.locator("#priceStatus")).toContainText("Everyone is in!");
  await host.locator("#priceReveal").click();
  await expect(board.locator("#actualPrice")).toHaveText("$35");
  await expect(ann.locator("#myPoints")).toHaveText("+1,500");
  await expect(bo.locator("#myPoints")).toHaveText("+514");
});

test("quarry: buzzing, judging and the last dig", async ({ browser }) => {
  const { host, board, players } = await openRoom(browser, "quarry", ["Ann", "Bo"]);
  await host.locator("#quarryBoard").click();
  const [ann, bo] = players;
  await host.locator("#gem0-0").click();
  await expect(ann.locator("#quarryBuzz")).toBeDisabled();
  await host.locator("#quarryOpen").click();
  await ann.locator("#quarryBuzz").click();
  await expect(board.locator("#quarryStatus")).toContainText("Ann buzzed in");
  await host.locator("#quarryWrong").click();
  await expect(ann.locator("#quarryBuzz")).toBeDisabled();
  await bo.locator("#quarryBuzz").click();
  await host.locator("#quarryCorrect").click();
  await expect(board.locator("#quarryStatus")).toContainText("Bo got it");
  await host.locator("#quarryBack").click();
  await expect(bo.locator("#gem0-1")).toBeEnabled();
  await expect(ann.locator("#gem0-1")).toBeDisabled();

  await host.locator("#quarryLast").click();
  await ann.locator("#quarryStakeSend").click();
  host.once("dialog", (dialog) => dialog.accept());
  await host.locator("#quarryAsk").click();
  await ann.locator("#quarryAnswer").fill("Mercury");
  await ann.locator("#quarryAnswerSend").click();
  await host.locator("#quarryClose").click();
  await host.getByRole("button", { name: "Wrong" }).click();
  await host.getByRole("button", { name: "Undo" }).click();
  await host.getByRole("button", { name: "Correct" }).click();
  await host.locator("#quarryFinish").click();
  await expect(board.locator("#quarryStatus")).toContainText("Bo wins!");
  await expect(ann.locator("#myPlace")).toContainText("2 of 2");
  await host.locator("#partyReplay").click();
  await expect(ann.locator("#partyRules")).toBeVisible();
});

test("rooms: refresh and custom packs", async ({ browser }) => {
  const { host, board, players } = await openRoom(browser, "price", ["Ann"]);
  const [ann] = players;
  await ann.reload();
  await expect(ann.locator("#partyLeave")).toBeVisible();
  await host.reload();
  await expect(ann.getByRole("img", { name: "The Price is Close" })).toBeVisible();
  const pack = { currency: "EUR", products: [{ name: "Test teapot", blurb: "", icon: "", price: 12 }] };
  await host.locator("#partyPack").setInputFiles({
    name: "pack.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(pack)),
  });
  await host.locator("#partyStart").click();
  await expect(board.getByText("Test teapot")).toBeVisible();
});

test("host: moves between rounds and keeps the console on one screen", async ({ browser }) => {
  const { host, board } = await openRoom(browser, "price", []);
  await host.setViewportSize({ width: 1280, height: 720 });
  await host.locator("#partyStart").click();
  await expect(host.locator("#partyScreen")).toContainText("Item 1 of");
  await host.locator("#partyNext").click();
  await expect(board.locator("main")).toContainText("Item 2 of");
  await host.locator("#partyRound").selectOption("3");
  await expect(board.locator("main")).toContainText("Item 4 of");
  await host.locator("#partyPrevious").click();
  await expect(board.locator("main")).toContainText("Item 3 of");
  await expect(host.locator("#priceReveal")).toBeInViewport({ ratio: 1 });
  await host.locator("#partyTitle").click();
  await expect(host.locator("#partyStart")).toBeVisible();
});

test("wheel: a host with no players can spin and pick letters", async ({ browser }) => {
  const { host } = await openRoom(browser, "wheel", []);
  await host.locator("#partyStart").click();
  const letter = host.locator("#letterE");
  await expect(async () => {
    if (!(await letter.isVisible())) await host.locator("#wheelSpin").click({ timeout: 500 });
    await expect(letter).toBeVisible({ timeout: 4000 });
  }).toPass({ timeout: 40000 });
  await letter.click();
  await expect(host.locator("#wheelSpin")).toBeVisible();
  await expect(letter).toHaveCount(0);
});

test("lobby: one browser can host and play in separate tabs", async ({ browser }) => {
  const { host, room } = await openRoom(browser, "wheel", []);
  const player = await host.context().newPage();
  await player.goto("/party");
  await expect(player.locator("#partyReturn")).toContainText(room);
  await player.locator("#partyRoomInput").fill(room);
  await player.locator("#partyNameInput").fill("Ann");
  await player.locator("#partyJoin").click();
  await expect(player.locator("#partyLeave")).toBeVisible();
  await host.reload();
  await expect(host.locator("#partyRoomCode")).toHaveText(room);
  await host.locator("#partyStart").click();
  await expect(player.locator("#wheelSpin")).toBeVisible();
});

test("lobby: a new tab returns to the host seat, and a closed room is forgotten", async ({ browser }) => {
  const { host, room } = await openRoom(browser, "wheel", []);
  const context = host.context();
  const player = await context.newPage();
  await player.goto("/party");
  await player.locator("#partyRoomInput").fill(room);
  await player.locator("#partyNameInput").fill("Ann");
  await player.locator("#partyJoin").click();
  await expect(player.locator("#partyLeave")).toBeVisible();
  await host.close();

  const returned = await context.newPage();
  const late = await context.newPage();
  for (const page of [returned, late]) await page.goto("/party");
  await returned.locator("#partyReturn").click();
  await expect(returned.locator("#partyRoomCode")).toHaveText(room);

  const saved = await late.evaluate(() => localStorage.getItem("party-session") ?? "");
  returned.on("dialog", (dialog) => dialog.accept());
  await returned.locator("#partyQuit").click();
  await expect(returned.locator("#partyJoin")).toBeVisible();
  await expect(returned.locator("#partyReturn")).toHaveCount(0);

  await late.evaluate((session) => localStorage.setItem("party-session", session), saved);
  await late.locator("#partyReturn").click();
  await expect(late.locator("#partyReturn")).toHaveCount(0);
});

async function blockStorage(page: Page) {
  await page.addInitScript(() => {
    for (const name of ["localStorage", "sessionStorage"]) {
      Object.defineProperty(window, name, {
        get() {
          throw new DOMException("blocked", "SecurityError");
        },
      });
    }
  });
}

test("lobby: works when the browser blocks storage", async ({ browser }) => {
  const page = await (await browser.newContext()).newPage();
  await blockStorage(page);
  await page.goto("/party");
  await page.locator("#host-wheel").click();
  await expect(page.locator("#partyRoomCode")).toBeVisible();
  await page.locator("#partyStart").click();
  await page.locator("#wheelSolution").fill((await page.locator("#wheelAnswer").innerText()).trim());
  await page.locator("#wheelSolve").click();
  await expect(page.locator("#wheelStatus")).toHaveText("The host solved it");

  const ann = await (await browser.newContext()).newPage();
  await blockStorage(ann);
  await ann.goto("/");
  await ann.locator("#playerNameInput").fill("Ann");
  await ann.locator("#roomCodeInput").fill(await page.locator("#partyRoomCode").innerText());
  await ann.locator("#joinRoomButton").click();
  await expect(ann.locator("#partyLeave")).toBeVisible();
  await expect(ann).toHaveURL("/party");
  await expect(page.getByTitle("Ann")).toHaveCount(1);
});

for (const [game, source] of [
  ["price-magic", "MTGJSON"],
  ["price-pokemon", "TCGdex"],
]) {
  test(`${game}: a round can be played with trading cards`, async ({ browser }) => {
    const { host, board, players } = await openRoom(browser, game, ["Ann"]);
    const [ann] = players;
    await host.locator("#partyStart").click();
    await expect(board.locator("main")).toContainText("Item 1 of 10");
    await expect(board.locator("main")).toContainText(source);
    await ann.locator("#priceGuess").fill("20");
    await ann.locator("#priceLock").click();
    await host.locator("#priceReveal").click();
    await expect(board.locator("#actualPrice")).toContainText("$");
  });
}

test("price: the host can hide the price from themselves until the reveal", async ({ browser }) => {
  const { host } = await openRoom(browser, "price", []);
  await host.locator("#hidePrice").click();
  await expect(host.locator("#hidePrice")).toBeChecked();
  await host.locator("#partyStart").click();
  await expect(host.locator("#priceReveal")).toBeVisible();
  await expect(host.locator("#secretPrice")).toHaveCount(0);
  await host.reload();
  await expect(host.locator("#hidePrice")).toBeChecked();
  await expect(host.locator("#secretPrice")).toHaveCount(0);
  await host.locator("#priceReveal").click();
  await expect(host.locator("#actualPrice")).toContainText("$");
  await host.locator("#priceNext").click();
  await expect(host.locator("#secretPrice")).toHaveCount(0);
  await host.locator("#hidePrice").click();
  await expect(host.locator("#secretPrice")).toContainText("$");
});

test("wheel: the host can hide the phrase from themselves until the round is over", async ({ browser }) => {
  const { host } = await openRoom(browser, "wheel", []);
  await host.locator("#hidePhrase").click();
  await expect(host.locator("#hidePhrase")).toBeChecked();
  await host.locator("#partyStart").click();
  await expect(host.locator("#wheelSpin")).toBeVisible();
  await expect(host.locator("#wheelAnswer")).toHaveCount(0);
  await host.reload();
  await expect(host.locator("#hidePhrase")).toBeChecked();
  await expect(host.locator("#wheelAnswer")).toHaveCount(0);
  await host.locator("#hidePhrase").click();
  const answer = await host.locator("#wheelAnswer").innerText();
  await host.locator("#hidePhrase").click();
  await expect(host.locator("#wheelAnswer")).toHaveCount(0);
  await host.getByRole("button", { name: "Reveal phrase" }).click();
  await expect(host.locator("#wheelPhrase")).toHaveText(answer.replaceAll(" ", ""), { ignoreCase: true });
});

test("quarry: the game screen follows the host even before anyone joins", async ({ browser }) => {
  const { host, board, room } = await openRoom(browser, "quarry", []);
  await expect(host.locator("#partyScreen")).toContainText("Title Screen");
  await expect(board.locator("#gem0-0")).toHaveCount(0);
  await host.locator("#quarryBoard").click();
  await expect(host.locator("#partyScreen")).toContainText("Quiz Quarry");
  await expect(board.locator("#gem0-0")).toBeVisible();
  await expect(board.locator("#gem4-3")).toBeVisible();
  await expect(board.getByText(room)).toBeVisible();
  await host.locator("#partyTitle").click();
  await expect(board.locator("#gem0-0")).toHaveCount(0);
});

test("wheel: a player's power decides the spin and shows on the game screen", async ({ browser }) => {
  const { host, board, players } = await openRoom(browser, "wheel", ["Ann", "Bo"]);
  const [ann, bo] = players;
  await host.locator("#partyStart").click();
  await expect(bo.locator("#powerMeter")).toHaveCount(0);
  await expect(host.locator("#powerMeter")).toHaveCount(0);
  await expect(ann.locator("#powerMeter")).toHaveText(/^\d{1,3}%Stop the power and spin$/);

  const levels = new Set<string>();
  for (let i = 0; i < 5; i++) {
    levels.add(await ann.locator("#powerLevel").innerText());
    await ann.waitForTimeout(130);
  }
  expect(levels.size).toBeGreaterThan(2);

  await ann.locator("#wheelSpin").focus();
  await ann.keyboard.press("Enter");
  const shown = (await board.locator("#spinPower").textContent()) ?? "";
  expect(shown).toMatch(/^\d{1,3}%$/);
  await expect(ann.locator("#spinPower")).toHaveText(shown);
  await expect(board.locator("#wheelStatus")).toContainText("spinning");
  await expect(board.locator("#spinPower")).toHaveCount(0, { timeout: 6000 });
});

for (const height of [664, 780]) {
  test(`wheel: a ${height}px tall phone shows the wheel before the spin and turns it`, async ({ browser }) => {
    const { host, players } = await openRoom(browser, "wheel", ["Ann", "Bo", "Cy"]);
    const [ann] = players;
    await ann.setViewportSize({ width: 390, height });
    await host.locator("#partyPack").setInputFiles({
      name: "pack.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify({ puzzles: [{ hint: "Road trip", phrase: "Five more minutes until the next snack stop" }] })
      ),
    });
    await expect(host.locator("#partyRound option")).toHaveCount(2);
    await host.locator("#partyStart").click();
    const wheel = ann.locator("#wheelDial");
    await expect(wheel).toBeInViewport({ ratio: 1 });
    await expect(ann.locator("#wheelSpin")).toBeInViewport({ ratio: 1 });

    const angle = () =>
      wheel
        .locator("g")
        .first()
        .evaluate((el) => getComputedStyle(el).transform);
    await ann.locator("#wheelSpin").click();
    await expect(ann.locator("#spinPower")).toBeVisible();
    const angles = new Set<string>();
    await expect.poll(async () => angles.add(await angle()).size, { intervals: [100] }).toBeGreaterThan(3);
    await expect(wheel).toBeInViewport({ ratio: 1 });
  });
}

test("price: large numbers are read as typed and can be changed", async ({ browser }) => {
  const { host, players } = await openRoom(browser, "price", ["Ann", "ann"]);
  const [ann, second] = players;
  await expect(host.getByTitle("ann 2")).toBeVisible();
  await host.locator("#partyStart").click();
  for (const [typed, read] of [
    ["1,200", "$1,200"],
    ["$1.500", "$1,500"],
    ["12 000", "$12,000"],
    ["1,234.50", "$1,235"],
  ]) {
    await ann.locator("#priceGuess").fill(typed);
    await expect(ann.locator("#priceLock")).toHaveText(`Lock in ${read}`);
    await ann.locator("#priceLock").click();
    await expect(ann.locator("#myGuess")).toContainText(read);
    await ann.locator("#priceChange").click();
  }
  await host.locator("#hidePrice").click();
  await host.locator("#priceReveal").dblclick({ delay: 30 });
  await expect(host.locator("#priceNext")).toBeDisabled();
  await expect(second.locator("#actualPrice")).toContainText("$");
  await expect(second.locator("#myPoints")).toHaveText("No guess");
  await expect(host.locator("#priceNext")).toBeEnabled();
});

test("quarry: double clicks on the host console never skip a step", async ({ browser }) => {
  const { host, board, players } = await openRoom(browser, "quarry", ["Ann"]);
  const [ann] = players;
  const twice = async (id: string) => {
    const box = (await host.locator(id).boundingBox())!;
    for (let i = 0; i < 2; i++) {
      await host.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await host.waitForTimeout(150);
    }
  };
  await host.locator("#quarryBoard").click();
  await host.locator("#gem0-0").click();
  await expect(host.locator("#quarryOpen")).toBeEnabled();
  await twice("#quarryOpen");
  await expect(ann.locator("#quarryBuzz")).toBeEnabled();
  await ann.locator("#quarryBuzz").click();
  await expect(ann.locator("#quarryStatus")).toContainText("You are in");
  await host.locator("#quarryRelease").click();
  await expect(board.locator("#quarryStatus")).toContainText("Buzzers are open");
  await expect(host.locator("#quarryStatus")).toContainText("Buzzers are open");
  await host.locator("#quarryBoard").click();
  await expect(host.locator("#gem0-0")).toBeEnabled();

  await host.locator("#quarryLast").click();
  await ann.locator("#quarryStakeSend").click();
  await expect(ann.locator("#quarryMine")).toContainText("You staked");
  await expect(host.locator("#quarryAsk")).toBeEnabled();
  await twice("#quarryAsk");
  await ann.locator("#quarryAnswer").fill("my draft");
  await ann.waitForTimeout(500);
  host.once("dialog", (dialog) => dialog.accept());
  await host.locator("#quarryClose").click();
  await expect(host.getByText("Ann: my draft")).toBeVisible();
});

test("lobby: quitting asks first and keeps the seat of a player with points", async ({ browser }) => {
  const { host, players } = await openRoom(browser, "wheel", ["Ann", "Bo"]);
  const [ann] = players;
  await host.getByRole("button", { name: "Give 100 points to Ann" }).click();
  ann.once("dialog", (dialog) => dialog.dismiss());
  await ann.locator("#partyLeave").click();
  await expect(ann.locator("#partyLeave")).toBeVisible();
  await host.locator("#partyStart").click();
  ann.once("dialog", (dialog) => dialog.accept());
  await ann.locator("#partyLeave").click();
  await expect(players[1].locator("#wheelSpin")).toBeVisible();
  await ann.locator("#partyReturn").click();
  await expect(ann.locator("#partyLeave")).toBeVisible();
  await expect(ann.locator("main li").first()).toContainText("100");
});

test("wheel: everyone sees the letters that were guessed", async ({ browser }) => {
  const { host, board } = await openRoom(browser, "wheel", []);
  await host.locator("#partyStart").click();
  await expect(async () => {
    if (!(await host.locator("#letterZ").isVisible())) await host.locator("#wheelSpin").click({ timeout: 500 });
    await expect(host.locator("#letterZ")).toBeVisible({ timeout: 4000 });
  }).toPass({ timeout: 40000 });
  await host.locator("#letterZ").click();
  await expect(board.locator("#wheelUsed")).toHaveText("Z");
  await expect(board.locator("#wheelStatus")).toContainText("No Z");
});

test("board: a game window on another device follows the host's theme", async ({ browser }) => {
  const { host, board } = await openRoom(browser, "wheel", []);
  await host.locator("#themeSwitcherInput").selectOption({ index: 1 });
  const theme = await host.locator("#themeSwitcherInput").inputValue();
  await expect(board.locator("main")).toHaveClass(new RegExp(theme));
});

test("lobby: rooms open and close in browsers where scrolling returns a promise", async ({ page }) => {
  await page.addInitScript(() => {
    for (const name of ["scrollTo", "scrollBy", "scroll"] as const) {
      const original = window[name].bind(window) as (...args: unknown[]) => void;
      Object.assign(window, { [name]: async (...args: unknown[]) => original(...args) });
    }
  });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("dialog", (dialog) => dialog.accept());
  await page.goto("/party");
  await page.locator("#host-price-magic").click();
  await expect(page.locator("#partyStart")).toBeVisible();
  await page.reload();
  await expect(page.locator("#partyStart")).toBeVisible();
  await page.getByRole("button", { name: "Quit" }).click();
  await expect(page.locator("#host-wheel")).toBeVisible();
  expect(errors).toEqual([]);
});

test("board: every game stands in its own set, and the green screen stays one flat color", async ({ browser }) => {
  for (const [game, set] of [
    ["wheel", "wheel"],
    ["price", "shop"],
    ["price-pokemon", "cards"],
    ["quarry", "quarry"],
  ]) {
    const { host, board } = await openRoom(browser, game, []);
    await host.locator(game === "quarry" ? "#quarryBoard" : "#partyStart").click();
    await expect(board.locator(`[data-set="${set}"]`)).toBeVisible();
    await expect(board.locator(`[data-room="${set}"]`)).toBeVisible();
    await expect(board.locator("main")).toHaveCSS("color", "rgb(255, 255, 255)");
    await host.locator("#themeSwitcherInput").selectOption("chromaKey");
    await expect(board.locator("[data-room]")).toHaveCount(0);
    await expect(board.locator("main")).toHaveCSS("background-color", "rgb(0, 255, 0)");
    await host.context().close();
  }
});

test("the game window can be closed once its room is gone", async ({ browser }) => {
  const { host } = await openRoom(browser, "wheel", []);
  host.on("dialog", (dialog) => dialog.accept());
  const opening = host.context().waitForEvent("page");
  await host.locator("#partyOpenBoard").click();
  const board = await opening;
  await expect(board.locator("[data-logo=wheel]")).toBeVisible();
  await expect(board.locator("#boardQuit")).toHaveCount(0);
  await host.locator("#partyQuit").click();
  // The window may be gone before the click reports back.
  const closed = board.waitForEvent("close");
  await board
    .locator("#boardQuit")
    .click()
    .catch(() => {});
  await closed;
});

test("quitting a game window that may not close goes to the lobby", async ({ page }) => {
  await page.goto("/party");
  await page.goto("/party/board");
  await page.evaluate(() => (window.close = () => {}));
  await page.locator("#boardQuit").click();
  await expect(page.locator("#partyRoomInput")).toBeVisible();
});

test("party games are marked as beta in the chosen language", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#partyGamesLink [data-beta]")).toHaveText("Beta");
  await page.locator("#partyGamesLink").click();
  await expect(page.locator("h1 [data-beta]")).toHaveText("Beta");
  await page.locator("#languageInput").selectOption("fr");
  await expect(page.locator("h1 [data-beta]")).toHaveText("Bêta");
});

test("wheel: a letter that gets lost can be tapped again", async ({ browser }) => {
  const page = await (await browser.newContext()).newPage();
  let lose = false;
  await page.routeWebSocket(/\/api\/party\/ws/, (ws) => {
    const server = ws.connectToServer();
    ws.onMessage((message) => {
      if (lose && String(message).includes('"letter"')) lose = false;
      else server.send(message);
    });
  });
  await page.goto("/party");
  await page.locator("#host-wheel").click({ timeout: 15000 });
  await page.locator("#partyStart").click();
  await expect(async () => {
    if (await page.locator("#wheelSpin").isVisible()) await page.locator("#wheelSpin").click();
    await expect(page.locator("#letterT")).toBeEnabled({ timeout: 6000 });
  }).toPass({ timeout: 40000 });
  lose = true;
  await page.locator("#letterT").click();
  await expect(page.locator("#letterT")).toBeDisabled();
  await expect(page.locator("#letterT")).toBeEnabled();
  await page.locator("#letterT").click();
  await expect(page.locator("#wheelUsed")).toContainText("T");
});

test("the game window says so when its room is lost", async ({ page }) => {
  let watching = 0;
  let drop = () => {};
  await page.routeWebSocket(/\/api\/party\/ws/, (ws) => {
    const server = ws.connectToServer();
    drop = () => ws.close();
    ws.onMessage((message) => {
      const data = JSON.parse(String(message));
      if (data.action === "watch_room" && watching++) data.room = "0000";
      server.send(JSON.stringify(data));
    });
  });
  const host = await (await page.context().browser()!.newContext()).newPage();
  await host.goto("/party");
  await host.locator("#host-quarry").click({ timeout: 15000 });
  const room = (await host.locator("#partyRoomCode").innerText()).trim();
  await page.goto(`/party/board?room=${room}`);
  await expect(page.getByText(room)).toBeVisible();
  watching = 1;
  drop();
  await expect(page.locator("#boardQuit")).toBeVisible();
  await host.context().close();
});

test("the game window follows the host's theme without changing the browser's own", async ({ browser }) => {
  const { host } = await openRoom(browser, "wheel", []);
  const opening = host.context().waitForEvent("page");
  await host.locator("#partyOpenBoard").click();
  const board = await opening;
  await expect(board.locator("[data-logo=wheel]")).toBeVisible();
  const room = (await host.locator("#partyRoomCode").innerText()).trim();
  const picker = host.locator("#themeSwitcherInput");
  await board.evaluate(() => {
    const store = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "theme") document.title = "theme written";
      store.call(this, key, value);
    };
  });
  for (const theme of ["darkTheme", "slate", "educational"]) await picker.selectOption(theme);
  await expect(board.locator("main")).toHaveClass(/educational/);
  await expect(board.locator("html")).toHaveClass(/educational/);
  await expect(picker).toHaveValue("educational");
  expect(await board.title()).not.toBe("theme written");

  const elsewhere = await (await browser.newContext()).newPage();
  await elsewhere.goto(`/party/board?room=${room}`);
  await expect(elsewhere.locator("html")).toHaveClass(/educational/);
  expect(await elsewhere.evaluate(() => localStorage.getItem("theme"))).toBeNull();
});
