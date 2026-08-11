import { expect, Page, test } from '@playwright/test';
import { CommonComponents } from './components/common-components';
import { BlocksPage, CmsShellPage, CollectionsPage, FeaturedPage, SpotlightsPage } from './pom';

type Actor = {
  username: string;
  password: string;
};

const frontendBaseUrl = process.env.FRONTEND_BASE_URL;

// Default to administrator for acceptance demos unless explicitly overridden.
const ACCEPTANCE_ACTOR: Actor = {
  username: process.env.LUISTERADMIN_USERNAME ?? 'luister.administrator',
  password:
    process.env.LUISTERADMIN_PASSWORD
    ?? process.env.TEST_PASSWORD
    ?? process.env.KEYCLOAK_PASSWORD
    ?? '',
};

function requireFrontendSetup() {
  test.skip(!frontendBaseUrl, 'Set FRONTEND_BASE_URL in .env to run Sprint 9 acceptance demo suite.');
}

async function loginViaCmsGate(page: Page, actor: Actor) {
  if (!actor.password) {
    throw new Error(
      `Missing password for user ${actor.username}. Set LUISTERADMIN_PASSWORD or TEST_PASSWORD.`
    );
  }

  await page.goto('/login?returnTo=%2Fluister%2Fcollections', { waitUntil: 'domcontentloaded' });
  await page.locator(CommonComponents.cmsLoginButton[0]).click();

  await expect(page).toHaveURL(/sso\..*\/auth\/realms\//i, { timeout: 20000 });

  await page.locator(CommonComponents.authInputs.username).first().fill(actor.username);
  await page.locator(CommonComponents.authInputs.password).first().fill(actor.password);
  await page.locator(CommonComponents.keycloakSubmitButtons.join(', ')).first().click();

  // Known behavior: CMS login page can reappear after submit; click the Keycloak button again.
  const cmsLoginButton = page.locator(CommonComponents.cmsLoginButton[0]);
  const returnedToCmsLogin = await cmsLoginButton
    .waitFor({ state: 'visible', timeout: 6000 })
    .then(() => true)
    .catch(() => false);

  if (returnedToCmsLogin) {
    await cmsLoginButton.click();
  }

  await page.goto('/luister/collections', { waitUntil: 'domcontentloaded' });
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
    await loginViaCmsGate(page, ACCEPTANCE_ACTOR);
  }

  await shellPage.assertCollectionsUrl('/luister/collections');
  await shellPage.assertShellIsVisible();
}

test.describe.serial('Sprint 9 | Acceptanten Demo Suite', () => {
  test.beforeEach(async ({ page }) => {
    requireFrontendSetup();
    await ensureAuthenticatedShell(page);
  });

  test('Scenario 1 - Featured overzicht met filterstappen', async ({ page }) => {
    const featuredPage = new FeaturedPage(page);

    await test.step('Stap 1: Open Featured vanuit de CMS navigatie', async () => {
      await featuredPage.gotoFeatured();
      await featuredPage.assertLoaded();
    });

    await test.step('Stap 2: Toon dat de overzichtslijst zichtbaar is', async () => {
      await featuredPage.expectListVisible();
    });

    await test.step('Stap 3: Filter op titel en valideer dat de UI in dezelfde context blijft', async () => {
      await featuredPage.applyTitleFilter('zomer');
      await expect(page).toHaveURL(/\/luister\/featured/i);
    });

    await test.step('Stap 4: Filter op status en publicatiedatum', async () => {
      await featuredPage.applyStateFilter('Published').catch(async () => {
        await featuredPage.applyStateFilter('Gepubliceerd');
      });
      await featuredPage.applyPublicationDateRange('2026-07-01', '2026-07-31');
      await expect(page.locator('main').first()).toBeVisible();
    });
  });

  test('Scenario 2 - Collectie aanmaken (eindgebruikersflow)', async ({ page }) => {
    const collectionsPage = new CollectionsPage(page);

    await test.step('Stap 1: Open Collections', async () => {
      await collectionsPage.goto('/luister/collections');
      await collectionsPage.expectUrlContains('/luister/collections');
    });

    await test.step('Stap 2: Maak een nieuwe collectie aan', async () => {
      const uniqueTitle = `Acceptatie Sprint9 ${Date.now()}`;
      const collectionId = await collectionsPage.createCollectionViaUi(uniqueTitle, 'Podcasts');
      expect(collectionId).toMatch(/^[0-9a-f-]{36}$/i);
    });

    await test.step('Stap 3: Bevestig dat we op de detailpagina van de nieuwe collectie staan', async () => {
      await expect(page).toHaveURL(/\/luister\/collections\/[0-9a-f-]{36}$/i);
    });
  });

  test('Scenario 3 - Spotlight/Featured data wordt geladen vanuit API', async ({ page }) => {
    const spotlightsPage = new SpotlightsPage(page);

    await test.step('Stap 1: Open Spotlights', async () => {
      await spotlightsPage.gotoSpotlights();
      await spotlightsPage.assertLoaded();
    });

    await test.step('Stap 2: Controleer dat er een GET-call naar spotlight/featured API plaatsvindt', async () => {
      const responsePromise = page.waitForResponse(
        (response) => {
          const method = response.request().method().toUpperCase();
          return method === 'GET' && /\/api\/(featured|spotlight-items|spotlight-item-[a-z-]+)/i.test(response.url());
        },
        { timeout: 25000 }
      );

      await page.reload({ waitUntil: 'domcontentloaded' });
      const response = await responsePromise;
      expect(response.status()).toBeLessThan(500);
    });
  });

  test('Scenario 4 - Blokken pagina en beheeractie openen', async ({ page }) => {
    const blocksPage = new BlocksPage(page);

    await test.step('Stap 1: Open Blokken pagina', async () => {
      await blocksPage.gotoBlocks();
      await blocksPage.assertLoaded();
    });

    await test.step('Stap 2: Open nieuw-blok dialoog als bewijs van beheerflow', async () => {
      await blocksPage.clickNewBlock();
      await expect(page.locator('[role="dialog"]').last()).toBeVisible({ timeout: 10000 });
    });
  });
});
