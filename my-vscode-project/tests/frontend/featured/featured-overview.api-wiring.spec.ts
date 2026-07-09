import { expect, Page, test } from '@playwright/test';
import { CmsShellPage, FeaturedPage } from '../pom';

type FeaturedSeed = {
  id: string;
  title: string;
  state: 'published' | 'depublished';
  publication_date: string;
};

const frontendBaseUrl = process.env.FRONTEND_BASE_URL;

const featuredSeed: FeaturedSeed[] = [
  { id: 'f-1', title: 'Zomergasten Special', state: 'published', publication_date: '2026-07-05' },
  { id: 'f-2', title: 'Nieuws van de Dag', state: 'depublished', publication_date: '2026-07-02' },
  { id: 'f-3', title: 'Muziek in de Ochtend', state: 'published', publication_date: '2026-06-20' },
  { id: 'f-4', title: 'Zomeravond Live', state: 'published', publication_date: '2026-07-09' },
];

const titleQueryKeys = ['title', 'search', 'search[title]', 'q'];
const stateQueryKeys = ['state', 'status'];
const fromDateQueryKeys = ['dateFrom', 'from', 'publicationBegin[gte]', 'publication_date[from]'];
const toDateQueryKeys = ['dateTo', 'to', 'publicationEnd[lte]', 'publication_date[to]'];

function requireFrontendSetup() {
  test.skip(!frontendBaseUrl, 'Set FRONTEND_BASE_URL in .env to run frontend featured tests.');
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

  test.skip(onSsoPage, 'Frontend session is not authenticated. Provide valid FRONTEND_AUTH_STATE_PATH storage state.');

  await shellPage.assertCollectionsUrl('/luister/collections');
}

async function ensureFeaturedUiAvailableOrSkip(page: Page) {
  const hasMain = await page.locator('main').first().isVisible().catch(() => false);
  const hasAppShell = await page.locator('[data-testid="app-shell"], [data-testid="dashboard-shell"]').first().isVisible().catch(() => false);
  const hasLoginGate = await page
    .locator('button:has-text("Login met Keycloak"), button:has-text("Login with Keycloak")')
    .first()
    .isVisible()
    .catch(() => false);

  test.skip(!hasMain && !hasAppShell, `Featured UI shell is not available on ${page.url()}.`);
  test.skip(hasLoginGate, 'Featured page is blocked by login gate in this environment.');
}

function parseDate(value: string): number {
  return Date.parse(`${value}T00:00:00.000Z`);
}

function toResponseShape(items: FeaturedSeed[], pageNumber: number, itemsPerPage: number) {
  const total = items.length;
  const start = (pageNumber - 1) * itemsPerPage;
  const pageItems = items.slice(start, start + itemsPerPage);

  return {
    member: pageItems,
    data: pageItems,
    totalItems: total,
    itemsPerPage,
    page: pageNumber,
  };
}

function pickQuery(url: URL, keys: string[]): string {
  for (const key of keys) {
    const value = url.searchParams.get(key);
    if (value && value.trim()) {
      return value.trim();
    }
  }
  return '';
}

function filterItemsByQuery(url: URL): FeaturedSeed[] {
  const titleQuery = pickQuery(url, titleQueryKeys);
  const stateQuery = pickQuery(url, stateQueryKeys);
  const fromQuery = pickQuery(url, fromDateQueryKeys);
  const toQuery = pickQuery(url, toDateQueryKeys);

  const fromDate = fromQuery ? parseDate(fromQuery.slice(0, 10)) : null;
  const toDate = toQuery ? parseDate(toQuery.slice(0, 10)) : null;

  return featuredSeed.filter((item) => {
    const titleMatch = !titleQuery || item.title.toLowerCase().includes(titleQuery.toLowerCase());
    const stateMatch = !stateQuery || item.state.toLowerCase() === stateQuery.toLowerCase();

    const publicationTs = parseDate(item.publication_date);
    const fromMatch = fromDate === null || publicationTs >= fromDate;
    const toMatch = toDate === null || publicationTs <= toDate;

    return titleMatch && stateMatch && fromMatch && toMatch;
  });
}

async function mockFeaturedApi(page: Page) {
  const requests: string[] = [];

  await page.route('**/api/featured**', async (route) => {
    const request = route.request();

    if (request.method().toUpperCase() !== 'GET') {
      await route.continue();
      return;
    }

    const rawUrl = request.url();
    requests.push(rawUrl);
    const url = new URL(rawUrl);

    const filtered = filterItemsByQuery(url);
    const pageNumber = Number.parseInt(pickQuery(url, ['page', 'pages']) || '1', 10) || 1;
    const itemsPerPage = Number.parseInt(pickQuery(url, ['itemsPerPage', 'limit']) || '2', 10) || 2;

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(toResponseShape(filtered, pageNumber, itemsPerPage)),
    });
  });

  return requests;
}

function latestRequest(requests: string[]): URL {
  expect(requests.length, 'Expected at least one featured API request').toBeGreaterThan(0);
  return new URL(requests[requests.length - 1]);
}

async function openFeaturedOverview(page: Page, featuredPage: FeaturedPage) {
  await featuredPage.gotoFeatured();
  await ensureFeaturedUiAvailableOrSkip(page);
}

function hasQueryValue(url: URL, keys: string[], expectedLowerCased: string): boolean {
  return keys.some((key) => (url.searchParams.get(key) ?? '').toLowerCase().includes(expectedLowerCased));
}

function hasQueryDatePrefix(url: URL, keys: string[], datePrefix: string): boolean {
  return keys.some((key) => (url.searchParams.get(key) ?? '').startsWith(datePrefix));
}

test.describe.serial('NPOLCMS-239 | Frontend | Uitgelicht overview page API wiring', () => {
  test.beforeEach(async ({ page }) => {
    requireFrontendSetup();
    await ensureAuthenticatedShell(page);
  });

  test('Open Uitgelicht overview page', async ({ page }) => {
    const requests = await mockFeaturedApi(page);
    const featuredPage = new FeaturedPage(page);

    await openFeaturedOverview(page, featuredPage);
    await featuredPage.assertLoaded();
    await featuredPage.expectListVisible();
    await featuredPage.expectItemVisible('Zomergasten Special');

    expect(requests.some((url) => /\/api\/featured/i.test(url))).toBeTruthy();
  });

  test('Paginatie werkt correct', async ({ page }) => {
    const requests = await mockFeaturedApi(page);
    const featuredPage = new FeaturedPage(page);

    await openFeaturedOverview(page, featuredPage);
    await featuredPage.expectItemVisible('Zomergasten Special');

    await featuredPage.goToNextPage();
    await featuredPage.expectItemVisible('Muziek in de Ochtend');

    await featuredPage.goToPreviousPage();
    await featuredPage.expectItemVisible('Zomergasten Special');

    expect(requests.length).toBeGreaterThanOrEqual(3);
  });

  test('Filter op titel', async ({ page }) => {
    const requests = await mockFeaturedApi(page);
    const featuredPage = new FeaturedPage(page);

    await openFeaturedOverview(page, featuredPage);
    await featuredPage.applyTitleFilter('Zomer');

    const requestUrl = latestRequest(requests);
    const hasTitleQuery = hasQueryValue(requestUrl, titleQueryKeys, 'zomer');

    expect(hasTitleQuery).toBeTruthy();
  });

  test('Filter op status', async ({ page }) => {
    const requests = await mockFeaturedApi(page);
    const featuredPage = new FeaturedPage(page);

    await openFeaturedOverview(page, featuredPage);
    await featuredPage.applyStateFilter('Published');

    const requestUrl = latestRequest(requests);
    const stateValue = requestUrl.searchParams.get('state') ?? requestUrl.searchParams.get('status') ?? '';
    expect(stateValue.toLowerCase()).toContain('published');
  });

  test('Filter op publicatiedatum', async ({ page }) => {
    const requests = await mockFeaturedApi(page);
    const featuredPage = new FeaturedPage(page);

    await openFeaturedOverview(page, featuredPage);
    await featuredPage.applyPublicationDateRange('2026-07-01', '2026-07-10');

    const requestUrl = latestRequest(requests);
    const hasFrom = hasQueryDatePrefix(requestUrl, fromDateQueryKeys, '2026-07-01');
    const hasTo = hasQueryDatePrefix(requestUrl, toDateQueryKeys, '2026-07-10');

    expect(hasFrom).toBeTruthy();
    expect(hasTo).toBeTruthy();
  });

  test('Combinatie van filters', async ({ page }) => {
    const requests = await mockFeaturedApi(page);
    const featuredPage = new FeaturedPage(page);

    await openFeaturedOverview(page, featuredPage);
    await featuredPage.applyTitleFilter('Zomer');
    await featuredPage.applyStateFilter('Published');
    await featuredPage.applyPublicationDateRange('2026-07-01', '2026-07-10');

    const requestUrl = latestRequest(requests);
    const serialized = requestUrl.search.toLowerCase();

    expect(serialized.includes('zomer')).toBeTruthy();
    expect(serialized.includes('state') || serialized.includes('status')).toBeTruthy();
    expect(serialized.includes('2026-07-01')).toBeTruthy();
    expect(serialized.includes('2026-07-10')).toBeTruthy();
  });

  test('Geen resultaten', async ({ page }) => {
    const requests = await mockFeaturedApi(page);
    const featuredPage = new FeaturedPage(page);

    await openFeaturedOverview(page, featuredPage);
    await featuredPage.applyTitleFilter('BestaatNiet123456');

    const requestUrl = latestRequest(requests);
    const serialized = requestUrl.search.toLowerCase();
    expect(serialized.includes('bestaatniet123456')).toBeTruthy();

    await featuredPage.expectNoResultsState();
  });
});
