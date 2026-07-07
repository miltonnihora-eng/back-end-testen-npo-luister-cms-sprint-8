import { expect, Page } from '@playwright/test';
import { CommonComponents } from '../components/common-components';
import { BasePage } from './base.page';

export class CmsShellPage extends BasePage {
  constructor(page: Page) {
    super(page);
  }

  async assertShellIsVisible() {
    const shell = this.firstVisibleLocator(CommonComponents.appShellMarkers);
    await expect(shell).toBeVisible();
  }

  async assertCollectionsUrl(expectedPath: string) {
    await this.expectUrlContains(expectedPath);
  }

  async assertInteractiveControlsPresent() {
    const interactiveCount = await this.countInteractiveElements(CommonComponents.interactiveElements);
    expect(interactiveCount).toBeGreaterThan(0);
  }
}
