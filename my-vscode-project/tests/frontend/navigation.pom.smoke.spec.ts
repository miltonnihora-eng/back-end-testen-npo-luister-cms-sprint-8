import { test, Page } from '@playwright/test';
import {
  CmsShellPage,
  SpotlightsPage,
  CollectionsPage,
  FeaturedPage,
  BlocksPage,
  PagesPage,
  DocumentationPage,
} from './pom';

const frontendBaseUrl = process.env.FRONTEND_BASE_URL;

function requireFrontendSetup() {
  test.skip(!frontendBaseUrl, 'Set FRONTEND_BASE_URL in .env to run frontend UI tests.');
}

async function ensureAuthenticatedShell(page: Page) {
  const shellPage = new CmsShellPage(page);
  await shellPage.goto('/luister/collections');

  const loginGateVisible = await page
    .locator('button:has-text("Login met Keycloak"), button:has-text("Login with Keycloak")')
    .first()
    .isVisible()
    .catch(() => false);

  const onSsoPage = /\/protocol\/openid-connect\/auth/i.test(page.url())
    || /\/auth\/callback/i.test(page.url())
    || await page.locator('input[name="username"], #username, input[type="password"]').first().isVisible().catch(() => false)
    || loginGateVisible;

  if (onSsoPage) {
    throw new Error(
      `Frontend session is not authenticated. Provide a valid storageState via FRONTEND_AUTH_STATE_PATH. Current URL: ${page.url()}`
    );
  }

  await shellPage.assertCollectionsUrl('/luister/collections');
}

test.describe.serial('POM navigation smoke', () => {
  test.beforeEach(async ({ page }) => {
    requireFrontendSetup();
    await ensureAuthenticatedShell(page);
  });

  test('Spotlights page loads via POM', async ({ page }) => {
    const spotlightsPage = new SpotlightsPage(page);
    await spotlightsPage.gotoSpotlights();
    await spotlightsPage.assertLoaded();
  });

  test('Collections page loads via POM', async ({ page }) => {
    const collectionsPage = new CollectionsPage(page);
    await collectionsPage.clickMainNavigation('Collections');
    await collectionsPage.expectUrlContains('/luister/collections');
    await collectionsPage.expectMainHeading(/collecties/i);
  });

  test('Featured page loads via POM', async ({ page }) => {
    const featuredPage = new FeaturedPage(page);
    await featuredPage.gotoFeatured();
    await featuredPage.assertLoaded();
  });

  test('Blocks page loads via POM', async ({ page }) => {
    const blocksPage = new BlocksPage(page);
    await blocksPage.gotoBlocks();
    await blocksPage.assertLoaded();
  });

  test('Pages page loads via POM', async ({ page }) => {
    const pagesPage = new PagesPage(page);
    await pagesPage.gotoPages();
    await pagesPage.assertLoaded();
  });

  test('Documentation page loads via POM', async ({ page }) => {
    const documentationPage = new DocumentationPage(page);
    await documentationPage.gotoDocumentation();
    await documentationPage.assertLoaded();
  });
});
