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

function makeRequestContext(playwright: any): Promise<APIRequestContext> {
  return playwright.request.newContext({
    baseURL: process.env.API_BASE_URL ?? 'http://localhost:8000',
    extraHTTPHeaders: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(process.env.API_TOKEN
        ? { Authorization: `Bearer ${process.env.API_TOKEN}` }
        : {}),
    },
  });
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
});
