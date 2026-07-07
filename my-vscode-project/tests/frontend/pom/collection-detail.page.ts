import { expect, Page } from '@playwright/test';
import { BasePage } from './base.page';

export class CollectionDetailPage extends BasePage {
  constructor(page: Page) {
    super(page);
  }

  saveButton() {
    return this.page
      .locator('button:has-text("Opslaan"), button[data-testid="save"], button[name="save"]')
      .first();
  }

  successFeedback() {
    const toastByContainer = this.page
      .locator('[role="status"], [role="alert"], [data-testid="toast"], [data-sonner-toaster]')
      .filter({ hasText: /opgeslagen|succesvol/i })
      .first();

    const toastByText = this.page.getByText(/opgeslagen|succesvol/i).first();
    return toastByContainer.or(toastByText).first();
  }

  errorFeedback() {
    const errorByContainer = this.page
      .locator('[role="alert"], [data-testid="error"]')
      .filter({ hasText: /fout|error|mislukt/i })
      .first();

    const errorByText = this.page.getByText(/fout|error|mislukt/i).first();
    return errorByContainer.or(errorByText).first();
  }

  async makeDirty() {
    const titleInput = this.page
      .locator('input[name="title"], input[placeholder*="Titel"], input[aria-label*="Titel"], #collection-title')
      .first();

    if (await titleInput.isVisible().catch(() => false)) {
      const current = await titleInput.inputValue().catch(() => '');
      await titleInput.fill(`${current} [autotest]`);
      return;
    }

    const addPodcastsButton = this.page.locator('button[data-testid="add-podcasts"]').first();
    if (await addPodcastsButton.isVisible().catch(() => false)) {
      await addPodcastsButton.click();

      const dialog = this.page.locator('[role="dialog"]').last();
      await expect(dialog).toBeVisible({ timeout: 10000 });

      const firstPodcastOption = dialog.locator('[role="listitem"] button').first();
      const genericOption = dialog
        .locator('button')
        .filter({ hasNotText: /annuleren|close|collectie aanmaken|opslaan/i })
        .first();

      if (await firstPodcastOption.isVisible().catch(() => false)) {
        await firstPodcastOption.click();
      } else if (await genericOption.isVisible().catch(() => false)) {
        await genericOption.click();
      }

      const confirmSelectionButton = dialog
        .locator('button:has-text("Bevestig"), button:has-text("Confirm"), button:has-text("Toevoegen")')
        .first();

      if (await confirmSelectionButton.isVisible().catch(() => false)) {
        await confirmSelectionButton.click();
      }

      await this.page.keyboard.press('Escape').catch(() => undefined);
      return;
    }

    const removeItemButton = this.page
      .locator('button:has-text("Item verwijderen"), button[aria-label*="verwijder" i]')
      .first();

    if (await removeItemButton.isVisible().catch(() => false)) {
      await removeItemButton.click();

      const confirmDelete = this.page
        .locator('button:has-text("Verwijderen"), button:has-text("Delete")')
        .first();

      if (await confirmDelete.isVisible().catch(() => false)) {
        await confirmDelete.click();
      }
    }
  }

  async saveOrThrowDisabledContext() {
    const save = this.saveButton();
    const enabled = await save.isEnabled().catch(() => false);

    if (!enabled) {
      throw new Error(
        `Save action is still disabled after attempted UI edits. ` +
        `This environment appears to open a read-only/non-dirty collection context. ` +
        `Open a collection where metadata can be changed before validating save feedback. URL: ${this.page.url()}`
      );
    }

    await save.click();
  }
}
