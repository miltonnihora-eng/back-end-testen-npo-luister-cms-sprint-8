import { expect, Page } from '@playwright/test';
import { BasePage } from './base.page';

export class FeaturedPage extends BasePage {
  constructor(page: Page) {
    super(page);
  }

  async gotoFeatured() {
    await this.clickMainNavigation('Featured');
    await this.expectUrlContains('/luister/featured');
  }

  async assertLoaded() {
    await this.expectMainHeading(/uitgelicht|featured/i);
  }

  async clickNewFeaturedItem() {
    const newFeaturedButton = this.page
      .locator('main button:has-text("Nieuw uitgelicht item"), main a:has-text("Nieuw uitgelicht item")')
      .first();

    await expect(newFeaturedButton).toBeVisible({ timeout: 10000 });
    await newFeaturedButton.click();
  }
}
