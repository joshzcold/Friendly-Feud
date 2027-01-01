import { expect, test } from "@playwright/test";
import { PlayerType, Setup } from "../lib/Setup";
import { AdminPage } from "../models/AdminPage";
import { GamePage } from "../models/GamePage";
import { LoginPage } from "../models/LoginPage";

let s: Setup;
let host: Awaited<ReturnType<Setup["host"]>>;
let adminPage: AdminPage;
let spectator: Awaited<ReturnType<Setup["addPlayer"]>>;

test.beforeEach(async ({ browser }) => {
  s = new Setup(browser);
  host = await s.host();
  adminPage = new AdminPage(host.page);
  spectator = await s.addPlayer(PlayerType.SPECTATOR);
});

test("can track points between rounds", async () => {
  const gamePage = new GamePage(spectator.page);

  await adminPage.gameSelector.selectOption({ index: 1 });
  await adminPage.startRoundOneButton.click();

  await adminPage.questions[0].click();
  await adminPage.questions[1].click();
  const points1Text = await adminPage.questions[0].innerText();
  const points2Text = await adminPage.questions[1].innerText();
  const points1 = parseInt(points1Text.replace(/^\D+/g, ""));
  const points2 = parseInt(points2Text.replace(/^\D+/g, ""));

  const pointsTotal = points1 + points2;

  await adminPage.team0GivePointsButton.click();
  await expect(async () => {
    expect(await gamePage.roundPointsTeam1.textContent()).toBe(pointsTotal.toString());
    expect(await gamePage.roundPointsTeamtotal.textContent()).toBe(pointsTotal.toString());
  }).toPass({ timeout: 2000 });

  await adminPage.nextRoundButton.click();
  await expect(async () => {
    expect(await gamePage.roundPointsTeam1.textContent()).toBe(pointsTotal.toString());
    expect(await gamePage.roundPointsTeamtotal.textContent()).toBe("0");
  }).toPass({ timeout: 2000 });

  const points1Text_2 = await adminPage.questions[0].innerText();
  const points2Text_2 = await adminPage.questions[1].innerText();
  const points1_2 = parseInt(points1Text_2.replace(/^\D+/g, ""));
  const points2_2 = parseInt(points2Text_2.replace(/^\D+/g, ""));
  const points2TotalPlusPrevious = points1_2 + points2_2 + pointsTotal;
  const points2Total = points1_2 + points2_2;
  await adminPage.questions[0].click();
  await adminPage.questions[1].click();
  await adminPage.team0GivePointsButton.click();
  await expect(async () => {
    expect(await gamePage.roundPointsTeam1.textContent()).toBe(points2TotalPlusPrevious.toString());
    expect(await gamePage.roundPointsTeamtotal.textContent()).toBe(points2Total.toString());
  }).toPass({ timeout: 2000 });
  await adminPage.roundSelector.selectOption({ index: 0 });

  await expect(async () => {
    expect(await gamePage.roundPointsTeam1.textContent()).toBe(points2TotalPlusPrevious.toString());
    expect(await gamePage.roundPointsTeamtotal.textContent()).toBe(pointsTotal.toString());
  }).toPass({ timeout: 2000 });
});

test("hides revealed answers before changing rounds", async () => {
  await adminPage.gameSelector.selectOption({ index: 1 });
  await adminPage.startRoundOneButton.click();

  const answer = spectator.page.getByTestId("answer0Answered");
  const answerCard = spectator.page.getByTestId("answer0Card");

  await adminPage.questions[0].click();
  await expect(answerCard).toHaveAttribute("style", /rotateX\(-180deg\)/);
  const firstRoundAnswer = await answer.textContent();
  expect(firstRoundAnswer).not.toBeNull();
  await answerCard.evaluate((card) => Promise.all(card.getAnimations().map((animation) => animation.finished)));
  await answerCard.evaluate((card) => {
    card.addEventListener(
      "transitionend",
      () => {
        const answerText = card.querySelector("#answer0Answered")?.textContent ?? "";
        card.setAttribute("data-answer-at-transition-end", answerText);
      },
      { once: true }
    );
  });

  await adminPage.nextRoundButton.click();

  await expect(answer).toHaveText(firstRoundAnswer!);
  await expect(answerCard).toHaveAttribute("style", /rotateX\(0deg\)/);
  await expect(answerCard).toHaveAttribute("data-answer-at-transition-end", firstRoundAnswer!);
  await expect(answer).not.toHaveText(firstRoundAnswer!);
});

test("can see mistakes", async () => {
  const gamePage = new GamePage(spectator.page);

  await adminPage.gameSelector.selectOption({ index: 1 });
  await adminPage.startRoundOneButton.click();

  await adminPage.team0MistakeButton.click();
  await expect(gamePage.team0MistakesList.locator("div")).toHaveCount(1);
  await adminPage.team0MistakeButton.click();
  await expect(gamePage.team0MistakesList.locator("div")).toHaveCount(2);
  await adminPage.team1MistakeButton.click();
  await expect(gamePage.team1MistakesList.locator("div")).toHaveCount(1);
});

test("quick clicks are kept on a slow connection", async ({ browser }) => {
  const page = await (await browser.newContext()).newPage();
  await page.routeWebSocket(/\/api\/ws$/, (ws) => {
    const server = ws.connectToServer();
    server.onMessage((message) => {
      setTimeout(() => ws.send(message), 300);
    });
  });
  await page.goto("/");
  await new LoginPage(page).hostRoomButton.click();
  const slowHost = new AdminPage(page);
  await slowHost.gameSelector.selectOption({ index: 1 });
  await slowHost.startRoundOneButton.click();

  await slowHost.questions[0].click();
  // The answer to the first click arrives right after the second one.
  await page.waitForTimeout(200);
  await slowHost.questions[1].click();
  await page.waitForTimeout(200);
  await slowHost.questions[2].click();
  await page.waitForTimeout(1000);
  for (const index of [0, 1, 2]) {
    await expect(slowHost.questions[index]).toHaveAttribute("aria-pressed", "true");
  }
});
