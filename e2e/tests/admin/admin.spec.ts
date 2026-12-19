import { PATHS } from "@/e2e/utils/constants";
import { expect, test } from "@playwright/test";
import { PlayerType, Setup } from "../lib/Setup";
import { AdminPage } from "../models/AdminPage";
import { BuzzerPage } from "../models/BuzzerPage";
import { GamePage } from "../models/GamePage";

let s: Setup;
let host: Awaited<ReturnType<Setup["host"]>>;
let adminPage: AdminPage;

test.beforeEach(async ({ browser }) => {
  s = new Setup(browser);
  host = await s.host();
  adminPage = new AdminPage(host.page);
});

test("has correct room code", async ({ baseURL }) => {
  const gamePage = new GamePage(host.page);
  const gameUrl = await adminPage.openGameWindowButton.getAttribute("href");
  await host.page.goto(gameUrl as string);
  expect(host.page.url()).toEqual(baseURL + "/game");
  expect(await gamePage.roomCodeText.innerText()).toEqual(s.roomCode);
});

test("can join game", async () => {
  const player = await s.addPlayer();
  const buzzerPagePlayer = new BuzzerPage(player.page);
  await expect(buzzerPagePlayer.titleLogoImg).toBeVisible();
  expect(await buzzerPagePlayer.waitingForHostText.innerText()).toEqual("Waiting for host to start");
});

test("can pick game", async () => {
  const player = await s.addPlayer();
  await adminPage.gameSelector.selectOption({ index: 1 });
  await adminPage.startRoundOneButton.click();
  const buzzerPage = new BuzzerPage(player.page);
  await expect(buzzerPage.answers[0].unanswered).toBeVisible();
});

test("can select final round answers", async () => {
  const player = await s.addPlayer();
  const fileChooserPromise = host.page.waitForEvent("filechooser");
  await adminPage.gamePickerFileUpload.click();
  const fileChooser = await fileChooserPromise;
  await fileChooser.setFiles(PATHS.GAME_JSON);
  await adminPage.startRoundOneButton.click();
  const buzzerPage = new BuzzerPage(player.page);
  await adminPage.finalRound.button.click();

  await adminPage.finalRound.answers[0].input.fill("test 1");
  await adminPage.finalRound.answers[0].selector.selectOption({ index: 1 });
  await adminPage.finalRound.answers[0].reveal.click();
  await adminPage.finalRound.answers[0].submit.click();

  await adminPage.finalRound.answers[1].input.fill("test 2");
  await adminPage.finalRound.answers[1].selector.selectOption({ index: 1 });
  await adminPage.finalRound.answers[1].reveal.click();
  await adminPage.finalRound.answers[1].submit.click();

  await expect(async () => {
    expect(await buzzerPage.finalRound.answers[0][0].innerText()).toBe("TEST 1");
    expect(await buzzerPage.finalRound.answers[0][1].innerText()).toBe("TEST 2");
  }).toPass({ timeout: 5000 });

  await adminPage.startFinalRound2Button.click();

  await adminPage.finalRound.answers[1].input.fill("test 3");
  await adminPage.finalRound.answers[1].selector.selectOption({ index: 1 });
  await adminPage.finalRound.answers[1].reveal.click();
  await adminPage.finalRound.answers[1].submit.click();

  await adminPage.revealFirstRoundFinalButton.click();

  await expect(async () => {
    expect(await buzzerPage.finalRound.answers[0][0].innerText()).toBe("TEST 1");
    expect(await buzzerPage.finalRound.answers[0][1].innerText()).toBe("TEST 2");
    expect(await buzzerPage.finalRound.answers[1][1].innerText()).toBe("TEST 3");
  }).toPass({ timeout: 5000 });
});

test("team vs team final round gives each player's points to their own team", async () => {
  const spectator = await s.addPlayer(PlayerType.SPECTATOR);
  const gamePage = new GamePage(spectator.page);
  const page = adminPage.page;

  await adminPage.gameSelector.selectOption({ index: 1 });
  await adminPage.openSettings();
  await page.locator("#finalRoundTeamsInput").check();
  await page.locator("#closeSettingsButton").click();
  await adminPage.finalRound.button.click();

  // Player 1 scores for the first team.
  await adminPage.finalRound.answers[0].input.fill("Answer One");
  await adminPage.finalRound.answers[0].selector.selectOption({ index: 1 });
  await adminPage.finalRound.answers[0].reveal.click();
  await adminPage.finalRound.answers[0].submit.click();
  await expect(gamePage.finalRound.points[0][0]).toBeVisible();
  const points = (await gamePage.finalRound.points[0][0].textContent())!.trim();

  // The TV shows a total per team and no shared win.
  await expect(spectator.page.locator("#finalRoundTeam0TotalPointsText")).toHaveText(points);
  await expect(spectator.page.locator("#finalRoundTeam1TotalPointsText")).toHaveText("0");
  await expect(spectator.page.locator("#finalRoundTotalPointsText")).toHaveCount(0);

  const giveTeam0 = page.locator("#finalRoundTeam0GivePointsButton");
  await giveTeam0.click();
  await expect(giveTeam0).toBeDisabled();
  // Player 2 has not been given points yet (the button is disabled only because they have 0 points).
  await expect(page.locator("#finalRoundTeam1GivePointsButton")).toHaveText("Give 0 points");

  await adminPage.startRoundOneButton.click();
  await expect(page.locator("#adminTeam0Score")).toHaveText(points);
  await expect(page.locator("#adminTeam1Score")).toHaveText("0");

  // Coming back to the final round still knows player 1 was paid, so they cannot be paid twice.
  await adminPage.finalRound.button.click();
  await expect(giveTeam0).toBeDisabled();
  await expect(giveTeam0).toHaveText("Points given");
  await expect(page.locator("#finalRoundSwapTeamsButton")).toBeDisabled();
});

test("team vs team final round can swap which team each player plays for", async () => {
  const spectator = await s.addPlayer(PlayerType.SPECTATOR);
  const gamePage = new GamePage(spectator.page);
  const page = adminPage.page;

  await adminPage.gameSelector.selectOption({ index: 1 });
  await adminPage.openSettings();
  await page.locator("#finalRoundTeamsInput").check();
  await page.locator("#closeSettingsButton").click();
  await adminPage.finalRound.button.click();

  await expect(page.locator("#finalRoundTeam0TitleText")).toContainText("Alpha");
  await page.locator("#finalRoundSwapTeamsButton").click();
  await expect(page.locator("#finalRoundTeam0TitleText")).toContainText("Bravo");
  await expect(page.locator("#finalRoundTeam1TitleText")).toContainText("Alpha");
  await expect(spectator.page.locator("#finalRoundTeam0NameText")).toContainText("Bravo");

  // Player 1 now scores for the second team.
  await adminPage.finalRound.answers[0].input.fill("Answer One");
  await adminPage.finalRound.answers[0].selector.selectOption({ index: 1 });
  await adminPage.finalRound.answers[0].reveal.click();
  await adminPage.finalRound.answers[0].submit.click();
  await expect(gamePage.finalRound.points[0][0]).toBeVisible();
  const points = (await gamePage.finalRound.points[0][0].textContent())!.trim();

  await expect(page.locator("#finalRoundTeam1GivePointsButton")).toBeDisabled(); // player 2 has no points yet
  await page.locator("#finalRoundTeam0GivePointsButton").click();
  await expect(page.locator("#finalRoundSwapTeamsButton")).toBeDisabled();

  await adminPage.startRoundOneButton.click();
  await expect(page.locator("#adminTeam0Score")).toHaveText("0");
  await expect(page.locator("#adminTeam1Score")).toHaveText(points);
});

test("final round multiplier multiplies the final round totals", async () => {
  const spectator = await s.addPlayer(PlayerType.SPECTATOR);
  const gamePage = new GamePage(spectator.page);
  const page = adminPage.page;

  await adminPage.gameSelector.selectOption({ index: 1 });
  await adminPage.openSettings();
  await page.locator("#finalRoundTeamsInput").check();
  await page.locator("#closeSettingsButton").click();
  await adminPage.finalRound.button.click();

  await page.locator("#finalRoundMultiplierInput").fill("2");
  await expect(spectator.page.locator("#finalRoundMultiplyText")).toHaveText("x2");

  await adminPage.finalRound.answers[0].input.fill("Answer One");
  await adminPage.finalRound.answers[0].selector.selectOption({ index: 1 });
  await adminPage.finalRound.answers[0].reveal.click();
  await adminPage.finalRound.answers[0].submit.click();
  await expect(gamePage.finalRound.points[0][0]).toBeVisible();
  const points = parseInt((await gamePage.finalRound.points[0][0].textContent())!.trim());

  // The answer itself shows its normal points; the totals are doubled.
  await expect(spectator.page.locator("#finalRoundTeam0TotalPointsText")).toHaveText(String(points * 2));
  await expect(page.locator("#finalRoundTeam0TotalText")).toHaveText(String(points * 2));

  await page.locator("#finalRoundTeam0GivePointsButton").click();
  // The multiplier and player 1's scoring are locked, so the totals keep matching the team score.
  await expect(page.locator("#finalRoundMultiplierInput")).toBeDisabled();
  await expect(adminPage.finalRound.answers[0].selector).toBeDisabled();
  await expect(adminPage.finalRound.answers[0].submit).toBeDisabled();

  await adminPage.startRoundOneButton.click();
  await expect(page.locator("#adminTeam0Score")).toHaveText(String(points * 2));
});

test("can hide game board from player", async () => {
  const player1 = await s.addPlayer();
  const buzzerPage1 = new BuzzerPage(player1.page);

  await adminPage.gameSelector.selectOption({ index: 1 });
  await adminPage.startRoundOneButton.click({ timeout: 2000 });
  await expect(buzzerPage1.playerBlindFoldedText).not.toBeVisible({ timeout: 2000 });
  await adminPage.players.hideGameButtons.team1[0].click({ timeout: 2000 });
  await expect(buzzerPage1.playerBlindFoldedText).toBeVisible({ timeout: 2000 });
});

test("can answer final round questions", async () => {
  const spectator = await s.addPlayer(PlayerType.SPECTATOR);
  const gamePage = new GamePage(spectator.page);

  await adminPage.gameSelector.selectOption({ index: 1 });
  await adminPage.finalRound.button.click();

  await adminPage.finalRound.answers[0].input.fill("Answer One");
  await adminPage.finalRound.answers[0].selector.selectOption({ index: 1 });

  await expect(async () => {
    const finalRound0Text = await adminPage.page.$eval(
      "#finalRoundAnswer0Selector",
      (sel: HTMLSelectElement) => sel.options[sel.options.selectedIndex].textContent
    );
    const finalRound0PointsValue = parseInt(finalRound0Text!.replace(/^\D+/g, ""));
    await adminPage.finalRound.answers[0].reveal.click();
    await adminPage.finalRound.answers[0].submit.click();

    await expect(gamePage.finalRound.answers[0][0]).toBeVisible();
    await expect(gamePage.finalRound.points[0][0]).toBeVisible();
    expect(await gamePage.finalRound.points[0][0].textContent()).toBe(finalRound0PointsValue.toString());
  }).toPass({ timeout: 5000 });
});

test("quit button should quit game and return to home page", async () => {
  await host.page.goto("/");
  await adminPage.quitButton.click();
  await expect(host.page).toHaveURL("/");
});
