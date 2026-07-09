import { expect, Page } from '@playwright/test';
import { BasePage } from './base.page';

export class SpotlightsPage extends BasePage {
  constructor(page: Page) {
    super(page);
  }

  async gotoSpotlights() {
    const navTarget = this.page
      .locator('button:has-text("Spotlights"), a:has-text("Spotlights"), [role="menuitem"]:has-text("Spotlights")')
      .first();

    if (await navTarget.isVisible().catch(() => false)) {
      await navTarget.click();
      await this.page.waitForLoadState('domcontentloaded').catch(() => undefined);
    } else {
      // Fallback for shells where Spotlights is not rendered as a visible nav control.
      await this.goto('/luister/spotlights');
    }

    await this.expectUrlContains('/luister/spotlights');
  }

  async assertLoaded() {
    const heading = this.page.locator('main h1').first();
    if (await heading.isVisible().catch(() => false)) {
      await expect(heading).toHaveText(/spotlights/i, { timeout: 10000 });
      return;
    }

    await this.expectUrlContains('/luister/spotlights');
    await expect(this.page.locator('main').first()).toBeVisible({ timeout: 10000 });
  }

  async clickNewItem() {
    const newItemLink = this.page.locator('main a:has-text("Nieuw item"), main button:has-text("Nieuw item")').first();
    await expect(newItemLink).toBeVisible({ timeout: 10000 });
    await newItemLink.click();
  }

  async switchToTimelineView() {
    const timelineButton = this.page.locator('main button:has-text("Tijdlijn")').first();
    if (await timelineButton.isVisible().catch(() => false)) {
      await timelineButton.click();
    }
  }

  async switchToListView() {
    const listButton = this.page.locator('main button:has-text("Lijst")').first();
    if (await listButton.isVisible().catch(() => false)) {
      await listButton.click();
    }
  }
}
