import { test, expect, APIRequestContext } from '@playwright/test';

/**
 * NPOLCMS-275 - Add id (array) filter for podcast/podcast episode endpoints
 */

const PODCASTS_BASE = '/api/podcasts';

function resolveApiAccessToken(rawToken: string | undefined): string | undefined {
  if (!rawToken) {
    return undefined;
  }

  const token = rawToken.trim();
  if (!token) {
    return undefined;
  }

  if (token.startsWith('Bearer ')) {
    return token.slice(7).trim();
  }

  if (token.startsWith('{')) {
    try {
      const parsed = JSON.parse(token) as {
        access_token?: unknown;
        token?: { access_token?: unknown };
      };
      const nestedToken = parsed.token?.access_token ?? parsed.access_token;
      if (typeof nestedToken === 'string' && nestedToken.trim()) {
        return nestedToken.trim();
      }
    } catch {
      return token;
    }
  }

  return token;
}

function makeRequestContext(playwright: any): Promise<APIRequestContext> {
  const apiToken = resolveApiAccessToken(process.env.API_TOKEN);

  return playwright.request.newContext({
    baseURL: process.env.API_BASE_URL ?? 'http://localhost:8000',
    extraHTTPHeaders: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(apiToken ? { Authorization: `Bearer ${apiToken}` } : {}),
    },
  });
}

function makeUnauthenticatedContext(playwright: any): Promise<APIRequestContext> {
  return playwright.request.newContext({
    baseURL: process.env.API_BASE_URL ?? 'http://localhost:8000',
    extraHTTPHeaders: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
  });
}

function makeInvalidTokenContext(playwright: any): Promise<APIRequestContext> {
  return playwright.request.newContext({
    baseURL: process.env.API_BASE_URL ?? 'http://localhost:8000',
    extraHTTPHeaders: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: 'Bearer invalid-token-for-role-check',
    },
  });
}

function collectionItems(body: any): any[] {
  if (Array.isArray(body)) {
    return body;
  }
  if (Array.isArray(body?.member)) {
    return body.member;
  }
  if (Array.isArray(body?.data)) {
    return body.data;
  }
  if (Array.isArray(body?.items)) {
    return body.items;
  }
  return [];
}

function readId(entity: any): string | null {
  const id = entity?.id;
  return typeof id === 'string' && id.trim() ? id.trim() : null;
}

function readTitle(entity: any): string {
  return typeof entity?.title === 'string' ? entity.title : '';
}

function withQuery(path: string, pairs: Array<[string, string]>): string {
  const params = new URLSearchParams();
  for (const [key, value] of pairs) {
    params.append(key, value);
  }
  return `${path}?${params.toString()}`;
}

async function loadAtLeastTwoPodcastIds(request: APIRequestContext): Promise<string[]> {
  const response = await request.get(PODCASTS_BASE);
  expect(response.status()).toBe(200);
  const body = await response.json();
  const ids = collectionItems(body)
    .map(readId)
    .filter((id): id is string => !!id);

  expect(ids.length).toBeGreaterThanOrEqual(2);
  return ids;
}

test.describe('Podcasts ids[] filter (NPOLCMS-275)', () => {
  let request: APIRequestContext;

  test.beforeEach(async ({ playwright }) => {
    request = await makeRequestContext(playwright);
  });

  test.afterEach(async () => {
    await request.dispose();
  });

  test('GET /api/podcasts - ids[] filters to only requested ids', async () => {
    const ids = await loadAtLeastTwoPodcastIds(request);
    const requestedIds = [ids[0], ids[1]];

    const response = await request.get(
      withQuery(
        PODCASTS_BASE,
        requestedIds.map((id) => ['ids[]', id] as [string, string])
      )
    );

    expect(response.status()).toBe(200);
    const body = await response.json();
    const returnedIds = collectionItems(body)
      .map(readId)
      .filter((id): id is string => !!id);

    expect(returnedIds.length).toBeGreaterThan(0);
    expect(returnedIds.every((id) => requestedIds.includes(id))).toBeTruthy();
    expect(new Set(returnedIds)).toEqual(new Set(requestedIds));
  });

  test('GET /api/podcasts - ids[] composes with search/sort/pagination', async () => {
    const ids = await loadAtLeastTwoPodcastIds(request);
    const requestedIds = [ids[0], ids[1]];

    const filtered = await request.get(
      withQuery(
        PODCASTS_BASE,
        requestedIds.map((id) => ['ids[]', id] as [string, string])
      )
    );
    expect(filtered.status()).toBe(200);
    const filteredBody = await filtered.json();
    const filteredItems = collectionItems(filteredBody);
    const firstTitle = readTitle(filteredItems[0]);
    const searchToken = firstTitle.split(/\s+/).find((part) => part.trim().length >= 3) ?? firstTitle;

    const response = await request.get(
      withQuery(PODCASTS_BASE, [
        ['ids[]', requestedIds[0]],
        ['ids[]', requestedIds[1]],
        ['search[title]', searchToken],
        ['sort[title]', 'asc'],
        ['page', '1'],
      ])
    );

    expect(response.status()).toBe(200);
    const body = await response.json();
    const items = collectionItems(body);
    const returnedIds = items.map(readId).filter((id): id is string => !!id);

    expect(returnedIds.every((id) => requestedIds.includes(id))).toBeTruthy();
    if (searchToken) {
      const lower = searchToken.toLowerCase();
      expect(items.every((item) => readTitle(item).toLowerCase().includes(lower))).toBeTruthy();
    }
  });

  test('GET /api/podcasts - malformed ids[] elements are dropped (no 500)', async () => {
    const ids = await loadAtLeastTwoPodcastIds(request);
    const knownId = ids[0];

    const response = await request.get(
      withQuery(PODCASTS_BASE, [
        ['ids[]', knownId],
        ['ids[]', 'not-a-uuid'],
        ['ids[]', '123'],
      ])
    );

    expect(response.status()).toBe(200);
    const body = await response.json();
    const returnedIds = collectionItems(body)
      .map(readId)
      .filter((id): id is string => !!id);

    expect(returnedIds.every((id) => id === knownId)).toBeTruthy();
  });

  test('GET /api/podcasts - unauthenticated request is rejected with 403', async ({ playwright }) => {
    const unauthenticated = await makeUnauthenticatedContext(playwright);
    try {
      const response = await unauthenticated.get(withQuery(PODCASTS_BASE, [['ids[]', '00000000-0000-0000-0000-000000000000']]));
      expect(response.status()).toBe(403);
    } finally {
      await unauthenticated.dispose();
    }
  });

  test('GET /api/podcasts - unauthorized token is rejected with 403', async ({ playwright }) => {
    const unauthorized = await makeInvalidTokenContext(playwright);
    try {
      const response = await unauthorized.get(withQuery(PODCASTS_BASE, [['ids[]', '00000000-0000-0000-0000-000000000000']]));
      expect(response.status()).toBe(403);
    } finally {
      await unauthorized.dispose();
    }
  });
});
