import { readFile } from "fs/promises";
import { expect, test, type Page } from "@playwright/test";

async function save(page: Page) {
  const waiting = page.waitForEvent("download");
  await page.locator("#creatorSave").click();
  const file = await waiting;
  return {
    name: file.suggestedFilename(),
    path: await file.path(),
    pack: JSON.parse(await readFile(await file.path(), "utf8")),
  };
}

/** Loads a saved file into a new room, and returns the projector window after the host starts. */
async function play(page: Page, game: string, path: string) {
  await page.goto("/party");
  await page.locator(`#host-${game}`).click();
  const room = (await page.locator("#partyRoomCode").innerText()).trim();
  const board = await page.context().newPage();
  await board.goto(`/party/board?room=${room}`);
  await expect(board.getByText(room)).toBeVisible();
  await page
    .locator("#partyPack")
    .setInputFiles({ name: "pack.json", mimeType: "application/json", buffer: await readFile(path) });
  return board;
}

test("creator: a wheel game can be built, saved and played", async ({ page: host }) => {
  await host.goto("/party");
  await expect(host.locator("#host-wheel")).toBeVisible();
  await expect(host.locator("#partyCreate")).toHaveCount(0);
  await host.locator("#host-wheel").click();
  const opening = host.waitForEvent("popup");
  await host.locator("#partyCreate").click();
  const page = await opening;
  await expect(page.locator("#create-wheel")).toHaveAttribute("aria-pressed", "true");
  await page.locator("#creatorSave").click();
  await expect(page.locator("#puzzle0PhraseError")).toBeVisible();
  await page.locator("#puzzle0Phrase").fill("123");
  await expect(page.locator("#puzzle0PhraseError")).toContainText("A to Z");
  await page.locator("#puzzle0Hint").fill("Second");
  await page.locator("#puzzle0Phrase").fill("Later on");
  await page.locator("#addPuzzle").click();
  await page.locator("#puzzle1Hint").fill("First hint");
  await page.locator("#puzzle1Phrase").fill("Élan vital");
  await page.locator("#puzzle1Up").click();
  await page.locator("#creatorName").fill("my wheel");
  const { name, path, pack } = await save(page);
  expect(name).toBe("my wheel.json");
  expect(pack.puzzles).toEqual([
    { hint: "First hint", phrase: "Élan vital" },
    { hint: "Second", phrase: "Later on" },
  ]);
  const board = await play(page, "wheel", path);
  await page.locator("#partyStart").click();
  await expect(board.getByText("First hint")).toBeVisible();
});

test("creator: a price game can be built, saved and played", async ({ page }) => {
  await page.goto("/party/create?game=price");
  await page.locator("#currency").fill("eur");
  await page.locator("#product0Name").fill("Test teapot");
  await page.locator("#product0Price").fill("12.5");
  await page.locator("#rounds").fill("2");
  await page.locator("#creatorSave").click();
  await expect(page.locator("#roundsError")).toBeVisible();
  await page.locator("#rounds").fill("1");
  const { path, pack } = await save(page);
  expect(pack).toMatchObject({ currency: "EUR", rounds: 1, products: [{ name: "Test teapot", price: 12.5 }] });
  const board = await play(page, "price", path);
  await page.locator("#partyStart").click();
  await expect(board.getByText("Test teapot")).toBeVisible();
});

test("creator: a quarry game can be built, saved and played", async ({ page }) => {
  await page.goto("/party/create?game=quarry");
  await page.locator("#seam0Name").fill("Test topic");
  for (const last of [3, 2]) await page.locator(`#seam0Gem${last}Remove`).click();
  for (const id of ["seam0Gem0", "seam0Gem1", "last"]) {
    await page.locator(`#${id}Question`).fill(`${id} question`);
    await page.locator(`#${id}Answer`).fill(`${id} answer`);
  }
  await page.locator("#lastTopic").fill("Finale");
  const { path, pack } = await save(page);
  expect(pack.seams[0].gems).toHaveLength(2);
  const board = await play(page, "quarry", path);
  await page.locator("#quarryBoard").click();
  await expect(page.locator("#gem0-0")).toBeVisible();
  await expect(page.getByText("Test topic")).toBeVisible();
  await page.locator("#gem0-0").click();
  await expect(board.locator("#quarryQuestion")).toHaveText("seam0Gem0 question");
});

test("creator: opening a file picks its game and keeps fields it cannot edit", async ({ page }) => {
  await page.goto("/party/create?game=wheel");
  const file = {
    currency: "USD",
    note: "keep me",
    products: [{ name: "Lamp", blurb: "", icon: "", price: 5, sku: "L1" }],
  };
  await page.locator("#creatorOpen").setInputFiles({
    name: "lamps.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(file)),
  });
  await expect(page.locator("#product0Name")).toHaveValue("Lamp");
  await expect(page.locator("#creatorName")).toHaveValue("lamps");
  await page.locator("#product0Price").fill("6");
  const { pack } = await save(page);
  expect(pack).toEqual({ ...file, products: [{ ...file.products[0], price: 6 }] });

  await page.locator("#creatorOpen").setInputFiles({
    name: "feud.json",
    mimeType: "application/json",
    buffer: Buffer.from('{"rounds":[]}'),
  });
  await expect(page.getByText("This file is not a party game")).toBeVisible();
  await expect(page.locator("#product0Name")).toHaveValue("Lamp");
});

for (const game of ["wheel", "price", "quarry"]) {
  test(`creator: the ${game} example opens and saves unchanged`, async ({ page }) => {
    await page.goto(`/party/create?game=${game}`);
    const example = await (await page.request.get(`/api/party/packs/${game}`)).json();
    const [field, value] = {
      wheel: ["#puzzle1Phrase", example.puzzles?.[1].phrase],
      price: ["#product1Name", example.products?.[1].name],
      quarry: ["#seam1Name", example.seams?.[1].name],
    }[game]!;
    // A click before the page is ready does nothing, so it is repeated.
    await expect(async () => {
      await page.locator("#creatorExample").click();
      await expect(page.locator(field)).toHaveValue(value, { timeout: 2000 });
    }).toPass();
    const { pack } = await save(page);
    expect(pack).toEqual(example);
  });
}

test("creator: unsaved changes are not discarded without asking", async ({ page }) => {
  await page.goto("/party/create?game=wheel");
  await page.locator("#puzzle0Phrase").fill("Keep this");
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.locator("#creatorNew").click();
  await expect(page.locator("#puzzle0Phrase")).toHaveValue("Keep this");
  page.once("dialog", (dialog) => dialog.accept());
  await page.locator("#creatorNew").click();
  await expect(page.locator("#puzzle0Phrase")).toHaveValue("");
});

test("creator: an item can have a photo instead of an emoji", async ({ page }) => {
  const png = await readFile("../public/favicon/icon.png");
  // Bytes after the end of a PNG are ignored, so this is a valid picture just under the limit.
  const large = Buffer.concat([png, Buffer.alloc(2 * 1024 * 1024 - png.length)]);
  const upload = (item: number, name: string, buffer: Buffer) =>
    page.locator(`#product${item}PhotoFile`).setInputFiles({ name, mimeType: "image/png", buffer });

  await page.goto("/party/create?game=price");
  await page.locator("#product0Icon").fill("🪑");
  await upload(0, "fake.png", Buffer.from("RIFF0000WEBPVP8 "));
  await expect(page.getByText("Unknown file type in image upload")).toBeVisible();
  await upload(0, "huge.png", Buffer.concat([large, Buffer.alloc(1)]));
  await expect(page.getByText("Image too large, the limit is 2MB")).toBeVisible();
  await upload(0, "photo.png", large);
  await expect(page.locator("#product0Photo")).toBeVisible();
  await page.locator("#product0PhotoRemove").click();
  await expect(page.locator("#product0Icon")).toHaveValue("🪑");

  for (const item of [0, 1, 2]) {
    if (item) await page.locator("#addProduct").click();
    await upload(item, "photo.png", large);
    await page.locator(`#product${item}Name`).fill(`Item ${item}`);
    await page.locator(`#product${item}Price`).fill("5");
  }
  await page.locator("#addProduct").click();
  await page.locator("#product3Name").fill("Emoji item");
  await page.locator("#product3Price").fill("5");
  await page.locator("#product3Icon").fill("🧦");

  const { path } = await save(page);
  await page.locator("#creatorOpen").setInputFiles(path);
  await expect(page.locator("#product2Photo")).toBeVisible();

  const board = await play(page, "price", path);
  await page.locator("#partyStart").click();
  await expect(board.getByText("Item 0")).toBeVisible();
  const photo = board.locator("#productPhoto");
  await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await page.locator("#partyRound").selectOption("3");
  await expect(board.getByText("🧦")).toBeVisible();
  await expect(photo).toHaveCount(0);
});

test("creator: the random picks and extra endings of the examples can be changed", async ({ page }) => {
  await page.goto("/party/create?game=quarry");
  await expect(async () => {
    await page.locator("#creatorExample").click();
    await expect(page.locator("#topics")).toHaveValue("5", { timeout: 2000 });
  }).toPass();
  await page.locator("#topics").fill("");
  await page.locator("#lastQuestion").fill("My own ending?");
  while (await page.locator("#last1Remove").count()) await page.locator("#last1Remove").click();
  await expect(page.locator("#lastRemove")).toHaveCount(0);
  await page.locator("#addLast").click();
  await page.locator("#creatorSave").click();
  await expect(page.locator("#last1QuestionError")).toBeVisible();
  await page.locator("#last1Remove").click();
  for (let i = (await page.locator("[id^=seam][id$=Name]").count()) - 1; i > 1; i--) {
    await page.locator(`#seam${i}Remove`).click();
  }
  const { pack } = await save(page);
  expect(pack).toMatchObject({ topics: 0, last: { question: "My own ending?" }, lasts: [] });
  expect(pack.seams).toHaveLength(2);

  await page.locator("#create-wheel").click();
  await page.locator("#creatorExample").click();
  await expect(page.locator("#rounds")).toHaveValue("6");
  await page.locator("#rounds").fill("999");
  await page.locator("#creatorSave").click();
  await expect(page.locator("#roundsError")).toBeVisible();
  await page.locator("#rounds").fill("2");
  expect((await save(page)).pack.rounds).toBe(2);
});
