import { expect, Page, test } from '@playwright/test';
import { CmsShellPage, SpotlightsPage } from './pom';

const frontendBaseUrl = process.env.FRONTEND_BASE_URL;
const frontendUsername = process.env.FRONTEND_USERNAME ?? process.env.KEYCLOAK_USERNAME;
const frontendPassword = process.env.FRONTEND_PASSWORD ?? process.env.KEYCLOAK_PASSWORD ?? process.env.TEST_PASSWORD;
const runCrud = process.env.RUN_SPOTLIGHT_CRUD === 'true';
const spotlightItemUrl = process.env.FRONTEND_SPOTLIGHT_ITEM_URL;
const spotlightDeleteItemUrl = process.env.FRONTEND_SPOTLIGHT_DELETE_ITEM_URL;

const SAVE_SELECTORS = [
  'main button:has-text("Opslaan")',
  'main button:has-text("Save")',
  'button[data-testid="save"]',
  'button[name="save"]',
];

const DELETE_SELECTORS = [
  'main button:has-text("Verwijderen")',
  'main button:has-text("Delete")',
  'button[aria-label*="verwijder" i]',
  'button[aria-label*="delete" i]',
];

const DELETE_CONFIRM_SELECTORS = [
  '[role="dialog"] button:has-text("Verwijderen")',
  '[role="dialog"] button:has-text("Delete")',
  '[role="alertdialog"] button:has-text("Verwijderen")',
  '[role="alertdialog"] button:has-text("Delete")',
  '[role="dialog"] button:has-text("Bevestig")',
  '[role="dialog"] button:has-text("Confirm")',
];

const TITLE_INPUT_SELECTORS = [
  'input[name="title"]',
  'input[id*="title" i]',
  'input[placeholder*="Titel" i]',
  'input[placeholder*="Title" i]',
];

const SYNOPSIS_SELECTORS = [
  'textarea[name="synopsis"]',
  'textarea[id*="synopsis" i]',
  'textarea[placeholder*="Synopsis" i]',
];

const ERROR_FEEDBACK_SELECTORS = [
  '[role="alert"]',
  '[role="status"]',
  '[data-testid="toast"]',
  '[data-sonner-toaster]',
  'text=/mislukt|failed|error|ongeldig|bad request/i',
];

function requireFrontendSetup() {
  test.skip(!frontendBaseUrl, 'Set FRONTEND_BASE_URL in .env to run frontend spotlight tests.');
}

async function loginViaCmsGate(page: Page) {
  if (!frontendUsername || !frontendPassword) {
    throw new Error('Missing FRONTEND_USERNAME/FRONTEND_PASSWORD (or KEYCLOAK_* vars) for UI login fallback.');
  }

  await page.goto('/login?returnTo=%2Fluister%2Fcollections', { waitUntil: 'domcontentloaded' });

  const cmsLoginButton = page
    .locator('button:has-text("Login met Keycloak"), button:has-text("Login with Keycloak")')
    .first();

  await expect(cmsLoginButton).toBeVisible({ timeout: 15000 });
  await cmsLoginButton.click();

  await expect(page).toHaveURL(/sso\..*\/auth\/realms\//i, { timeout: 20000 });

  await page.locator('input[name="username"], #username').first().fill(frontendUsername);
  await page.locator('input[name="password"], #password').first().fill(frontendPassword);

  await page
    .locator('button[type="submit"], input[type="submit"], button:has-text("Log in"), button:has-text("Sign In"), button:has-text("Inloggen")')
    .first()
    .click();

  // CMS login can reappear after Keycloak submit; click again in the same run/session.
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
    await loginViaCmsGate(page);
  }

  await shellPage.assertCollectionsUrl('/luister/collections');
}

async function isLoginGate(page: Page) {
  const loginGateVisible = await page
    .locator('button:has-text("Login met Keycloak"), button:has-text("Login with Keycloak")')
    .first()
    .isVisible()
    .catch(() => false);

  const loginPageTextVisible = await page
    .locator('text=/Login om door te gaan naar het CMS/i')
    .first()
    .isVisible()
    .catch(() => false);

  const onLoginPath = /\/login(\?|$)/i.test(page.url());
  return loginGateVisible || loginPageTextVisible || onLoginPath;
}

async function clickFirstVisible(page: Page, selectors: string[], timeout = 15000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    for (const selector of selectors) {
      const candidate = page.locator(selector).first();
      if (await candidate.isVisible().catch(() => false)) {
        await candidate.click();
        return selector;
      }
    }
    await page.waitForTimeout(200);
  }

  throw new Error(`No visible clickable selector found: ${selectors.join(' | ')}`);
}

async function fillFirstVisibleInput(page: Page, selectors: string[], value: string, timeout = 10000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    for (const selector of selectors) {
      const input = page.locator(selector).first();
      if (await input.isVisible().catch(() => false)) {
        await input.fill(value);
        return selector;
      }
    }
    await page.waitForTimeout(200);
  }

  throw new Error(`No visible input found: ${selectors.join(' | ')}`);
}

function isSpotlightApi(url: string) {
  return /\/api\/(featured|spotlight-items|spotlight-item-[a-z-]+)/i.test(url);
}

async function waitForSpotlightResponseByMethods(
  page: Page,
  methods: string[],
  trigger: () => Promise<void>,
  timeout = 25000
) {
  const normalizedMethods = methods.map((method) => method.toUpperCase());
  const responsePromise = page.waitForResponse(
    (response) => {
      const request = response.request();
      return normalizedMethods.includes(request.method().toUpperCase()) && isSpotlightApi(response.url());
    },
    { timeout }
  );

  await trigger();
  const response = await responsePromise;
  return response;
}

test.describe.serial('FRONTEND | Spotlight CRUD', () => {
  test.beforeEach(async ({ page }) => {
    requireFrontendSetup();
    await ensureAuthenticatedShell(page);

    const spotlightsPage = new SpotlightsPage(page);
    await spotlightsPage.gotoSpotlights();

    const loginGateVisible = await page
      .locator('button:has-text("Login met Keycloak"), button:has-text("Login with Keycloak")')
      .first()
      .isVisible()
      .catch(() => false);

    if (loginGateVisible) {
      await loginViaCmsGate(page);
      await spotlightsPage.gotoSpotlights();
    }

    const authBlocked = await isLoginGate(page);

    test.skip(
      authBlocked,
      'Frontend authentication still required. Provide valid auth state or Keycloak credentials in env.'
    );
  });

  test('READ: tijdlijn haalt data op uit Spotlight API (GET)', async ({ page }) => {
    test.skip(await isLoginGate(page), 'Frontend authentication still required on Spotlight page.');

    const spotlightsPage = new SpotlightsPage(page);
    const seenApiGets: string[] = [];

    const onResponse = (response: { request: () => { method: () => string }; url: () => string }) => {
      const method = response.request().method().toUpperCase();
      const url = response.url();
      if (method === 'GET' && /(\/api\/|graphql|rest\/api)/i.test(url)) {
        seenApiGets.push(url);
      }
    };

    page.on('response', onResponse);

    const responsePromise = page
      .waitForResponse(
        (response) => {
          const request = response.request();
          return request.method().toUpperCase() === 'GET' && isSpotlightApi(response.url());
        },
        { timeout: 25000 }
      )
      .catch(() => null);

    await page.goto('/luister/collections', { waitUntil: 'domcontentloaded' });
    test.skip(await isLoginGate(page), 'Frontend authentication still required after navigating to collections.');
    await spotlightsPage.gotoSpotlights();
    test.skip(await isLoginGate(page), 'Frontend authentication still required after navigating to spotlights.');

    const response = await responsePromise;
    page.off('response', onResponse);

    if (!response) {
      test.skip(await isLoginGate(page), 'Frontend authentication still required; skipping READ API assertion.');
      const sample = seenApiGets.slice(0, 8).join('\n');
      throw new Error(
        `No GET response matched spotlight API pattern while navigating to Spotlights. Seen API GET URLs:\n${sample || '(none)'}`
      );
    }

    expect(response.status(), `Expected successful GET from Spotlight API, got ${response.status()} at ${response.url()}`).toBeLessThan(500);
  });

  test('CREATE: opslaan verstuurt POST naar Spotlight API', async ({ page }) => {
    test.skip(!runCrud, 'Set RUN_SPOTLIGHT_CRUD=true to execute CREATE/UPDATE/DELETE/error tests.');

    const spotlightsPage = new SpotlightsPage(page);
    await spotlightsPage.clickNewItem();

    const uniqueTitle = `Autotest spotlight ${Date.now()}`;
    await fillFirstVisibleInput(page, TITLE_INPUT_SELECTORS, uniqueTitle);

    const synopsisInput = page.locator(SYNOPSIS_SELECTORS.join(', ')).first();
    if (await synopsisInput.isVisible().catch(() => false)) {
      await synopsisInput.fill(`Automatische test invoer ${Date.now()}`);
    }

    const response = await waitForSpotlightResponseByMethods(
      page,
      ['POST'],
      async () => {
        await clickFirstVisible(page, SAVE_SELECTORS);
      }
    );

    expect([200, 201, 202, 204]).toContain(response.status());
  });

  test('UPDATE: opslaan van bestaand item verstuurt PUT/PATCH', async ({ page }) => {
    test.skip(!runCrud, 'Set RUN_SPOTLIGHT_CRUD=true to execute CREATE/UPDATE/DELETE/error tests.');
    test.skip(!spotlightItemUrl, 'Set FRONTEND_SPOTLIGHT_ITEM_URL to a seeded spotlight item URL for update flow.');

    await page.goto(spotlightItemUrl!, { waitUntil: 'domcontentloaded' });

    const updatedTitle = `Autotest update ${Date.now()}`;
    await fillFirstVisibleInput(page, TITLE_INPUT_SELECTORS, updatedTitle);

    const response = await waitForSpotlightResponseByMethods(
      page,
      ['PUT', 'PATCH'],
      async () => {
        await clickFirstVisible(page, SAVE_SELECTORS);
      }
    );

    expect([200, 201, 202, 204]).toContain(response.status());
  });

  test('DELETE: verwijderen verstuurt DELETE en item verdwijnt', async ({ page }) => {
    test.skip(!runCrud, 'Set RUN_SPOTLIGHT_CRUD=true to execute CREATE/UPDATE/DELETE/error tests.');
    test.skip(!spotlightDeleteItemUrl, 'Set FRONTEND_SPOTLIGHT_DELETE_ITEM_URL to a disposable spotlight item URL for delete flow.');

    await page.goto(spotlightDeleteItemUrl!, { waitUntil: 'domcontentloaded' });

    const response = await waitForSpotlightResponseByMethods(
      page,
      ['DELETE'],
      async () => {
        await clickFirstVisible(page, DELETE_SELECTORS);
        await clickFirstVisible(page, DELETE_CONFIRM_SELECTORS);
      }
    );

    expect([200, 202, 204]).toContain(response.status());
  });

  test('ERROR: backend 400 wordt netjes in UI getoond', async ({ page }) => {
    test.skip(!runCrud, 'Set RUN_SPOTLIGHT_CRUD=true to execute CREATE/UPDATE/DELETE/error tests.');
    test.skip(!spotlightItemUrl, 'Set FRONTEND_SPOTLIGHT_ITEM_URL for error-handling flow.');

    await page.goto(spotlightItemUrl!, { waitUntil: 'domcontentloaded' });

    await fillFirstVisibleInput(page, TITLE_INPUT_SELECTORS, `Autotest invalid ${Date.now()}`);

    await page.route(/\/api\/(featured|spotlight-items|spotlight-item-[a-z-]+)/i, async (route) => {
      const request = route.request();
      const method = request.method().toUpperCase();

      if (method === 'PUT' || method === 'PATCH' || method === 'POST') {
        await route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: JSON.stringify({
            message: 'Validation failed (simulated by Playwright)',
          }),
        });
        return;
      }

      await route.continue();
    });

    await clickFirstVisible(page, SAVE_SELECTORS);

    const feedback = page.locator(ERROR_FEEDBACK_SELECTORS.join(', ')).first();
    await expect(feedback).toBeVisible({ timeout: 10000 });

    await page.unroute(/\/api\/(featured|spotlight-items|spotlight-item-[a-z-]+)/i);
  });
});
