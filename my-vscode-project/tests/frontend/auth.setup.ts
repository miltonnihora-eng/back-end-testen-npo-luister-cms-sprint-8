import { test, expect, Page, BrowserContext } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

const frontendBaseUrl = process.env.FRONTEND_BASE_URL;
const collectionsPath = process.env.FRONTEND_COLLECTIONS_PATH ?? '/luister/collections';
const loginPath = process.env.FRONTEND_LOGIN_PATH ?? `/login?returnTo=${encodeURIComponent(collectionsPath)}`;
const frontendUsername = process.env.FRONTEND_USERNAME ?? process.env.KEYCLOAK_USERNAME;
const frontendPassword = process.env.FRONTEND_PASSWORD ?? process.env.KEYCLOAK_PASSWORD;
const keycloakAuthUrl = process.env.KEYCLOAK_AUTH_URL;
const frontendAuthStatePath = process.env.FRONTEND_AUTH_STATE_PATH ?? '.auth/frontend-user.json';
const frontendSessionStoragePath = process.env.FRONTEND_SESSION_STORAGE_PATH ?? '.auth/frontend-session-storage.json';
const authDebugDir = '.auth/debug';

function isCollectionsPath(urlValue: string) {
  try {
    const parsed = new URL(urlValue);
    return parsed.pathname === '/luister/collections';
  } catch {
    return false;
  }
}

function resolveActivePage(context: BrowserContext, fallback: Page) {
  const openPages = context.pages().filter((p) => !p.isClosed());
  return openPages.at(-1) ?? fallback;
}

async function performUiLoginIfVisible(
  context: BrowserContext,
  page: Page,
  username: string | undefined,
  password: string | undefined
) {
  let activePage = resolveActivePage(context, page);

  const keycloakButton = page
    .locator('//*[@id="root"]/div/div/div[3]/button, button:has-text("Login met Keycloak"), button:has-text("Login with Keycloak")')
    .first();

  if (await keycloakButton.isVisible().catch(() => false)) {
    const newPagePromise = context.waitForEvent('page', { timeout: 5000 }).catch(() => null);
    await keycloakButton.click({ force: true });
    const newPage = await newPagePromise;
    activePage = newPage ?? resolveActivePage(context, page);
    await activePage.waitForLoadState('domcontentloaded').catch(() => undefined);

    const stillOnCmsLoginGate = await keycloakButton.isVisible().catch(() => false);
    if (stillOnCmsLoginGate && keycloakAuthUrl) {
      await activePage.goto(keycloakAuthUrl, { waitUntil: 'domcontentloaded' });
      await activePage.waitForLoadState('networkidle').catch(() => undefined);
    }
  }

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

  expect(username, 'Set FRONTEND_USERNAME or KEYCLOAK_USERNAME in .env').toBeTruthy();
  expect(password, 'Set FRONTEND_PASSWORD or KEYCLOAK_PASSWORD in .env').toBeTruthy();

  await usernameInput.fill(username!);
  await passwordInput.fill(password!);

  await activePage
    .locator('button[type="submit"], input[type="submit"], button:has-text("Inloggen"), button:has-text("Sign In")')
    .first()
    .click();

  await activePage.waitForLoadState('domcontentloaded').catch(() => undefined);

  return resolveActivePage(context, activePage);
}

test('authenticate frontend user and persist session', async ({ page, context }) => {
  test.skip(!frontendBaseUrl, 'Set FRONTEND_BASE_URL in .env to enable frontend auth setup.');

  fs.mkdirSync(authDebugDir, { recursive: true });

  let activePage = page;
  let reachedCollections = false;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    activePage = resolveActivePage(context, activePage);
    await activePage.goto(loginPath, { waitUntil: 'domcontentloaded' });
    activePage = await performUiLoginIfVisible(context, activePage, frontendUsername, frontendPassword);

    activePage = resolveActivePage(context, activePage);
    await activePage.goto(collectionsPath, { waitUntil: 'domcontentloaded' });

    const loginGate = activePage
      .locator('button:has-text("Login met Keycloak"), button:has-text("Login with Keycloak")')
      .first();

    const onSsoPage = /\/protocol\/openid-connect\/auth/i.test(activePage.url())
      || /\/auth\/callback/i.test(activePage.url())
      || await activePage.locator('input[name="username"], #username, input[type="password"]').first().isVisible().catch(() => false)
      || await loginGate.isVisible().catch(() => false);

    if (onSsoPage) {
      activePage = await performUiLoginIfVisible(context, activePage, frontendUsername, frontendPassword);
      activePage = resolveActivePage(context, activePage);
      await activePage.goto(collectionsPath, { waitUntil: 'domcontentloaded' });
    }

    await activePage.waitForLoadState('networkidle').catch(() => undefined);

    if (isCollectionsPath(activePage.url())) {
      reachedCollections = true;
      break;
    }
  }

  activePage = resolveActivePage(context, activePage);
  const currentUrl = activePage.url();
  if (!reachedCollections || !isCollectionsPath(currentUrl)) {
    await activePage.screenshot({ path: path.join(authDebugDir, 'frontend-auth-failed.png'), fullPage: true });
    throw new Error(
      `Frontend auth setup did not reach /luister/collections. Current URL: ${currentUrl}`
    );
  }

  const cookies = await context.cookies();
  const relevantCookies = cookies.filter((cookie) => cookie.domain.includes('bijnpo.nl'));
  if (!relevantCookies.length) {
    await activePage.screenshot({ path: path.join(authDebugDir, 'frontend-auth-no-cookies.png'), fullPage: true });
  }

  fs.mkdirSync(path.dirname(frontendAuthStatePath), { recursive: true });
  await context.storageState({ path: frontendAuthStatePath });

  const sessionStorageEntries = await activePage.evaluate(() => {
    const entries: Record<string, string> = {};
    for (let i = 0; i < sessionStorage.length; i += 1) {
      const key = sessionStorage.key(i);
      if (!key) {
        continue;
      }
      entries[key] = sessionStorage.getItem(key) ?? '';
    }
    return entries;
  });

  fs.mkdirSync(path.dirname(frontendSessionStoragePath), { recursive: true });
  fs.writeFileSync(frontendSessionStoragePath, JSON.stringify(sessionStorageEntries, null, 2), 'utf8');

  fs.writeFileSync(
    path.join(authDebugDir, 'frontend-auth-last-url.txt'),
    `${activePage.url()}\n`,
    'utf8'
  );

  fs.writeFileSync(
    path.join(authDebugDir, 'frontend-auth-cookie-count.txt'),
    `bijnpo cookies: ${relevantCookies.length}\nall cookies: ${cookies.length}\n`,
    'utf8'
  );

  fs.writeFileSync(
    path.join(authDebugDir, 'frontend-auth-session-storage-count.txt'),
    `sessionStorage entries: ${Object.keys(sessionStorageEntries).length}\n`,
    'utf8'
  );
});
