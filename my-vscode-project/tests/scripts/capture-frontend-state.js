const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');
const { chromium } = require('@playwright/test');

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const frontendBaseUrl = process.env.FRONTEND_BASE_URL;
const collectionsPath = process.env.FRONTEND_COLLECTIONS_PATH || '/luister/collections';
const loginPath =
  process.env.FRONTEND_LOGIN_PATH || `/login?returnTo=${encodeURIComponent(collectionsPath)}`;
const frontendUsername = process.env.FRONTEND_USERNAME || process.env.KEYCLOAK_USERNAME;
const frontendPassword = process.env.FRONTEND_PASSWORD || process.env.KEYCLOAK_PASSWORD;
const frontendAuthStatePath =
  process.env.FRONTEND_AUTH_STATE_PATH || path.join('.auth', 'frontend-user.json');

function isCollectionsUrl(urlValue) {
  try {
    const parsed = new URL(urlValue);
    return parsed.pathname === '/luister/collections';
  } catch {
    return false;
  }
}

async function waitForCollections(page, timeoutMs) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (isCollectionsUrl(page.url())) {
      return true;
    }
    await page.waitForTimeout(1000);
  }
  return false;
}

function resolveActivePage(context, fallback) {
  const openPages = context.pages().filter((p) => !p.isClosed());
  return openPages[openPages.length - 1] || fallback;
}

async function loginIfNeeded(context, page) {
  let activePage = resolveActivePage(context, page);

  const firstGateButton = activePage.getByRole('button', { name: 'Login met Keycloak' }).first();
  if (await firstGateButton.isVisible().catch(() => false)) {
    await firstGateButton.click({ force: true });
    await activePage.waitForTimeout(3000);

    const secondGateButton = activePage.getByRole('button', { name: 'Login met Keycloak' }).first();
    await secondGateButton.waitFor({ state: 'visible', timeout: 10000 }).catch(() => undefined);
    if (await secondGateButton.isVisible().catch(() => false)) {
      await secondGateButton.click({ force: true });
      await activePage.waitForLoadState('domcontentloaded').catch(() => undefined);
    }
  }

  activePage = resolveActivePage(context, activePage);

  const usernameInput = activePage
    .locator('input[name="username"], #username, input[autocomplete="username"], input[type="email"]')
    .first();
  const passwordInput = activePage
    .locator('input[name="password"], #password, input[autocomplete="current-password"], input[type="password"]')
    .first();

  await usernameInput.waitFor({ state: 'visible', timeout: 15000 }).catch(() => undefined);

  if (!(await usernameInput.isVisible().catch(() => false))) {
    return resolveActivePage(context, activePage);
  }

  if (!frontendUsername || !frontendPassword) {
    throw new Error('Missing FRONTEND_USERNAME/FRONTEND_PASSWORD (or KEYCLOAK_USERNAME/KEYCLOAK_PASSWORD)');
  }

  await usernameInput.fill(frontendUsername);
  await passwordInput.fill(frontendPassword);

  await activePage
    .locator('button[type="submit"], input[type="submit"], button:has-text("Inloggen"), button:has-text("Log in"), button:has-text("Sign In")')
    .first()
    .click();

  await activePage.waitForLoadState('domcontentloaded').catch(() => undefined);

  return resolveActivePage(context, activePage);
}

async function main() {
  if (!frontendBaseUrl) {
    throw new Error('Missing FRONTEND_BASE_URL in .env');
  }

  const browser = await chromium.launch({ headless: false });
  const context = await browser.newContext({
    baseURL: frontendBaseUrl,
    ignoreHTTPSErrors: true,
  });

  let page = await context.newPage();

  try {
    page = resolveActivePage(context, page);
    await page.goto(loginPath, { waitUntil: 'domcontentloaded' });
    page = await loginIfNeeded(context, page);

    page = resolveActivePage(context, page);
    await page.goto(collectionsPath, { waitUntil: 'domcontentloaded' });
    await page.waitForLoadState('networkidle').catch(() => undefined);

    if (!isCollectionsUrl(page.url())) {
      console.log('Automatic login did not reach /luister/collections.');
      console.log('Manual fallback: complete login in the opened browser window.');
      console.log('Waiting up to 120 seconds for /luister/collections ...');

      const started = Date.now();
      let reachedManually = false;

      while (Date.now() - started < 120000) {
        page = resolveActivePage(context, page);
        if (!page || page.isClosed()) {
          continue;
        }
        if (isCollectionsUrl(page.url())) {
          reachedManually = true;
          break;
        }
        await page.waitForTimeout(1000).catch(() => undefined);
      }

      if (!reachedManually) {
        throw new Error(`Could not reach /luister/collections. Current URL: ${page.url()}`);
      }
    }

    fs.mkdirSync(path.dirname(frontendAuthStatePath), { recursive: true });
    await context.storageState({ path: frontendAuthStatePath });

    console.log(`Saved frontend storageState to: ${frontendAuthStatePath}`);
    console.log(`Final URL: ${page.url()}`);
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
