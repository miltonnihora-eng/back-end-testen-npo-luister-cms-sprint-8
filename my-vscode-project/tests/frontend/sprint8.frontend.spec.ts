import { test, expect, Page } from '@playwright/test';
import { CmsShellPage, CollectionsPage, CollectionDetailPage } from './pom';

const frontendBaseUrl = process.env.FRONTEND_BASE_URL;
const collectionsPath = process.env.FRONTEND_COLLECTIONS_PATH ?? '/luister/collections';

function requireFrontendSetup() {
  test.skip(!frontendBaseUrl, 'Set FRONTEND_BASE_URL in .env to run frontend UI tests.');
}

async function openCollections(page: Page) {
  const cmsPage = new CmsShellPage(page);

  await cmsPage.goto(collectionsPath);

  const loginGate = page
    .locator('button:has-text("Login met Keycloak"), button:has-text("Login with Keycloak")')
    .first();

  const loginGateStillVisible = await loginGate.isVisible().catch(() => false);
  if (loginGateStillVisible) {
    throw new Error(
      'Frontend session is not authenticated. Configure a valid FRONTEND_AUTH_STATE_PATH storageState before running frontend tests.'
    );
  }

  await cmsPage.assertCollectionsUrl('/luister/collections');
  return cmsPage;
}

async function openEditableCollection(page: Page) {
  await openCollections(page);
  await page.goto(collectionsPath, { waitUntil: 'domcontentloaded' });

  const collectionsPage = new CollectionsPage(page);
  const uniqueTitle = `Autotest collectie ${Date.now()}`;
  await collectionsPage.createCollectionViaUi(uniqueTitle, 'Collecties');

  return new CollectionDetailPage(page);
}

async function triggerSaveFlow(detailPage: CollectionDetailPage) {
  await detailPage.makeDirty();
  await detailPage.saveOrThrowDisabledContext();
}

test.describe('Sprint 8 FRONTEND automation (NPO Luister CMS)', () => {
  test('FRONTEND | Feedbackmelding tonen na opslaan van collectie', async ({ page }) => {
    requireFrontendSetup();

    const detailPage = await openEditableCollection(page);
    await triggerSaveFlow(detailPage);
    await detailPage.successFeedback().waitFor({ state: 'visible', timeout: 10000 });
  });

  test('Should show success feedback after successful save', async ({ page }) => {
    requireFrontendSetup();

    const detailPage = await openEditableCollection(page);
    await triggerSaveFlow(detailPage);
    await detailPage.successFeedback().waitFor({ state: 'visible', timeout: 10000 });
  });

  test('Should disable save button during save request', async ({ page }) => {
    requireFrontendSetup();

    const detailPage = await openEditableCollection(page);
    await detailPage.makeDirty();

    const save = detailPage.saveButton();
    await expect(save).toBeEnabled({ timeout: 10000 });
    await save.click();
    await page.waitForTimeout(300);
    expect(await save.isDisabled().catch(() => false)).toBeTruthy();
  });

  test('Should show success feedback only after successful backend response', async ({ page }) => {
    requireFrontendSetup();

    const detailPage = await openEditableCollection(page);

    const feedback = detailPage.successFeedback();
    expect(await feedback.isVisible().catch(() => false)).toBeFalsy();

    await triggerSaveFlow(detailPage);
    await feedback.waitFor({ state: 'visible', timeout: 10000 });
  });

  test('Should not show success feedback on failed save', async ({ page }) => {
    requireFrontendSetup();

    const detailPage = await openEditableCollection(page);

    await page.route('**/api/collection**', async (route) => {
      const method = route.request().method();
      if (method === 'PUT' || method === 'PATCH' || method === 'POST') {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'forced frontend test error' }),
        });
        return;
      }
      await route.continue();
    });

    await triggerSaveFlow(detailPage);

    await page.waitForTimeout(500);
    expect(await detailPage.successFeedback().isVisible().catch(() => false)).toBeFalsy();
  });

  test('Should show existing error handling on failed save', async ({ page }) => {
    requireFrontendSetup();

    const detailPage = await openEditableCollection(page);

    await page.route('**/api/collection**', async (route) => {
      const method = route.request().method();
      if (method === 'PUT' || method === 'PATCH' || method === 'POST') {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'forced frontend test error' }),
        });
        return;
      }
      await route.continue();
    });

    await triggerSaveFlow(detailPage);

    await detailPage.errorFeedback().waitFor({ state: 'visible', timeout: 10000 });
  });
});
