import { expect, Page } from '@playwright/test';
import { BasePage } from './base.page';

export class PagesPage extends BasePage {
  constructor(page: Page) {
    super(page);
  }

  async gotoPages() {
    await this.clickMainNavigation('Pages');
    await this.expectUrlContains('/luister/pages');
  }

  async assertLoaded() {
    await this.expectMainHeading(/pagina/i);
  }

  async listCount() {
    return this.page.locator('main [role="listitem"], main li').count();
  }

  async openPageByTitle(title: string) {
    const pageItem = this.page
      .locator('main a, main button')
      .filter({ hasText: new RegExp(title, 'i') })
      .first();

    await expect(pageItem).toBeVisible({ timeout: 10000 });
    await pageItem.click();
  }
}
