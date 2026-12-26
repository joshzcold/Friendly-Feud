import { readFile } from "fs/promises";
import path from "path";
import { expect, test, type Browser, type Page } from "@playwright/test";

const PIXEL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64"
);

async function openRoom(browser: Browser, game: string) {
  const newPage = async () => (await browser.newContext()).newPage();
  const host = await newPage();
  await host.goto("/party");
  await host.locator(`#host-${game}`).click();
  const room = (await host.locator("#partyRoomCode").innerText()).trim();
  const board = await newPage();
  await board.goto(`/party/board?room=${room}`);
  await expect(board.locator("#roomCodeText")).toHaveText(room);
  return { host, board, room, newPage };
}

const music = (board: Page) =>
  board.locator("#boardMusic").evaluate((el: HTMLAudioElement) => ({ paused: el.paused, volume: el.volume }));

for (const game of ["wheel", "price", "quarry"]) {
  test(`window: the ${game} host can hide the room code and use their own logo`, async ({ browser }) => {
    const { host, board, room, newPage } = await openRoom(browser, game);
    const code = board.getByText(room);
    await host.locator("#hideCode").click();
    await expect(code).toHaveCount(0);
    await expect(host.locator("#partyRoomCode")).toHaveText(room);

    await host.locator("#logoFile").setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: PIXEL });
    await expect(host.locator("#logoPreview")).toHaveJSProperty("naturalWidth", 1);
    await expect(board.locator("[data-custom-logo]")).toHaveJSProperty("naturalWidth", 1);
    await expect(board.locator("[data-logo]")).toHaveCount(0);
    const player = await newPage();
    await player.goto("/party");
    await player.locator("#partyRoomInput").fill(room);
    await player.locator("#partyNameInput").fill("Ann");
    await player.locator("#partyJoin").click();
    await expect(player.locator("[data-custom-logo]")).toBeVisible();

    await board.reload();
    await expect(board.locator("[data-custom-logo]")).toBeVisible();
    await expect(code).toHaveCount(0);
    await host.locator("#logoRemove").click();
    await expect(board.locator(`[data-logo="${game}"]`)).toBeVisible();

    await host.locator(game === "quarry" ? "#quarryBoard" : "#partyStart").click();
    await expect(board.locator("[data-set]")).toBeVisible();
    await expect(code).toHaveCount(0);
    await host.locator("#hideCode").click();
    await expect(code).toBeVisible();
  });
}

test("window: a hidden code is not given away while nobody has joined", async ({ browser }) => {
  for (const game of ["wheel", "price"]) {
    const { host, board, room } = await openRoom(browser, game);
    await host.locator("#hideCode").click();
    await host.locator("#partyStart").click();
    await expect(board.getByText("Waiting for players")).toBeVisible();
    await expect(board.getByText(room)).toHaveCount(0);
  }
});

test("window: the host plays, uploads and pauses music", async ({ browser }) => {
  const { host, board } = await openRoom(browser, "wheel");
  const player = board.locator("#boardMusic");
  await expect(player).toHaveAttribute("src", "/title.mp3");
  expect((await music(board)).paused).toBe(true);
  await board.locator("main").click();
  await host.locator("#musicToggle").click();
  await expect(host.locator("#musicToggle")).toHaveText("Pause");
  await expect.poll(() => music(board)).toEqual({ paused: false, volume: 0.4 });
  await host.locator("#musicVolume").fill("75");
  await expect.poll(async () => (await music(board)).volume).toBe(0.75);

  const track = await readFile(path.join(__dirname, "../../public/good-answer.mp3"));
  await host.locator("#musicFile").setInputFiles({ name: "song.mp3", mimeType: "audio/mpeg", buffer: track });
  await expect(player).toHaveAttribute("src", /^\/api\/party\/media\//);
  await expect.poll(async () => (await music(board)).paused).toBe(false);
  await expect.poll(() => player.evaluate((el: HTMLAudioElement) => el.currentTime)).toBeGreaterThan(0);

  // The music keeps going when the game starts.
  await host.locator("#partyStart").click();
  await expect(board.locator("[data-set]")).toBeVisible();
  expect((await music(board)).paused).toBe(false);
  await host.locator("#musicToggle").click();
  await expect.poll(async () => (await music(board)).paused).toBe(true);
  await host.locator("#musicRemove").click();
  await expect(player).toHaveAttribute("src", "/title.mp3");
});

test("window: files of the wrong kind are turned down", async ({ browser }) => {
  const { host } = await openRoom(browser, "wheel");
  const wrong = { name: "song.mp3", mimeType: "audio/mpeg", buffer: Buffer.from("not music at all") };
  await host.locator("#musicFile").setInputFiles(wrong);
  await expect(host.getByText("That file is not an MP3")).toBeVisible();
  await host.locator("#logoFile").setInputFiles({ ...wrong, name: "logo.png", mimeType: "image/png" });
  await expect(host.getByText("Unknown file type")).toBeVisible();
  await expect(host.locator("#logoPreview, #musicRemove")).toHaveCount(0);
});

test("window: a silenced window asks for a click", async ({ browser }) => {
  const { host, board } = await openRoom(browser, "wheel");
  await board.evaluate(() => {
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = () => Promise.reject(new DOMException("blocked", "NotAllowedError"));
    window.addEventListener("pointerdown", () => (HTMLMediaElement.prototype.play = play), { once: true });
  });
  await host.locator("#musicToggle").click();
  await board.locator("#boardUnmute").click();
  await expect(board.locator("#boardUnmute")).toHaveCount(0);
  await expect.poll(async () => (await music(board)).paused).toBe(false);
});
