import { test, expect, APIRequestContext } from '@playwright/test';

/**
 * NPOLCMS-275 - Add id (array) filter for podcast/podcast episode endpoints
 */

const PODCAST_EPISODES_BASE = '/api/podcast-episodes';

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

function withQuery(path: string, pairs: Array<[string, string]>): string {
  const params = new URLSearchParams();
  for (const [key, value] of pairs) {
    params.append(key, value);
  }
  return `${path}?${params.toString()}`;
}

async function loadAtLeastTwoEpisodeIds(request: APIRequestContext): Promise<string[]> {
  const response = await request.get(PODCAST_EPISODES_BASE);
  expect(response.status()).toBe(200);
  const body = await response.json();
  const items = collectionItems(body);
  const ids = items.map(readId).filter((id): id is string => !!id);

  expect(ids.length).toBeGreaterThanOrEqual(2);
  return ids;
}

async function loadFirstPodcastId(request: APIRequestContext): Promise<string> {
  const response = await request.get('/api/podcasts');
  expect(response.status()).toBe(200);
  const body = await response.json();
  const podcastId = collectionItems(body).map(readId).find((id): id is string => !!id);
  expect(podcastId).toBeTruthy();
  return podcastId as string;
}

async function loadPodcastWithEpisodes(
  request: APIRequestContext
): Promise<{ podcastId: string; episodeIds: string[] }> {
  const response = await request.get('/api/podcasts');
  expect(response.status()).toBe(200);

  const body = await response.json();
  const candidatePodcastIds = collectionItems(body)
    .map(readId)
    .filter((id): id is string => !!id)
    .slice(0, 25);

  expect(candidatePodcastIds.length).toBeGreaterThan(0);

  for (const podcastId of candidatePodcastIds) {
    const episodesResponse = await request.get(withQuery(PODCAST_EPISODES_BASE, [['podcastId', podcastId]]));
    if (episodesResponse.status() !== 200) {
      continue;
    }

    const episodesBody = await episodesResponse.json();
    const episodeIds = collectionItems(episodesBody)
      .map(readId)
      .filter((id): id is string => !!id);

    if (episodeIds.length > 0) {
      return { podcastId, episodeIds };
    }
  }

  throw new Error('No podcast with at least one episode found to validate podcastId + ids[] composition.');
}

test.describe('Podcast episodes ids[] filter (NPOLCMS-275)', () => {
  let request: APIRequestContext;

  test.beforeEach(async ({ playwright }) => {
    request = await makeRequestContext(playwright);
  });

  test.afterEach(async () => {
    await request.dispose();
  });

  test('GET /api/podcast-episodes - ids[] filters to only requested ids', async () => {
    const ids = await loadAtLeastTwoEpisodeIds(request);
    const requestedIds = [ids[0], ids[1]];

    const response = await request.get(
      withQuery(
        PODCAST_EPISODES_BASE,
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

  test('GET /api/podcast-episodes - ids[] composes with podcastId/sort/pagination', async () => {
    const { podcastId, episodeIds } = await loadPodcastWithEpisodes(request);
    const requestedId = episodeIds[0];

    const baselineResponse = await request.get(
      withQuery(PODCAST_EPISODES_BASE, [
        ['podcastId', podcastId],
        ['sort[title]', 'asc'],
        ['page', '1'],
      ])
    );
    expect(baselineResponse.status()).toBe(200);
    const baselineBody = await baselineResponse.json();
    const baselineIds = collectionItems(baselineBody)
      .map(readId)
      .filter((id): id is string => !!id);

    expect(baselineIds.length).toBeGreaterThan(0);
    expect(baselineIds.includes(requestedId)).toBeTruthy();

    const filteredResponse = await request.get(
      withQuery(PODCAST_EPISODES_BASE, [
        ['podcastId', podcastId],
        ['ids[]', requestedId],
        ['sort[title]', 'asc'],
        ['page', '1'],
      ])
    );

    expect(filteredResponse.status()).toBe(200);
    const filteredBody = await filteredResponse.json();
    const filteredIds = collectionItems(filteredBody)
      .map(readId)
      .filter((id): id is string => !!id);

    expect(filteredIds.length).toBeGreaterThan(0);
    expect(filteredIds.every((id) => id === requestedId)).toBeTruthy();
    if (baselineIds.length > 1) {
      expect(filteredIds.length).toBeLessThan(baselineIds.length);
    }
  });

  test('GET /api/podcast-episodes - malformed ids[] elements are dropped (no 500)', async () => {
    const ids = await loadAtLeastTwoEpisodeIds(request);
    const knownId = ids[0];

    const response = await request.get(
      withQuery(PODCAST_EPISODES_BASE, [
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

  test('GET /api/podcast-episodes - unauthenticated request is rejected with 403', async ({ playwright }) => {
    const unauthenticated = await makeUnauthenticatedContext(playwright);
    try {
      const response = await unauthenticated.get(withQuery(PODCAST_EPISODES_BASE, [['ids[]', '00000000-0000-0000-0000-000000000000']]));
      expect(response.status()).toBe(403);
    } finally {
      await unauthenticated.dispose();
    }
  });

  test('GET /api/podcast-episodes - unauthorized token is rejected with 403', async ({ playwright }) => {
    const unauthorized = await makeInvalidTokenContext(playwright);
    try {
      const response = await unauthorized.get(withQuery(PODCAST_EPISODES_BASE, [['ids[]', '00000000-0000-0000-0000-000000000000']]));
      expect(response.status()).toBe(403);
    } finally {
      await unauthorized.dispose();
    }
  });
});
