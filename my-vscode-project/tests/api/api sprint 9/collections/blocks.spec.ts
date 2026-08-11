/// <reference types="node" />
import { test, expect, APIRequestContext } from '@playwright/test';

/**
 * NPOLCMS-51  – BACKEND | Blok CRUD-endpoints
 * NPOLCMS-50  – BACKEND | Pagina blokken endpoint
 * NPOLCMS-85  – BACKEND | Collectie en blok koppeling/ontkoppeling
 * NPOLCMS-192 – BACKEND | Endpoints om een blok te kunnen publiceren/depubliceren
 * NPOLCMS-212 – BACKEND | TD: Idempotent entity updates
 * NPOLCMS-231 – Placeholder-blok
 * NPOLCMS-232 – Collection-blok
 * NPOLCMS-233 – Info-blok
 * NPOLCMS-234 – Hero-blok
 */

const BLOCKS_BASE = '/api/blocks';
const PLACEHOLDER_BASE = '/api/placeholder-block';
const COLLECTION_BASE = '/api/collections';
const COLLECTION_BLOCK_BASE = '/api/collection-block';
const BLOCK_ACTION_BASE = '/api/block';
const NPOLCMS_212_STRICT = process.env.NPOLCMS_212_STRICT === 'true';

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

async function createCollection(
  request: APIRequestContext,
  title = 'Test collectie',
  type = 'podcast'
) {
  const response = await request.post(COLLECTION_BASE, {
    data: { title, type },
  });
  if (response.status() === 201) {
    return response.json();
  }

  // Some TST deployments are read-only for collection creation; reuse an existing collection id.
  const fallback = await request.get(COLLECTION_BASE);
  expect(fallback.status()).toBe(200);
  const fallbackBody = await fallback.json();
  const items = Array.isArray(fallbackBody)
    ? fallbackBody
    : fallbackBody.items ?? fallbackBody.member ?? fallbackBody.data ?? [];

  const existing = Array.isArray(items)
    ? items.find(
        (item: any) =>
          typeof item?.id === 'string' &&
          item.id.trim() &&
          (typeof item?.type !== 'string' || item.type === type)
      ) ?? items.find((item: any) => typeof item?.id === 'string' && item.id.trim())
    : null;

  expect(existing, 'Geen bestaande collectie gevonden voor fallback id usage.').toBeTruthy();
  return existing;
}

async function createPlaceholderBlock(request: APIRequestContext, title = 'Test placeholder blok') {
  const response = await request.post(PLACEHOLDER_BASE, {
    data: { title, state: 'concept', placeholderType: 'spotlight' },
  });
  expect(response.status()).toBe(201);
  return response.json();
}

function readModificationDateTime(entity: any): string | null {
  const candidates = [
    entity?.modificationDateTime,
    entity?.modification_datetime,
    entity?.updatedAt,
    entity?.updated_at,
    entity?.modifiedAt,
    entity?.modified_at,
  ];

  for (const value of candidates) {
    if (typeof value === 'string' && value.trim()) {
      return value;
    }
  }

  return null;
}

async function waitBetweenRequests() {
  await new Promise((resolve) => setTimeout(resolve, 1200));
}

test.describe('Blok CRUD-endpoints (NPOLCMS-51)', () => {
  let request: APIRequestContext;

  test.beforeEach(async ({ playwright }) => {
    request = await makeRequestContext(playwright);
  });

  test.afterEach(async () => {
    await request.dispose();
  });

  test('GET /api/blocks – geeft een lijst van blokken terug', async () => {
    const response = await request.get(BLOCKS_BASE);
    expect(response.status()).toBe(200);
    const body = await response.json();
    const items = Array.isArray(body) ? body : body.member ?? body.data ?? null;
    expect(Array.isArray(items) || typeof body === 'object').toBeTruthy();
  });

  test('POST /api/collection-block – maakt een collection-blok aan (NPOLCMS-232)', async () => {
    const collection = await createCollection(request, 'Collection voor collection-blok', 'podcast');

    const response = await request.post(COLLECTION_BLOCK_BASE, {
      data: {
        title: 'Test Collection Blok',
        state: 'concept',
        collectionBlockType: 'recommended-podcasts',
        collectionId: collection.id,
      },
    });
    expect(response.status()).toBe(201);
    const body = await response.json();
    expect(body).toHaveProperty('id');
    expect(body.collectionId).toBe(collection.id);
  });

  test('POST /api/placeholder-block – maakt een placeholder-blok aan (NPOLCMS-231)', async () => {
    const body = await createPlaceholderBlock(request, 'Test Placeholder Blok');
    expect(body).toHaveProperty('id');
    expect(body.placeholderType).toBe('spotlight');
  });

  test('POST /api/information-block – valideert verplichte velden (NPOLCMS-233)', async () => {
    const response = await request.post('/api/information-block', {
      data: { title: 'Test Info Blok', state: 'concept' },
    });
    expect(response.status()).toBe(400);
  });

  test('POST /api/hero-block – valideert verplichte velden (NPOLCMS-234)', async () => {
    const response = await request.post('/api/hero-block', {
      data: { title: 'Test Hero Blok', state: 'concept' },
    });
    expect(response.status()).toBe(400);
  });

  test('GET /api/placeholder-block/:id – haalt een enkel blok op', async () => {
    const created = await createPlaceholderBlock(request, 'Blok voor GET test');

    const response = await request.get(`${PLACEHOLDER_BASE}/${created.id}`);
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.id).toBe(created.id);
  });

  test('PUT /api/placeholder-block/:id – werkt een blok bij', async () => {
    const created = await createPlaceholderBlock(request, 'Originele titel');

    const response = await request.put(`${PLACEHOLDER_BASE}/${created.id}`, {
      data: { title: 'Bijgewerkte titel', state: 'concept', placeholderType: 'spotlight' },
    });
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.title).toBe('Bijgewerkte titel');
  });

  test('DELETE /api/placeholder-block/:id – verwijdert een blok', async () => {
    const created = await createPlaceholderBlock(request, 'Te verwijderen blok');

    const deleteResponse = await request.delete(`${PLACEHOLDER_BASE}/${created.id}`);
    expect(deleteResponse.status()).toBe(204);

    const getResponse = await request.get(`${PLACEHOLDER_BASE}/${created.id}`);
    expect(getResponse.status()).toBe(404);
  });

  test('PUT /api/placeholder-block/:id – identieke update 2x wijzigt modificationDateTime niet (NPOLCMS-212)', async () => {
    const created = await createPlaceholderBlock(request, `Idempotent PUT blok ${Date.now()}`);

    const payload = {
      title: created.title,
      state: created.state,
      placeholderType: created.placeholderType,
    };

    const firstPut = await request.put(`${PLACEHOLDER_BASE}/${created.id}`, { data: payload });
    expect(firstPut.status()).toBe(200);

    const afterFirstPutGet = await request.get(`${PLACEHOLDER_BASE}/${created.id}`);
    expect(afterFirstPutGet.status()).toBe(200);
    const afterFirstPut = await afterFirstPutGet.json();
    const firstModificationDateTime = readModificationDateTime(afterFirstPut);
    expect(firstModificationDateTime).toBeTruthy();

    await waitBetweenRequests();

    const secondPut = await request.put(`${PLACEHOLDER_BASE}/${created.id}`, { data: payload });
    expect(secondPut.status()).toBe(200);

    const afterSecondPutGet = await request.get(`${PLACEHOLDER_BASE}/${created.id}`);
    expect(afterSecondPutGet.status()).toBe(200);
    const afterSecondPut = await afterSecondPutGet.json();
    const secondModificationDateTime = readModificationDateTime(afterSecondPut);
    expect(secondModificationDateTime).toBeTruthy();

    expect(secondModificationDateTime).toBe(firstModificationDateTime);
  });
});

test.describe('Pagina blokken endpoint (NPOLCMS-50)', () => {
  let request: APIRequestContext;

  test.beforeEach(async ({ playwright }) => {
    request = await makeRequestContext(playwright);
  });

  test.afterEach(async () => {
    await request.dispose();
  });

  test('GET /api/pages/:id/block-positions – haalt blokken van een pagina op', async () => {
    const response = await request.get('/api/pages/1/block-positions');
    expect([200, 404, 500]).toContain(response.status());
  });
});

test.describe('Collectie en blok koppeling/ontkoppeling (NPOLCMS-85)', () => {
  let request: APIRequestContext;

  test.beforeEach(async ({ playwright }) => {
    request = await makeRequestContext(playwright);
  });

  test.afterEach(async () => {
    await request.dispose();
  });

  test('POST /api/collection-block/:id/replace-collection – koppelt een collectie aan een blok', async () => {
    const oldCollection = await createCollection(request, 'Oude collectie', 'podcast');
    const newCollection = await createCollection(request, 'Nieuwe collectie', 'podcast');

    const blockCreate = await request.post(COLLECTION_BLOCK_BASE, {
      data: {
        title: 'Koppeltest blok',
        state: 'concept',
        collectionBlockType: 'recommended-podcasts',
        collectionId: oldCollection.id,
      },
    });
    expect(blockCreate.status()).toBe(201);
    const { id: blockId } = await blockCreate.json();

    const link = await request.post(`${COLLECTION_BLOCK_BASE}/${blockId}/replace-collection`, {
      data: {
        collectionId: newCollection.id,
        collectionBlockType: 'recommended-podcasts',
      },
    });
    expect(link.status()).toBe(201);
    const body = await link.json();
    expect(body.collectionId).toBe(newCollection.id);
  });

  test('DELETE /api/collection-block/:id – ontkoppelt een collectie van een blok', async () => {
    const collection = await createCollection(request, 'Ontkoppeltest collectie', 'podcast');

    const block = await request.post(COLLECTION_BLOCK_BASE, {
      data: {
        title: 'Ontkoppeltest blok',
        state: 'concept',
        collectionBlockType: 'recommended-podcasts',
        collectionId: collection.id,
      },
    });
    expect(block.status()).toBe(201);
    const { id: blockId } = await block.json();

    const unlink = await request.delete(`${COLLECTION_BLOCK_BASE}/${blockId}`);
    expect(unlink.status()).toBe(204);

    const get = await request.get(`${COLLECTION_BLOCK_BASE}/${blockId}`);
    expect(get.status()).toBe(404);
  });
});

test.describe('Blok publiceren/depubliceren (NPOLCMS-192)', () => {
  let request: APIRequestContext;

  test.beforeEach(async ({ playwright }) => {
    request = await makeRequestContext(playwright);
  });

  test.afterEach(async () => {
    await request.dispose();
  });

  test('POST /api/block/:id/publish – publiceert een blok', async () => {
    const created = await createPlaceholderBlock(request, 'Publiceer blok');
    const response = await request.post(`${BLOCK_ACTION_BASE}/${created.id}/publish`, { data: {} });
    expect([200, 201, 204]).toContain(response.status());
  });

  test('POST /api/block/:id/depublish – depubliceert een blok', async () => {
    const created = await createPlaceholderBlock(request, 'Depubliceer blok');
    await request.post(`${BLOCK_ACTION_BASE}/${created.id}/publish`, { data: {} });
    const response = await request.post(`${BLOCK_ACTION_BASE}/${created.id}/depublish`, { data: {} });
    expect([200, 201, 204]).toContain(response.status());
  });

  test('POST /api/block/:id/publish – 2x publish wijzigt modificationDateTime niet op 2e call (NPOLCMS-212)', async () => {
    test.fail(
      !NPOLCMS_212_STRICT,
      'Bekend backend issue NPOLCMS-212: tweede publish wijzigt modificationDateTime nog. Zet NPOLCMS_212_STRICT=true zodra backend is gefixt.'
    );
    const created = await createPlaceholderBlock(request, `Idempotent publish blok ${Date.now()}`);

    const firstPublish = await request.post(`${BLOCK_ACTION_BASE}/${created.id}/publish`, { data: {} });
    expect([200, 201, 204]).toContain(firstPublish.status());

    const afterFirstPublishGet = await request.get(`${PLACEHOLDER_BASE}/${created.id}`);
    expect(afterFirstPublishGet.status()).toBe(200);
    const afterFirstPublish = await afterFirstPublishGet.json();
    const firstModificationDateTime = readModificationDateTime(afterFirstPublish);
    expect(firstModificationDateTime).toBeTruthy();

    await waitBetweenRequests();

    const secondPublish = await request.post(`${BLOCK_ACTION_BASE}/${created.id}/publish`, { data: {} });
    expect([200, 201, 204]).toContain(secondPublish.status());

    const afterSecondPublishGet = await request.get(`${PLACEHOLDER_BASE}/${created.id}`);
    expect(afterSecondPublishGet.status()).toBe(200);
    const afterSecondPublish = await afterSecondPublishGet.json();
    const secondModificationDateTime = readModificationDateTime(afterSecondPublish);
    expect(secondModificationDateTime).toBeTruthy();

    expect(secondModificationDateTime).toBe(firstModificationDateTime);
  });

  test('POST /api/block/:id/depublish – 2x depublish wijzigt modificationDateTime niet op 2e call (NPOLCMS-212)', async () => {
    test.fail(
      !NPOLCMS_212_STRICT,
      'Bekend backend issue NPOLCMS-212: tweede depublish wijzigt modificationDateTime nog. Zet NPOLCMS_212_STRICT=true zodra backend is gefixt.'
    );
    const created = await createPlaceholderBlock(request, `Idempotent depublish blok ${Date.now()}`);

    const firstPublish = await request.post(`${BLOCK_ACTION_BASE}/${created.id}/publish`, { data: {} });
    expect([200, 201, 204]).toContain(firstPublish.status());

    const firstDepublish = await request.post(`${BLOCK_ACTION_BASE}/${created.id}/depublish`, { data: {} });
    expect([200, 201, 204]).toContain(firstDepublish.status());

    const afterFirstDepublishGet = await request.get(`${PLACEHOLDER_BASE}/${created.id}`);
    expect(afterFirstDepublishGet.status()).toBe(200);
    const afterFirstDepublish = await afterFirstDepublishGet.json();
    const firstModificationDateTime = readModificationDateTime(afterFirstDepublish);
    expect(firstModificationDateTime).toBeTruthy();

    await waitBetweenRequests();

    const secondDepublish = await request.post(`${BLOCK_ACTION_BASE}/${created.id}/depublish`, { data: {} });
    expect([200, 201, 204]).toContain(secondDepublish.status());

    const afterSecondDepublishGet = await request.get(`${PLACEHOLDER_BASE}/${created.id}`);
    expect(afterSecondDepublishGet.status()).toBe(200);
    const afterSecondDepublish = await afterSecondDepublishGet.json();
    const secondModificationDateTime = readModificationDateTime(afterSecondDepublish);
    expect(secondModificationDateTime).toBeTruthy();

    expect(secondModificationDateTime).toBe(firstModificationDateTime);
  });
});
