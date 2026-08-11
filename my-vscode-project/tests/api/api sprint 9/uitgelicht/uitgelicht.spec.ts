/// <reference types="node" />
import { test, expect, APIRequestContext } from '@playwright/test';

/**
 * NPOLCMS-222 – Uitgelicht Api Get
 * NPOLCMS-223 – Uitgelicht Api Post
 * NPOLCMS-224 – Uitgelicht Api Delete
 * NPOLCMS-225 – Uitgelicht Api Update
 * NPOLCMS-226 – Uitgelicht publish/depublish endpoint
 * NPOLCMS-221 – Uitgelicht Api collection get
 * NPOLCMS-199 – Uitgelicht entiteit aanmaken
 * NPOLCMS-212 – BACKEND | TD: Idempotent entity updates
 */

const BASE = '/api/uitgelicht';
const FEATURED_BASE = '/api/featured';
const NPOLCMS_212_STRICT = process.env.NPOLCMS_212_STRICT === 'true';
const NPOLCMS_212_NOOP_STATUSES = NPOLCMS_212_STRICT
  ? [200, 201, 204]
  : [200, 201, 204, 400, 409, 422];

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

async function findFirstPodcastId(req: APIRequestContext): Promise<string | null> {
  const res = await req.get('/api/podcasts');
  if (res.status() !== 200) return null;
  const body = await res.json();
  const items: any[] = Array.isArray(body)
    ? body
    : body?.items ?? body?.member ?? body?.data ?? [];
  return items[0]?.id ?? null;
}

async function createPublishedFeaturedItem(
  req: APIRequestContext,
  podcastId: string,
  titlePrefix = 'Autotest idempotent featured'
): Promise<{ id: string } | null> {
  const res = await req.post(FEATURED_BASE, {
    data: {
      title: `${titlePrefix} ${Date.now()}`,
      state: 'published',
      podcastId,
    },
  });

  if (res.status() !== 201) {
    return null;
  }

  return res.json();
}

test.describe('Uitgelicht API – Get (NPOLCMS-222)', () => {
  let request: APIRequestContext;

  test.beforeEach(async ({ playwright }) => {
    request = await makeRequestContext(playwright);
  });

  test.afterEach(async () => {
    await request.dispose();
  });

  test('GET /api/featured – endpoint geeft lijst of is nog niet beschikbaar', async () => {
    const response = await request.get(FEATURED_BASE);

    // Sommige omgevingen hebben dit endpoint al beschikbaar.
    expect([200, 404, 405]).toContain(response.status());

    if (response.status() !== 200) {
      return;
    }

    const body = await response.json();
    const items = featuredItems(body);
    expect(Array.isArray(items)).toBeTruthy();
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

  test('PUT /api/featured/:id – identieke update 2x wijzigt modificationDateTime niet (NPOLCMS-212)', async () => {
    const podcastId = await findFirstPodcastId(request);
    if (!podcastId) {
      test.skip(true, 'Geen podcasts beschikbaar – idempotente PUT test overgeslagen');
      return;
    }

    const created = await createPublishedFeaturedItem(request, podcastId, 'Idempotent PUT featured');
    if (!created) {
      test.skip(true, 'Aanmaken uitgelicht item mislukt – idempotente PUT test overgeslagen');
      return;
    }

    const payload = {
      title: `Idempotent PUT featured ${Date.now()}`,
      state: 'published',
      podcastId,
    };

    const firstPut = await request.put(`${FEATURED_BASE}/${created.id}`, { data: payload });
    if ([404, 405].includes(firstPut.status())) {
      test.skip(true, 'PUT /api/featured/:id endpoint nog niet beschikbaar – test overgeslagen');
      return;
    }

    expect(firstPut.status()).toBe(200);
    const firstPutBody = await firstPut.json();
    const firstModificationDateTime = readModificationDateTime(firstPutBody);
    expect(firstModificationDateTime).toBeTruthy();

    await waitBetweenRequests();

    const secondPut = await request.put(`${FEATURED_BASE}/${created.id}`, { data: payload });
    expect(secondPut.status()).toBe(200);
    const secondPutBody = await secondPut.json();
    const secondModificationDateTime = readModificationDateTime(secondPutBody);
    expect(secondModificationDateTime).toBeTruthy();

    expect(secondModificationDateTime).toBe(firstModificationDateTime);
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

  async function findPodcastId(req: APIRequestContext): Promise<string | null> {
    const res = await req.get('/api/podcasts');
    if (res.status() !== 200) return null;
    const body = await res.json();
    const items: any[] = Array.isArray(body)
      ? body
      : body?.items ?? body?.member ?? body?.data ?? [];
    return items[0]?.id ?? null;
  }

  async function createFeaturedItem(
    req: APIRequestContext,
    podcastId: string
  ): Promise<{ id: string } | null> {
    const res = await req.post(FEATURED_BASE, {
      data: {
        title: `Autotest featured delete ${Date.now()}`,
        state: 'published',
        podcastId,
      },
    });
    if (res.status() !== 201) return null;
    return res.json();
  }

  test('DELETE /api/featured/:id – geeft 404 voor onbekend item', async () => {
    const response = await request.delete(`${FEATURED_BASE}/00000000-0000-0000-0000-000000000000`);
    expect(response.status()).toBe(404);
  });

  test('DELETE /api/featured/:id – ongeldig id formaat geeft client error (geen 500)', async () => {
    test.fail(true, 'Bekend backend issue: ongeldige UUID op delete geeft nu 500');
    const response = await request.delete(`${FEATURED_BASE}/not-a-uuid`);
    expect([400, 404, 422]).toContain(response.status());
  });

  test('DELETE /api/uitgelicht/:id – legacy route geeft 404', async () => {
    const response = await request.delete(`${BASE}/00000000-0000-0000-0000-000000000000`);
    expect(response.status()).toBe(404);
  });

  test('DELETE /api/featured/:id – verwijdert bestaand item en GET geeft daarna 404', async () => {
    const podcastId = await findPodcastId(request);
    if (!podcastId) {
      test.skip(true, 'Geen podcasts beschikbaar – lifecycle test overgeslagen');
      return;
    }

    const created = await createFeaturedItem(request, podcastId);
    if (!created) {
      test.skip(true, 'Aanmaken uitgelicht item mislukt – lifecycle test overgeslagen');
      return;
    }

    const deleteRes = await request.delete(`${FEATURED_BASE}/${created.id}`);
    expect([200, 204]).toContain(deleteRes.status());

    const getRes = await request.get(`${FEATURED_BASE}/${created.id}`);
    expect(getRes.status()).toBe(404);
  });

  test('DELETE /api/featured/:id – nogmaals verwijderen geeft 404', async () => {
    const podcastId = await findPodcastId(request);
    if (!podcastId) {
      test.skip(true, 'Geen podcasts beschikbaar – dubbele delete test overgeslagen');
      return;
    }

    const created = await createFeaturedItem(request, podcastId);
    if (!created) {
      test.skip(true, 'Aanmaken uitgelicht item mislukt – dubbele delete test overgeslagen');
      return;
    }

    await request.delete(`${FEATURED_BASE}/${created.id}`);

    const secondDelete = await request.delete(`${FEATURED_BASE}/${created.id}`);
    expect(secondDelete.status()).toBe(404);
  });

  test('DELETE /api/featured/:id – verwijdert gekoppelde collection_featured links', async () => {
    const podcastId = await findPodcastId(request);
    if (!podcastId) {
      test.skip(true, 'Geen podcasts beschikbaar – link cleanup test overgeslagen');
      return;
    }

    const created = await createFeaturedItem(request, podcastId);
    if (!created) {
      test.skip(true, 'Aanmaken uitgelicht item mislukt – link cleanup test overgeslagen');
      return;
    }

    // Maak een collectie aan om aan het uitgelicht item te koppelen
    const collectionRes = await request.post('/api/collections', {
      data: { title: `Autotest collectie ${Date.now()}`, type: 'podcast' },
    });
    if (collectionRes.status() !== 201) {
      test.skip(true, 'Aanmaken collectie mislukt – link cleanup test overgeslagen');
      return;
    }
    const collection = await collectionRes.json();

    // Koppel het uitgelicht item aan de collectie (collection_featured)
    const linkRes = await request.post('/api/collection-featured', {
      data: { collectionId: collection.id, featuredId: created.id },
    });

    if ([404, 405].includes(linkRes.status())) {
      // Koppelendpoint nog niet beschikbaar; controleer alleen dat delete slaagt
      const deleteRes = await request.delete(`${FEATURED_BASE}/${created.id}`);
      expect([200, 204]).toContain(deleteRes.status());
      return;
    }

    expect([200, 201]).toContain(linkRes.status());

    // Verwijder het uitgelicht item – gekoppelde links moeten ook worden opgeruimd
    const deleteRes = await request.delete(`${FEATURED_BASE}/${created.id}`);
    expect([200, 204]).toContain(deleteRes.status());

    // Controleer dat het uitgelicht item weg is
    const getFeatureRes = await request.get(`${FEATURED_BASE}/${created.id}`);
    expect(getFeatureRes.status()).toBe(404);

    // Controleer dat de collectie de link niet meer bevat
    const getCollectionRes = await request.get(`/api/collections/${collection.id}`);
    if (getCollectionRes.status() === 200) {
      const collectionBody = await getCollectionRes.json();
      const linkedFeatured: any[] =
        collectionBody.featured ?? collectionBody.featuredItems ?? collectionBody.uitgelicht ?? [];
      expect(Array.isArray(linkedFeatured)).toBeTruthy();
      const stillLinked = linkedFeatured.some(
        (f: any) => f.id === created.id || f.featuredId === created.id
      );
      expect(stillLinked).toBeFalsy();
    }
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

  test('POST /api/featured/:id/publish – 2x publish wijzigt modificationDateTime niet op 2e call (NPOLCMS-212)', async () => {
    const podcastId = await findFirstPodcastId(request);
    if (!podcastId) {
      test.skip(true, 'Geen podcasts beschikbaar – idempotente publish test overgeslagen');
      return;
    }

    const created = await createPublishedFeaturedItem(request, podcastId, 'Idempotent publish featured');
    if (!created) {
      test.skip(true, 'Aanmaken uitgelicht item mislukt – idempotente publish test overgeslagen');
      return;
    }

    // Zorg voor een voorspelbare startstatus: eerst naar unpublish, daarna publish 2x.
    const prepareUnpublish = await request.post(`${FEATURED_BASE}/${created.id}/unpublish`, { data: {} });
    if ([404, 405].includes(prepareUnpublish.status())) {
      test.skip(true, 'Unpublish endpoint nog niet beschikbaar – test overgeslagen');
      return;
    }
    expect([200, 201, 204]).toContain(prepareUnpublish.status());

    const firstPublish = await request.post(`${FEATURED_BASE}/${created.id}/publish`, { data: {} });
    if ([404, 405].includes(firstPublish.status())) {
      test.skip(true, 'Publish endpoint nog niet beschikbaar – test overgeslagen');
      return;
    }

    expect([200, 201, 204]).toContain(firstPublish.status());

    const getAfterFirstPublish = await request.get(`${FEATURED_BASE}/${created.id}`);
    expect(getAfterFirstPublish.status()).toBe(200);
    const afterFirstPublishBody = await getAfterFirstPublish.json();
    const firstModificationDateTime = readModificationDateTime(afterFirstPublishBody);
    expect(firstModificationDateTime).toBeTruthy();

    await waitBetweenRequests();

    const secondPublish = await request.post(`${FEATURED_BASE}/${created.id}/publish`, { data: {} });
    expect(NPOLCMS_212_NOOP_STATUSES).toContain(secondPublish.status());

    const getAfterSecondPublish = await request.get(`${FEATURED_BASE}/${created.id}`);
    expect(getAfterSecondPublish.status()).toBe(200);
    const afterSecondPublishBody = await getAfterSecondPublish.json();
    const secondModificationDateTime = readModificationDateTime(afterSecondPublishBody);
    expect(secondModificationDateTime).toBeTruthy();

    expect(secondModificationDateTime).toBe(firstModificationDateTime);
  });

  test('POST /api/featured/:id/unpublish – 2x unpublish wijzigt modificationDateTime niet op 2e call (NPOLCMS-212)', async () => {
    const podcastId = await findFirstPodcastId(request);
    if (!podcastId) {
      test.skip(true, 'Geen podcasts beschikbaar – idempotente unpublish test overgeslagen');
      return;
    }

    const created = await createPublishedFeaturedItem(request, podcastId, 'Idempotent unpublish featured');
    if (!created) {
      test.skip(true, 'Aanmaken uitgelicht item mislukt – idempotente unpublish test overgeslagen');
      return;
    }

    const firstUnpublish = await request.post(`${FEATURED_BASE}/${created.id}/unpublish`, { data: {} });
    if ([404, 405].includes(firstUnpublish.status())) {
      test.skip(true, 'Unpublish endpoint nog niet beschikbaar – test overgeslagen');
      return;
    }

    expect([200, 201, 204]).toContain(firstUnpublish.status());

    const getAfterFirstUnpublish = await request.get(`${FEATURED_BASE}/${created.id}`);
    expect(getAfterFirstUnpublish.status()).toBe(200);
    const afterFirstUnpublishBody = await getAfterFirstUnpublish.json();
    const firstModificationDateTime = readModificationDateTime(afterFirstUnpublishBody);
    expect(firstModificationDateTime).toBeTruthy();

    await waitBetweenRequests();

    const secondUnpublish = await request.post(`${FEATURED_BASE}/${created.id}/unpublish`, { data: {} });
    expect(NPOLCMS_212_NOOP_STATUSES).toContain(secondUnpublish.status());

    const getAfterSecondUnpublish = await request.get(`${FEATURED_BASE}/${created.id}`);
    expect(getAfterSecondUnpublish.status()).toBe(200);
    const afterSecondUnpublishBody = await getAfterSecondUnpublish.json();
    const secondModificationDateTime = readModificationDateTime(afterSecondUnpublishBody);
    expect(secondModificationDateTime).toBeTruthy();

    expect(secondModificationDateTime).toBe(firstModificationDateTime);
  });
});

test.describe('Uitgelicht entiteit aanmaken (NPOLCMS-199)', () => {
  let request: APIRequestContext;

  test.beforeEach(async ({ playwright }) => {
    request = await makeRequestContext(playwright);
  });

  test.afterEach(async () => {
    await request.dispose();
  });

  async function findPodcastId(req: APIRequestContext): Promise<string | null> {
    const res = await req.get('/api/podcasts');
    if (res.status() !== 200) return null;
    const body = await res.json();
    const items: any[] = Array.isArray(body)
      ? body
      : body?.items ?? body?.member ?? body?.data ?? [];
    return items[0]?.id ?? null;
  }

  test('POST /api/featured – maakt een uitgelicht item aan met geldige payload', async () => {
    const podcastId = await findPodcastId(request);
    if (!podcastId) {
      test.skip(true, 'Geen podcasts beschikbaar – aanmaaktest overgeslagen');
      return;
    }

    const createRes = await request.post(FEATURED_BASE, {
      data: {
        title: `Autotest featured create ${Date.now()}`,
        state: 'published',
        podcastId,
      },
    });

    if ([404, 405].includes(createRes.status())) {
      test.skip(true, 'Endpoint nog niet beschikbaar – aanmaaktest overgeslagen');
      return;
    }

    expect(createRes.status()).toBe(201);
    const created = await createRes.json();

    expect(created).toHaveProperty('id');
    expect(created).toHaveProperty('title');
    expect(created).toHaveProperty('state');
    const returnedPodcastId = created.podcast_id ?? created.podcastId;
    expect(returnedPodcastId).toBeTruthy();
    expect(created.state).toBe('published');

    const deleteRes = await request.delete(`${FEATURED_BASE}/${created.id}`);
    expect([200, 204]).toContain(deleteRes.status());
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
