import { readFile } from "fs/promises";
import { expect, test, type BrowserContext } from "@playwright/test";

const PIXEL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64"
);

/** Card pictures come from other websites, so tests stand in for them. */
async function stubPictures(context: BrowserContext, status = 200) {
  const answer = { status, contentType: "image/png", body: status === 200 ? PIXEL : "" };
  await context.route("**/api/party/pictures/**", (route) => route.fulfill(answer));
  await context.route("**/api/party/card/*/image", (route) => route.fulfill(answer));
}

for (const [game, source, other] of [
  ["magic", "MTGJSON", "pokemon"],
  ["pokemon", "TCGdex", "magic"],
]) {
  test(`cards: ${game} can be hosted from the home screen with card pictures`, async ({ page, context }) => {
    await stubPictures(context);
    await page.goto("/party");
    await page.locator(`#host-price-${game}`).click();
    await expect(page.locator(`#pack-price-${game}`)).toHaveAttribute("aria-pressed", "true");
    const room = (await page.locator("#partyRoomCode").innerText()).trim();
    const board = await context.newPage();
    await board.goto(`/party/board?room=${room}`);
    await expect(board.locator(`[data-logo="${game}"]`)).toBeVisible();
    for (const id of ["pack-price", `pack-price-${other}`, `random-${other}`]) {
      await expect(page.locator(`#${id}`)).toHaveCount(0);
    }
    await expect(page.locator("#partyCreate")).toHaveAttribute("href", `/party/create?game=price&cards=${game}`);
    await page.locator(`#random-${game}`).click();
    // Random Pokémon cards wait for live prices from another site.
    await expect(page.locator(`#pack-price-${game}`)).toHaveAttribute("aria-pressed", "false", { timeout: 15000 });
    await expect(board.locator(`[data-logo="${game}"]`)).toBeVisible();
    await expect(page.locator(`a[download="price-${game}.json"]`)).toBeVisible();
    await page.locator(`#pack-price-${game}`).click();
    await page.locator("#partyStart").click();
    await expect(page.locator("main")).toContainText(source);
    await expect(page.locator("#productPhoto")).toHaveJSProperty("naturalWidth", 1);
  });
}

test("cards: the emoji is shown when a picture is not available", async ({ page, context }) => {
  await stubPictures(context, 502);
  await page.goto("/party");
  await page.locator("#host-price-magic").click();
  await page.locator("#partyStart").click();
  await expect(page.locator("main")).toContainText("Item 1 of 10");
  await expect(page.locator("#productPhoto")).toHaveCount(0);
});

test("cards: the host can deal random cards", async ({ page, context }) => {
  await stubPictures(context);
  await page.goto("/party");
  await page.locator("#host-price-magic").click();
  await page.locator("#random-magic").click();
  await expect(page.locator("#pack-price-magic")).toHaveAttribute("aria-pressed", "false");
  await page.locator("#partyStart").click();
  await expect(page.locator("main")).toContainText("Item 1 of 10");
  await expect(page.locator("#productPhoto")).toBeVisible();
});

test("cards: household items come without card options", async ({ page }) => {
  await page.goto("/party");
  await page.locator("#host-price").click();
  await expect(page.locator("#pack-price")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("[id^=pack-price-], [id^=random-]")).toHaveCount(0);
});

test("cards: the creator only offers the cards of the game it was opened from", async ({ page }) => {
  await page.goto("/party/create?game=price&cards=pokemon");
  await expect(page.locator("#cards-pokemon")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#cards-magic")).toHaveCount(0);
  await page.goto("/party/create?game=price");
  await expect(page.locator("#cards-magic")).toBeVisible();
  await expect(page.locator("#cards-pokemon")).toBeVisible();
});

test("cards: the creator looks up cards and adds random ones", async ({ page, context }) => {
  await stubPictures(context);
  await page.goto("/party/create?game=price");
  const search = page.locator("#cardSearch");
  await search.fill("jace, the mind");
  await expect(page.locator("#cardOption0")).toContainText("Jace, the Mind Sculptor");
  await search.press("ArrowDown");
  await expect(page.locator("#cardOption1")).toHaveAttribute("aria-selected", "true");
  await search.fill("lightning bolt alpha");
  await expect(page.locator("#cardOption0")).toContainText("Limited Edition Alpha");
  await expect(page.locator("[role=option]")).toHaveCount(1);
  await search.press("Enter");
  await expect(page.locator("#product0Name")).toHaveValue("Lightning Bolt");
  await expect(page.locator("#product0Photo")).toBeVisible();
  await expect(search).toHaveValue("");

  await page.locator("#cardRandom").click();
  await expect(page.locator("#product10Name")).not.toHaveValue("");
  await search.fill("zzzzqqq");
  await expect(page.locator("#cardOptions")).toContainText("No cards found");
  await search.press("Escape");

  const waiting = page.waitForEvent("download");
  await page.locator("#creatorSave").click();
  const pack = JSON.parse(await readFile(await (await waiting).path(), "utf8"));
  expect(pack.products).toHaveLength(11);
  expect(pack.products[0].card).toBe("magic:209");
  expect(pack.credit).toContain("MTGJSON");
});
