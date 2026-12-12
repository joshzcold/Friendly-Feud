import type { Locator, Page } from "@playwright/test";

export class AvatarPicker {
  page: Page;
  root: Locator;
  preview: Locator;
  playerName: Locator;
  pageLabel: Locator;
  prevPageButton: Locator;
  nextPageButton: Locator;
  editButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.root = page.getByTestId("avatarPicker");
    this.preview = page.getByTestId("avatarPreview");
    this.playerName = page.getByTestId("avatarPlayerName");
    this.pageLabel = page.getByTestId("avatarPageLabel");
    this.prevPageButton = page.getByTestId("avatarPrevPage");
    this.nextPageButton = page.getByTestId("avatarNextPage");
    this.editButton = page.getByTestId("editAvatarButton");
  }

  pageDot(index: number): Locator {
    return this.page.getByTestId(`avatarPageDot${index}`);
  }

  emoji(emoji: string): Locator {
    return this.root.getByRole("button", { name: emoji, exact: true });
  }

  color(name: string): Locator {
    return this.page.getByTestId(`avatarColor-${name}`);
  }

  /** Pages: 0 Faces, 1 Characters, 2 Animals, 3 Nature, 4 Food, 5 Fun. */
  async choose(pageIndex: number, emoji: string, color?: string) {
    await this.pageDot(pageIndex).click();
    await this.emoji(emoji).click();
    if (color) await this.color(color).click();
  }
}
