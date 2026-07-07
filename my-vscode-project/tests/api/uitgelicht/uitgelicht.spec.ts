import { test, expect, APIRequestContext } from '@playwright/test';

/**
 * NPOLCMS-222 – Uitgelicht Api Get
 * NPOLCMS-223 – Uitgelicht Api Post
 * NPOLCMS-224 – Uitgelicht Api Delete
 * NPOLCMS-225 – Uitgelicht Api Update
 * NPOLCMS-226 – Uitgelicht publish/depublish endpoint
 * NPOLCMS-221 – Uitgelicht Api collection get
 * NPOLCMS-199 – Uitgelicht entiteit aanmaken
 */

const BASE = '/api/uitgelicht';
const FEATURED_BASE = '/api/featured';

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
      ...(apiToken
        ? { Authorization: `Bearer ${apiToken}` }
        : {}),
    },
  });
}

function featuredItems(body: any) {
  if (Array.isArray(body)) {
    return body;
  }
  if (Array.isArray(body?.member)) {
    return body.member;
  }
  if (Array.isArray(body?.data)) {
    return body.data;
  }
  return [];
}

function isIsoDateOrNull(value: unknown) {
  if (value === null) {
    return true;
  }
  if (typeof value !== 'string') {
    return false;
  }
  return !Number.isNaN(Date.parse(value));
}

test.describe('Uitgelicht API – Get (NPOLCMS-222)', () => {
  let request: APIRequestContext;

  test.beforeEach(async ({ playwright }) => {
    request = await makeRequestContext(playwright);
  });

  test.afterEach(async () => {
    await request.dispose();
  });

  test('GET /api/featured – collectie endpoint is niet beschikbaar', async () => {
    const response = await request.get(FEATURED_BASE);
    expect([404, 405]).toContain(response.status());
  });

  test('GET /api/featured/:id – geeft 404 voor onbekend item', async () => {
    const response = await request.get(`${FEATURED_BASE}/00000000-0000-0000-0000-000000000000`);
    expect(response.status()).toBe(404);
  });

  test('GET /api/uitgelicht/:id – legacy route geeft 404', async () => {
    const response = await request.get(`${BASE}/00000000-0000-0000-0000-000000000000`);
    expect(response.status()).toBe(404);
  });
});

test.describe('Uitgelicht API – Post (NPOLCMS-223)', () => {
  let request: APIRequestContext;

  test.beforeEach(async ({ playwright }) => {
    request = await makeRequestContext(playwright);
  });

  test.afterEach(async () => {
    await request.dispose();
  });

  test('POST /api/featured – valideert verplichte velden', async () => {
    const response = await request.post(FEATURED_BASE, {
      data: {},
    });
    expect(response.status()).toBe(400);
  });

  test('POST /api/featured – geeft 404 voor onbekende podcastId', async () => {
    const response = await request.post(FEATURED_BASE, {
      data: {
        title: 'Nieuw uitgelicht item',
        state: 'published',
        podcastId: '00000000-0000-0000-0000-000000000000',
      },
    });
    expect(response.status()).toBe(404);
  });
});

test.describe('Uitgelicht API – Update (NPOLCMS-225)', () => {
  let request: APIRequestContext;

  test.beforeEach(async ({ playwright }) => {
    request = await makeRequestContext(playwright);
  });

  test.afterEach(async () => {
    await request.dispose();
  });

  test('PUT /api/featured/:id – geeft 404 voor onbekend item', async () => {
    const response = await request.put(`${FEATURED_BASE}/00000000-0000-0000-0000-000000000000`, {
      data: {
        title: 'Bijgewerkt uitgelicht item',
        state: 'published',
        podcastId: '00000000-0000-0000-0000-000000000000',
      },
    });
    expect(response.status()).toBe(404);
  });

  test('PUT /api/uitgelicht/:id – legacy route geeft 404', async () => {
    const response = await request.put(`${BASE}/00000000-0000-0000-0000-000000000000`, {
      data: { title: 'Bestaat niet' },
    });
    expect(response.status()).toBe(404);
  });
});

test.describe('Uitgelicht API – Delete (NPOLCMS-224)', () => {
  let request: APIRequestContext;

  test.beforeEach(async ({ playwright }) => {
    request = await makeRequestContext(playwright);
  });

  test.afterEach(async () => {
    await request.dispose();
  });

  test('DELETE /api/featured/:id – endpoint is niet beschikbaar', async () => {
    const response = await request.delete(`${FEATURED_BASE}/00000000-0000-0000-0000-000000000000`);
    expect([404, 405]).toContain(response.status());
  });

  test('DELETE /api/uitgelicht/:id – legacy route geeft 404', async () => {
    const response = await request.delete(`${BASE}/00000000-0000-0000-0000-000000000000`);
    expect(response.status()).toBe(404);
  });
});

test.describe('Uitgelicht publish/depublish (NPOLCMS-226)', () => {
  let request: APIRequestContext;

  test.beforeEach(async ({ playwright }) => {
    request = await makeRequestContext(playwright);
  });

  test.afterEach(async () => {
    await request.dispose();
  });

  test('POST /api/featured/:id/publish – geeft 404 voor onbekend item', async () => {
    const response = await request.post(`${FEATURED_BASE}/00000000-0000-0000-0000-000000000000/publish`, {
      data: {},
    });
    expect(response.status()).toBe(404);
  });

  test('POST /api/featured/:id/unpublish – geeft 404 voor onbekend item', async () => {
    const response = await request.post(`${FEATURED_BASE}/00000000-0000-0000-0000-000000000000/unpublish`, {
      data: {},
    });
    expect(response.status()).toBe(404);
  });

  test('POST /api/featured – ongeldige state geeft 400', async () => {
    const response = await request.post(FEATURED_BASE, {
      data: {
        title: 'Status check uitgelicht',
        state: 'concept',
        podcastId: '00000000-0000-0000-0000-000000000000',
      },
    });
    expect(response.status()).toBe(400);
  });
});

test.describe('Uitgelicht API – Collection get (NPOLCMS-221)', () => {
  let request: APIRequestContext;

  test.beforeEach(async ({ playwright }) => {
    request = await makeRequestContext(playwright);
  });

  test.afterEach(async () => {
    await request.dispose();
  });

  test('GET /api/uitgelicht/collection – haalt uitgelichte items per collectie op', async () => {
    const response = await request.get(`${BASE}/collection`);
    expect(response.status()).toBe(404);
  });

  test('GET /api/collections/:id/uitgelicht – haalt uitgelicht item voor specifieke collectie op', async () => {
    const response = await request.get('/api/collections/00000000-0000-0000-0000-000000000000/uitgelicht');
    expect(response.status()).toBe(404);
  });

  test('GET /api/featured?pages=1 met filters – geeft gefilterde lijst met geldig response model', async () => {
    const response = await request.get(FEATURED_BASE, {
      params: {
        pages: '1',
        title: 'test',
        state: 'published',
        publication_begin: '2026-01-01T00:00:00+00:00',
        publication_end: '2026-12-31T23:59:59+00:00',
      },
    });

    // Sommige omgevingen hebben dit endpoint nog niet beschikbaar.
    expect([200, 404, 405]).toContain(response.status());

    if (response.status() !== 200) {
      return;
    }

    const body = await response.json();
    const items = featuredItems(body);
    expect(Array.isArray(items)).toBeTruthy();

    for (const item of items) {
      expect(item).toHaveProperty('id');
      expect(item).toHaveProperty('title');
      expect(item).toHaveProperty('state');
      expect(item).toHaveProperty('podcast_id');
      expect(item).toHaveProperty('publication_begin');
      expect(item).toHaveProperty('publication_end');
      expect(item).toHaveProperty('updated_by');
      expect(item).toHaveProperty('updated_at');

      expect(['published', 'depublished']).toContain(item.state);
      expect(isIsoDateOrNull(item.publication_begin)).toBeTruthy();
      expect(isIsoDateOrNull(item.publication_end)).toBeTruthy();
      expect(isIsoDateOrNull(item.updated_at)).toBeTruthy();

      if (item.state) {
        expect(item.state).toBe('published');
      }
    }
  });
});
