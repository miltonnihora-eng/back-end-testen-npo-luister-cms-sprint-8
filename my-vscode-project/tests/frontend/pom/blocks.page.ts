import { expect, Page } from '@playwright/test';
import { BasePage } from './base.page';

export class BlocksPage extends BasePage {
  constructor(page: Page) {
    super(page);
  }

  async gotoBlocks() {
    await this.clickMainNavigation('Blocks');
    await this.expectUrlContains('/luister/blocks');
  }

  async assertLoaded() {
    await this.expectMainHeading(/blokken|blocks/i);
  }

  async clickNewBlock() {
    const newBlockButton = this.page.locator('main button:has-text("Nieuw blok")').first();
    await expect(newBlockButton).toBeVisible({ timeout: 10000 });
    await newBlockButton.click();
  }

  async setStatusFilter(status: 'Concept' | 'Gepubliceerd' | 'Gedepubliceerd') {
    const filterButton = this.page.locator(`main button:has-text("${status}")`).first();
    await expect(filterButton).toBeVisible({ timeout: 10000 });
    await filterButton.click();
  }

  async searchBlocks(query: string) {
    const searchInput = this.page
      .locator('main input[placeholder*="zoek" i], main input[type="search"], main input[aria-label*="zoek" i]')
      .first();

    if (await searchInput.isVisible().catch(() => false)) {
      await searchInput.fill(query);
    }
  }
}
