import { expect, Page } from '@playwright/test';
import { BasePage } from './base.page';

export class DocumentationPage extends BasePage {
  constructor(page: Page) {
    super(page);
  }

  async gotoDocumentation() {
    await this.clickMainNavigation('Documentation');
    await this.expectUrlContains('/luister/documentation');
  }

  async assertLoaded() {
    await this.expectMainHeading(/documentatie|documentation/i);
  }

  async clickNewDocument() {
    const newDocumentButton = this.page.locator('main button:has-text("Nieuw document")').first();
    await expect(newDocumentButton).toBeVisible({ timeout: 10000 });
    await newDocumentButton.click();
  }

  async searchDocumentation(query: string) {
    const searchInput = this.page
      .locator('main input[placeholder*="Documentatie zoeken" i], main input[placeholder*="zoek" i]')
      .first();

    await expect(searchInput).toBeVisible({ timeout: 10000 });
    await searchInput.fill(query);
  }

  async openDocumentByTitle(title: string) {
    const docItem = this.page
      .locator('main [role="listitem"] button, main li button, main a')
      .filter({ hasText: new RegExp(title, 'i') })
      .first();

    await expect(docItem).toBeVisible({ timeout: 10000 });
    await docItem.click();
  }
}
