import { expect, Page } from '@playwright/test';
import { BasePage } from './base.page';

export class CollectionsPage extends BasePage {
  constructor(page: Page) {
    super(page);
  }

  private async recoverFromLoadErrorIfPresent() {
    const loadErrorAlert = this.page
      .locator('main [role="alert"]')
      .filter({ hasText: /laden mislukt|ophalen van de collecties|iets mis/i })
      .first();

    if (!(await loadErrorAlert.isVisible().catch(() => false))) {
      return;
    }

    const retryButton = loadErrorAlert
      .locator('button:has-text("Opnieuw proberen"), button:has-text("Retry")')
      .first();

    if (await retryButton.isVisible().catch(() => false)) {
      await retryButton.click();
      await this.page.waitForLoadState('networkidle').catch(() => undefined);
    }
  }

  private async stabilizeAfterAuthRedirect() {
    await this.page.waitForLoadState('domcontentloaded').catch(() => undefined);

    const currentUrl = this.page.url();
    if (/\/auth\/callback/i.test(currentUrl)) {
      await this.page.goto('/luister/collections', { waitUntil: 'domcontentloaded' });
      await this.page.waitForLoadState('networkidle').catch(() => undefined);
    }
  }

  async openCreateCollectionDialog() {
    await this.stabilizeAfterAuthRedirect();
    await this.recoverFromLoadErrorIfPresent();

    const createButton = this.page
      .locator('button[aria-label="Nieuwe collectie"], button:has-text("Nieuwe collectie")')
      .first();

    await expect(createButton).toBeVisible({ timeout: 10000 });
    await createButton.click();

    const dialog = this.page.locator('[role="dialog"]').last();
    await expect(dialog).toBeVisible({ timeout: 10000 });
    return dialog;
  }

  async createCollectionViaUi(title: string, preferredTypeLabel = 'Collecties') {
    const dialog = await this.openCreateCollectionDialog();

    const titleInput = dialog.locator('#create-collection-title').first();
    await expect(titleInput).toBeVisible({ timeout: 10000 });
    await titleInput.fill(title);

    const preferredType = dialog.locator('button').filter({ hasText: new RegExp(preferredTypeLabel, 'i') }).first();
    if (await preferredType.isVisible().catch(() => false)) {
      await preferredType.click();
    }

    const createButton = dialog.locator('button:has-text("Collectie aanmaken")').first();
    await expect(createButton).toBeEnabled({ timeout: 10000 });
    await createButton.click();

    await expect(this.page).toHaveURL(/\/luister\/collections\/[0-9a-f-]{36}$/i, { timeout: 15000 });
    const url = this.page.url();
    const id = url.split('/').pop() ?? '';

    expect(id, `Expected collection id in URL: ${url}`).toMatch(/^[0-9a-f-]{36}$/i);
    return id;
  }
}
