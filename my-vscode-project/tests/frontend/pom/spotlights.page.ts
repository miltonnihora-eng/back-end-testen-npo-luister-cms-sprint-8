import { expect, Page } from '@playwright/test';
import { BasePage } from './base.page';

export class SpotlightsPage extends BasePage {
  constructor(page: Page) {
    super(page);
  }

  async gotoSpotlights() {
    await this.clickMainNavigation('Spotlights');
    await this.expectUrlContains('/luister/spotlights');
  }

  async assertLoaded() {
    await this.expectMainHeading(/spotlights/i);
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
