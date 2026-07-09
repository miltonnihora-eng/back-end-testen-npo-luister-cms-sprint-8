import { expect, Page } from '@playwright/test';
import { BasePage } from './base.page';

export class FeaturedPage extends BasePage {
  private readonly featuredListSelectors = [
    'main table tbody tr',
    'main [role="rowgroup"] [role="row"]',
    'main ul li',
    'main [data-testid="featured-list"] > *',
  ];

  private readonly titleFilterSelectors = [
    'main input[name="title"]',
    'main input[name="search"]',
    'main input[placeholder*="Titel" i]',
    'main input[placeholder*="Title" i]',
    'main input[type="search"]',
  ];

  private readonly stateFilterSelectors = [
    'main select[name="state"]',
    'main [aria-label*="status" i]',
    'main [aria-label*="state" i]',
    'main [data-testid="state-filter"]',
  ];

  private readonly fromDateSelectors = [
    'main input[name*="from" i]',
    'main input[name*="start" i]',
    'main input[aria-label*="van" i]',
    'main input[aria-label*="from" i]',
  ];

  private readonly toDateSelectors = [
    'main input[name*="to" i]',
    'main input[name*="end" i]',
    'main input[aria-label*="tot" i]',
    'main input[aria-label*="to" i]',
  ];

  private readonly nextPageSelectors = [
    'main button[aria-label*="next" i]',
    'main button:has-text("Volgende")',
    'main button:has-text("Next")',
    'main [rel="next"]',
  ];

  private readonly previousPageSelectors = [
    'main button[aria-label*="previous" i]',
    'main button[aria-label*="vorige" i]',
    'main button:has-text("Vorige")',
    'main button:has-text("Previous")',
    'main [rel="prev"]',
  ];

  private readonly emptyStateSelectors = [
    'text=/geen resultaten/i',
    'text=/no results/i',
    'main [data-testid="empty-state"]',
  ];

  constructor(page: Page) {
    super(page);
  }

  async gotoFeatured() {
    const navTarget = this.page
      .locator('button:has-text("Featured"), a:has-text("Featured"), [role="menuitem"]:has-text("Featured")')
      .first();

    if (await navTarget.isVisible().catch(() => false)) {
      await navTarget.click();
      await this.page.waitForLoadState('domcontentloaded').catch(() => undefined);
    } else {
      await this.goto('/luister/featured');
    }

    await this.expectUrlContains('/luister/featured');
  }

  async assertLoaded() {
    await this.expectUrlContains('/luister/featured');
  }

  async clickNewFeaturedItem() {
    const newFeaturedButton = this.page
      .locator('main button:has-text("Nieuw uitgelicht item"), main a:has-text("Nieuw uitgelicht item")')
      .first();

    await expect(newFeaturedButton).toBeVisible({ timeout: 10000 });
    await newFeaturedButton.click();
  }

  async expectListVisible() {
    const rows = this.page.locator(this.featuredListSelectors.join(', '));
    await expect(rows.first()).toBeVisible({ timeout: 10000 });
  }

  async applyTitleFilter(term: string) {
    const input = this.page.locator(this.titleFilterSelectors.join(', ')).first();
    await expect(input).toBeVisible({ timeout: 10000 });
    await input.fill(term);
    await input.press('Enter').catch(() => undefined);
  }

  async applyStateFilter(optionLabel: string) {
    const select = this.page.locator('main select[name="state"], main select').first();
    if (await select.isVisible().catch(() => false)) {
      await select.selectOption({ label: optionLabel }).catch(async () => {
        await select.selectOption({ value: optionLabel.toLowerCase() }).catch(() => undefined);
      });
      return;
    }

    const control = this.page.locator(this.stateFilterSelectors.join(', ')).first();
    await expect(control).toBeVisible({ timeout: 10000 });
    await control.click();
    const option = this.page
      .locator(`[role="option"]:has-text("${optionLabel}"), li:has-text("${optionLabel}"), button:has-text("${optionLabel}")`)
      .first();
    await expect(option).toBeVisible({ timeout: 10000 });
    await option.click();
  }

  async applyPublicationDateRange(fromDate: string, toDate: string) {
    const fromInput = this.page.locator(this.fromDateSelectors.join(', ')).first();
    const toInput = this.page.locator(this.toDateSelectors.join(', ')).first();

    await expect(fromInput).toBeVisible({ timeout: 10000 });
    await expect(toInput).toBeVisible({ timeout: 10000 });

    await fromInput.fill(fromDate);
    await toInput.fill(toDate);

    await toInput.press('Enter').catch(() => undefined);
  }

  async goToNextPage() {
    const next = this.page.locator(this.nextPageSelectors.join(', ')).first();
    await expect(next).toBeVisible({ timeout: 10000 });
    await next.click();
  }

  async goToPreviousPage() {
    const previous = this.page.locator(this.previousPageSelectors.join(', ')).first();
    await expect(previous).toBeVisible({ timeout: 10000 });
    await previous.click();
  }

  async expectItemVisible(title: string) {
    await expect(this.page.locator('main').getByText(title, { exact: false }).first()).toBeVisible({ timeout: 10000 });
  }

  async expectNoResultsState() {
    await expect(this.page.locator(this.emptyStateSelectors.join(', ')).first()).toBeVisible({ timeout: 10000 });
  }
}
