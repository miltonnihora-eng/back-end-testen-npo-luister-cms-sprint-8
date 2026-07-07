import { test, expect, APIRequestContext } from '@playwright/test';

/**
 * Sprint 8 – NPOLCMS-224 – Uitgelicht Api Delete
 *
 * DELETE /api/featured/{id}
 * - Verwijdert het uitgelicht item
 * - Ruimt gekoppelde collection_featured links op (geen cascade via DB, maar via code)
 */

const FEATURED_BASE = '/api/featured';

function resolveApiAccessToken(rawToken: string | undefined): string | undefined {
  if (!rawToken) return undefined;
  const token = rawToken.trim();
  if (!token) return undefined;

  if (token.startsWith('Bearer ')) return token.slice(7).trim();

  if (token.startsWith('{')) {
    try {
      const parsed = JSON.parse(token) as {
        access_token?: unknown;
        token?: { access_token?: unknown };
      };
      const nested = parsed.token?.access_token ?? parsed.access_token;
      if (typeof nested === 'string' && nested.trim()) return nested.trim();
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
      title: `Sprint8 autotest featured ${Date.now()}`,
      state: 'published',
      podcastId,
    },
  });
  if (res.status() !== 201) return null;
  return res.json();
}

test.describe('Sprint 8 API – Uitgelicht Delete (NPOLCMS-224)', () => {
  let request: APIRequestContext;

  test.beforeEach(async ({ playwright }) => {
    request = await makeRequestContext(playwright);
  });

  test.afterEach(async () => {
    await request.dispose();
  });

  test('DELETE /api/featured/:id – geeft 404 voor onbekend GUID', async () => {
    const response = await request.delete(`${FEATURED_BASE}/00000000-0000-0000-0000-000000000000`);
    expect(response.status()).toBe(404);
  });

  test('DELETE /api/featured/:id – verwijdert bestaand uitgelicht item (volledig lifecycle)', async () => {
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

    // Verwijder het item
    const deleteRes = await request.delete(`${FEATURED_BASE}/${created.id}`);
    expect([200, 204]).toContain(deleteRes.status());

    // Item moet daarna niet meer opvraagbaar zijn
    const getRes = await request.get(`${FEATURED_BASE}/${created.id}`);
    expect(getRes.status()).toBe(404);
  });

  test('DELETE /api/featured/:id – nogmaals verwijderen geeft 404 (idempotentie)', async () => {
    const podcastId = await findPodcastId(request);
    if (!podcastId) {
      test.skip(true, 'Geen podcasts beschikbaar – idempotentie test overgeslagen');
      return;
    }

    const created = await createFeaturedItem(request, podcastId);
    if (!created) {
      test.skip(true, 'Aanmaken uitgelicht item mislukt – idempotentie test overgeslagen');
      return;
    }

    await request.delete(`${FEATURED_BASE}/${created.id}`);

    const secondDelete = await request.delete(`${FEATURED_BASE}/${created.id}`);
    expect(secondDelete.status()).toBe(404);
  });

  test('DELETE /api/featured/:id – collection_featured links worden opgeruimd bij verwijdering', async () => {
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

    // Maak een collectie en koppel het uitgelicht item eraan
    const collectionRes = await request.post('/api/collection', {
      data: { title: `Sprint8 collectie ${Date.now()}`, type: 'podcast' },
    });
    if (collectionRes.status() !== 201) {
      test.skip(true, 'Aanmaken collectie mislukt – link cleanup test overgeslagen');
      return;
    }
    const collection = await collectionRes.json();

    // POST /api/collection-featured koppelt featured aan collection (collection_featured tabel)
    const linkRes = await request.post('/api/collection-featured', {
      data: { collectionId: collection.id, featuredId: created.id },
    });

    if ([404, 405].includes(linkRes.status())) {
      // Koppelendpoint nog niet beschikbaar; minimale verificatie
      const deleteRes = await request.delete(`${FEATURED_BASE}/${created.id}`);
      expect([200, 204]).toContain(deleteRes.status());
      return;
    }

    expect([200, 201]).toContain(linkRes.status());

    // Verwijder het uitgelicht item – backend moet collection_featured link via code opruimen
    const deleteRes = await request.delete(`${FEATURED_BASE}/${created.id}`);
    expect([200, 204]).toContain(deleteRes.status());

    // Uitgelicht item moet weg zijn
    const getFeatureRes = await request.get(`${FEATURED_BASE}/${created.id}`);
    expect(getFeatureRes.status()).toBe(404);

    // Collectie mag de link niet meer bevatten
    const getCollectionRes = await request.get(`/api/collections/${collection.id}`);
    if (getCollectionRes.status() === 200) {
      const body = await getCollectionRes.json();
      const linkedFeatured: any[] =
        body.featured ?? body.featuredItems ?? body.uitgelicht ?? [];
      expect(Array.isArray(linkedFeatured)).toBeTruthy();
      const stillLinked = linkedFeatured.some(
        (f: any) => f.id === created.id || f.featuredId === created.id
      );
      expect(stillLinked).toBeFalsy();
    }
  });
});
