import { expect, test, type Browser, type Page } from "@playwright/test";

async function openRoom(browser: Browser, game: string, names: string[]) {
  const newPage = async () => (await browser.newContext()).newPage();
  const host = await newPage();
  await host.goto("/party");
  await host.locator(`#host-${game}`).click();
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
  await host.locator("#partyStart").click();
  await ann.locator("#priceGuess").fill("34.99");
  await ann.locator("#priceLock").click();
  await expect(board.locator("#priceStatus")).toContainText("1 of 2");
  await expect(board.getByText("$34.99")).toHaveCount(0);
  await bo.locator("#priceGuess").fill("17,50");
  await bo.locator("#priceLock").click();
  await expect(board.locator("#priceStatus")).toContainText("2 of 2");
  await host.locator("#priceReveal").click();
  await expect(board.locator("#actualPrice")).toHaveText("$34.99");
  await expect(ann.locator("#myPoints")).toHaveText("+1500");
  await expect(bo.locator("#myPoints")).toHaveText("+500");
});

test("quarry: buzzing, judging and the last dig", async ({ browser }) => {
  const { host, board, players } = await openRoom(browser, "quarry", ["Ann", "Bo"]);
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
  await host.locator("#quarryAsk").click();
  await ann.locator("#quarryAnswer").fill("Mercury");
  await ann.locator("#quarryAnswerSend").click();
  await host.locator("#quarryClose").click();
  await host.getByRole("button", { name: "Correct" }).click();
  await host.locator("#quarryFinish").click();
  await expect(board.locator("#quarryStatus")).toContainText("closed");
});

test("rooms: refresh, switching games and custom packs", async ({ browser }) => {
  const { host, board, players } = await openRoom(browser, "wheel", ["Ann"]);
  const [ann] = players;
  await ann.reload();
  await expect(ann.locator("#partyLeave")).toBeVisible();
  await host.reload();
  await host.locator("#partySwitch").selectOption("price");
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
  await expect(host.locator("#partyScreen")).toContainText("Round 1 of");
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
