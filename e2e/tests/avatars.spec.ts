import type { Browser, Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { PlayerType, Setup } from "./lib/Setup.js";
import { AdminPage } from "./models/AdminPage.js";
import { AvatarPicker } from "./models/AvatarPicker.js";
import { BuzzerPage } from "./models/BuzzerPage.js";
import { LoginPage } from "./models/LoginPage.js";

/** Joins the room up to the team picker, where the avatar picker is shown. */
async function joinWithoutTeam(browser: Browser, s: Setup, name: string, serverDelayMs = 0): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  if (serverDelayMs > 0) {
    // Simulate a slow connection by holding back every message from the server.
    await page.routeWebSocket(/\/api\/ws/, (ws) => {
      const server = ws.connectToServer();
      server.onMessage((message) => setTimeout(() => ws.send(message), serverDelayMs));
    });
  }
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const loginPage = new LoginPage(page);
  await loginPage.roomCodeInput.fill(s.roomCode as string);
  await loginPage.playerNameInput.fill(name);
  await loginPage.joinRoomButton.click();
  await expect(new AvatarPicker(page).root).toBeVisible();
  return page;
}

async function play(page: Page, team: 0 | 1) {
  await page.getByTestId(team === 0 ? "joinTeam1" : "joinTeam2").click();
  await page.getByTestId("registerBuzzerButton").click();
  await expect(new AvatarPicker(page).editButton).toBeVisible();
}

test("players can pick an avatar that shows in the game and the host can turn avatars off", async ({ browser }) => {
  const s = new Setup(browser);
  const host = await s.host();
  const spectator = await s.addPlayer(PlayerType.SPECTATOR);

  const player = await joinWithoutTeam(browser, s, "Avatar Player");
  const picker = new AvatarPicker(player);
  await picker.choose(2, "🦊", "teal");
  await expect(picker.preview).toHaveText("🦊");

  await play(player, 0);
  await expect(picker.root).not.toBeVisible();

  const teamAvatar = spectator.page.getByRole("img", { name: "🦊" });
  await expect(teamAvatar).toBeVisible();

  await picker.editButton.click();
  await picker.choose(5, "🚀");
  await expect(spectator.page.getByRole("img", { name: "🚀" })).toBeVisible();
  await expect(teamAvatar).not.toBeVisible();

  await new AdminPage(host.page).openSettings();
  await host.page.getByLabel("Player Avatars").uncheck();
  await expect(spectator.page.getByRole("img", { name: "🚀" })).not.toBeVisible();
  await expect(picker.editButton).not.toBeVisible();
});

test("quick emoji and color picks both stick on a slow connection", async ({ browser }) => {
  const s = new Setup(browser);
  await s.host();
  const spectator = await s.addPlayer(PlayerType.SPECTATOR);
  const player = await joinWithoutTeam(browser, s, "Slow Player", 700);
  const picker = new AvatarPicker(player);

  await picker.pageDot(2).click();
  await picker.emoji("🦊").click();
  await picker.color("teal").click();
  await picker.pageDot(4).click();
  await picker.emoji("🍕").click();
  await picker.color("pink").click();

  // Late replies for the earlier picks must not roll the picker back.
  await expect(picker.preview).toHaveText("🍕");
  await player.waitForTimeout(1500);
  await expect(picker.preview).toHaveText("🍕");
  await expect(picker.preview).toHaveCSS("background-color", "rgb(236, 72, 153)");

  await play(player, 0);
  const avatar = spectator.page.getByRole("img", { name: "🍕" });
  await expect(avatar).toBeVisible();
  await expect(avatar).toHaveCSS("background-color", "rgb(236, 72, 153)");
});

test("a pick the server never receives is undone after a timeout", async ({ browser }) => {
  const s = new Setup(browser);
  await s.host();
  const page = await (await browser.newContext()).newPage();
  // Drop set_avatar messages on their way to the server, as if they were lost.
  await page.routeWebSocket(/\/api\/ws/, (ws) => {
    const server = ws.connectToServer();
    ws.onMessage((message) => {
      if (!String(message).includes('"set_avatar"')) server.send(message);
    });
  });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const loginPage = new LoginPage(page);
  await loginPage.roomCodeInput.fill(s.roomCode as string);
  await loginPage.playerNameInput.fill("Lost Pick");
  await loginPage.joinRoomButton.click();

  const picker = new AvatarPicker(page);
  const serverEmoji = (await picker.preview.textContent()) as string;
  const lostEmoji = serverEmoji === "🍕" ? "🌮" : "🍕";
  await picker.choose(4, lostEmoji);
  await expect(picker.preview).toHaveText(lostEmoji);

  await expect(picker.preview).toHaveText(serverEmoji, { timeout: 8000 });
});

test("the host can turn avatars back on", async ({ browser }) => {
  const s = new Setup(browser);
  const host = await s.host();
  const spectator = await s.addPlayer(PlayerType.SPECTATOR);
  const player = await joinWithoutTeam(browser, s, "Toggle Player");
  await new AvatarPicker(player).choose(3, "🐙");
  await play(player, 1);

  await new AdminPage(host.page).openSettings();
  const avatarsSetting = host.page.getByLabel("Player Avatars");
  await avatarsSetting.uncheck();
  await expect(spectator.page.getByRole("img", { name: "🐙" })).not.toBeVisible();

  await avatarsSetting.check();
  await expect(spectator.page.getByRole("img", { name: "🐙" })).toBeVisible();
  await expect(new AvatarPicker(player).editButton).toBeVisible();
});

test("the picker shows the player's name and pages through emoji with dots and arrows", async ({ browser }) => {
  const s = new Setup(browser);
  await s.host();
  const player = await joinWithoutTeam(browser, s, "Pager");
  const picker = new AvatarPicker(player);

  await expect(picker.playerName).toHaveText("Pager");

  await picker.pageDot(0).click();
  await expect(picker.pageLabel).toHaveText("Faces");
  await expect(picker.prevPageButton).toBeDisabled();
  await expect(picker.emoji("😀")).toBeInViewport();
  await expect(picker.emoji("🤠")).not.toBeInViewport();

  await picker.nextPageButton.click();
  await expect(picker.pageLabel).toHaveText("Characters");
  await expect(picker.emoji("🤠")).toBeInViewport();
  await expect(picker.emoji("😀")).not.toBeInViewport();

  await picker.pageDot(5).click();
  await expect(picker.pageLabel).toHaveText("Fun");
  await expect(picker.nextPageButton).toBeDisabled();

  await picker.prevPageButton.click();
  await expect(picker.pageLabel).toHaveText("Food");
  await picker.emoji("🍕").click();
  await expect(picker.preview).toHaveText("🍕");
  await expect(picker.emoji("🍕")).toHaveAttribute("aria-pressed", "true");
});

test("swiping the emoji carousel moves to the next page", async ({ browser }) => {
  const s = new Setup(browser);
  await s.host();
  const player = await joinWithoutTeam(browser, s, "Swiper");
  const picker = new AvatarPicker(player);

  await picker.pageDot(0).click();
  await expect(picker.pageLabel).toHaveText("Faces");
  await expect(picker.emoji("😀")).toBeInViewport({ ratio: 1 });
  // A partial swipe (40% of a page) should snap forward to the following page.
  await player
    .locator("#avatarPicker .snap-x")
    .evaluate((el) => el.scrollBy({ left: el.clientWidth * 0.4, behavior: "smooth" }));
  await expect(picker.pageLabel).toHaveText("Characters");
  await expect(picker.emoji("🤠")).toBeInViewport();
});

test("reopening the picker mid-game starts on the current emoji's page", async ({ browser }) => {
  const s = new Setup(browser);
  await s.host();
  const player = await joinWithoutTeam(browser, s, "Reopener");
  const picker = new AvatarPicker(player);
  await picker.choose(4, "🍕");
  await play(player, 0);

  for (let i = 0; i < 2; i++) {
    await picker.editButton.click();
    await expect(picker.pageLabel).toHaveText("Food");
    await expect(picker.emoji("🍕")).toBeInViewport();
    await picker.editButton.click();
    await expect(picker.root).not.toBeVisible();
  }

  await picker.editButton.click();
  await picker.choose(5, "🚀");
  await picker.editButton.click();
  await picker.editButton.click();
  await expect(picker.pageLabel).toHaveText("Fun");
  await expect(picker.emoji("🚀")).toBeInViewport();
});

test("the picker stays on its page when the screen width changes", async ({ browser }) => {
  const s = new Setup(browser);
  await s.host();
  const player = await joinWithoutTeam(browser, s, "Rotator");
  const picker = new AvatarPicker(player);
  await picker.pageDot(4).click();
  await expect(picker.emoji("🍕")).toBeInViewport({ ratio: 1 });

  for (const width of [390, 900, 390]) {
    await player.setViewportSize({ width, height: 844 });
    await expect(picker.pageLabel).toHaveText("Food");
    await expect(picker.emoji("🍕")).toBeInViewport({ ratio: 1 });
  }
});

test("the avatar header button shows the player and toggles to Done", async ({ browser }) => {
  const s = new Setup(browser);
  await s.host();
  const player = await joinWithoutTeam(browser, s, "Header");
  const picker = new AvatarPicker(player);
  await picker.choose(3, "🦋");
  await play(player, 1);

  await expect(picker.editButton).toContainText("🦋");
  await expect(picker.editButton).toContainText("Header");
  await expect(picker.editButton).toHaveAttribute("aria-expanded", "false");

  await picker.editButton.click();
  await expect(picker.editButton).toContainText("Done");
  await expect(picker.editButton).toHaveAttribute("aria-expanded", "true");
  await expect(picker.root).toBeVisible();

  await picker.editButton.click();
  await expect(picker.editButton).toContainText("Header");
  await expect(picker.root).not.toBeVisible();
});

test("avatars show on the round screen, buzzer popup and admin views", async ({ browser }) => {
  const s = new Setup(browser);
  const host = await s.host();
  const adminPage = new AdminPage(host.page);
  const spectator = await s.addPlayer(PlayerType.SPECTATOR);

  const fox = await joinWithoutTeam(browser, s, "Fox");
  await new AvatarPicker(fox).choose(2, "🦊", "teal");
  await play(fox, 0);
  const panda = await joinWithoutTeam(browser, s, "Panda");
  await new AvatarPicker(panda).choose(2, "🐼", "pink");
  await play(panda, 1);

  await adminPage.gameSelector.selectOption({ index: 1 });
  await adminPage.startRoundOneButton.click();

  const playerList = host.page.getByTestId("playersList");
  await expect(playerList.getByRole("img", { name: "🦊" })).toBeVisible();
  await expect(playerList.getByRole("img", { name: "🐼" })).toBeVisible();

  const team0Avatars = spectator.page.getByTestId("team0Avatars");
  const team1Avatars = spectator.page.getByTestId("team1Avatars");
  await expect(team0Avatars.getByRole("img", { name: "🦊" })).toBeVisible();
  await expect(team1Avatars.getByRole("img", { name: "🐼" })).toBeVisible();
  await expect(team0Avatars.getByRole("img", { name: "🦊" })).not.toHaveClass(/ring-primary/);

  await new BuzzerPage(fox).buzzerButton.click();

  await expect(spectator.page.getByTestId("buzzerPopupAvatar")).toHaveText("🦊");
  await expect(team0Avatars.getByRole("img", { name: "🦊" })).toHaveClass(/ring-primary/);
  await expect(team1Avatars.getByRole("img", { name: "🐼" })).not.toHaveClass(/ring-primary/);

  const buzzRow = host.page.locator("tr", { has: host.page.getByTestId("playerBuzzed0NameText") });
  await expect(buzzRow.getByRole("img", { name: "🦊" })).toBeVisible();
  await expect(host.page.getByTestId("playerBuzzed0NameText")).toHaveText("Fox");
  const playerBuzzRow = fox.getByTestId("buzzedList0Name").locator("..");
  await expect(playerBuzzRow.getByRole("img", { name: "🦊" })).toBeVisible();
});
