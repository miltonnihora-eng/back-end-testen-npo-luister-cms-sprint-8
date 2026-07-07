import { expect, Locator, Page } from '@playwright/test';

export class BasePage {
  constructor(protected readonly page: Page) {}

  protected firstVisibleLocator(selectors: string[]): Locator {
    return this.page.locator(selectors.join(', ')).first();
  }

  async goto(path: string) {
    const response = await this.page.goto(path, { waitUntil: 'domcontentloaded' });
    expect(response, `Expected route ${path} to respond`).not.toBeNull();
    expect(response!.status()).toBeLessThan(500);
  }

  async expectUrlContains(pathFragment: string) {
    await expect(this.page).toHaveURL((url) => url.pathname.includes(pathFragment));
  }

  async countInteractiveElements(selectors: string[]) {
    return this.page.locator(selectors.join(', ')).count();
  }

  async clickMainNavigation(label: string) {
    const navButton = this.page.getByRole('button', { name: label }).first();
    await expect(navButton).toBeVisible({ timeout: 10000 });
    await navButton.click();
    await this.page.waitForLoadState('domcontentloaded').catch(() => undefined);
  }

  async expectMainHeading(text: RegExp | string) {
    await expect(this.page.locator('main h1').first()).toHaveText(text, { timeout: 10000 });
  }
}
