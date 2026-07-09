import { test, expect, APIRequestContext, APIResponse } from '@playwright/test';
import { GENERATED_ENDPOINT_INVENTORY } from './generated-endpoint-inventory';

type EndpointCase = {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
};

const ZERO_UUID = '00000000-0000-0000-0000-000000000000';

const REQUEST_PAYLOADS: Record<string, Record<string, unknown>> = {
  'PATCH /api/podcasts/{id}': { publicationStatus: 'published' },
  'POST /api/block/{id}/depublish': {},
  'POST /api/block/{id}/publish': {},
  'POST /api/collection': { title: 'Open endpoint scan collection', type: 'podcast' },
  'POST /api/collection-block': { type: 'placeholder' },
  'POST /api/collection-block/{id}/replace-collection': { collectionId: ZERO_UUID },
  'POST /api/collection-featured': { collectionId: ZERO_UUID, featuredId: ZERO_UUID },
  'POST /api/collections/{id}/configure-collection-item-positions': { orderedCollectionItemIds: [] },
  'POST /api/featured': { type: 'podcast', itemId: ZERO_UUID },
  'POST /api/featured/{id}/publish': {},
  'POST /api/featured/{id}/unpublish': {},
  'POST /api/hero-block': { title: 'Open endpoint scan hero' },
  'POST /api/information-block': { title: 'Open endpoint scan info' },
  'POST /api/placeholder-block': { type: 'placeholder' },
  'PUT /api/featured/{id}': { title: 'Open endpoint scan featured update' },
  'PUT /api/placeholder-block/{id}': { title: 'Open endpoint scan placeholder update' },
  'PUT /api/uitgelicht/{id}': { title: 'Open endpoint scan uitgelicht update' },
};

const ENDPOINTS: EndpointCase[] = GENERATED_ENDPOINT_INVENTORY;

function makeUnauthenticatedContext(playwright: any): Promise<APIRequestContext> {
  return playwright.request.newContext({
    baseURL: process.env.API_BASE_URL ?? 'http://localhost:8000',
    extraHTTPHeaders: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
  });
}

function resolvePath(path: string): string {
  return path
    .replaceAll('{uuid}', ZERO_UUID)
    .replaceAll('{id}', ZERO_UUID)
    .replaceAll('{numericId}', '1');
}

async function callEndpoint(request: APIRequestContext, endpoint: EndpointCase): Promise<APIResponse> {
  const path = resolvePath(endpoint.path);
  const key = `${endpoint.method} ${endpoint.path}`;
  const payload = REQUEST_PAYLOADS[key] ?? {};

  switch (endpoint.method) {
    case 'GET':
      return request.get(path);
    case 'POST':
      return request.post(path, { data: payload });
    case 'PUT':
      return request.put(path, { data: payload });
    case 'PATCH':
      return request.patch(path, { data: payload });
    case 'DELETE':
      return request.delete(path);
  }
}

function parseAllowlist(): Set<string> {
  const raw = process.env.OPEN_ENDPOINT_ALLOWLIST ?? '';
  return new Set(
    raw
      .split(',')
      .map((entry) => entry.trim())
      .filter(Boolean)
  );
}

test.describe('Open endpoints audit (unauthenticated)', () => {
  let request: APIRequestContext;

  test.beforeEach(async ({ playwright }) => {
    request = await makeUnauthenticatedContext(playwright);
  });

  test.afterEach(async () => {
    await request.dispose();
  });

  test('detecteert backend API endpoints die zonder login publiek bereikbaar zijn', async () => {
    const allowlist = parseAllowlist();
    const openEndpoints: string[] = [];

    for (const endpoint of ENDPOINTS) {
      const response = await callEndpoint(request, endpoint);
      const status = response.status();
      const id = `${endpoint.method} ${endpoint.path}`;

      if (status >= 200 && status < 400 && !allowlist.has(id)) {
        openEndpoints.push(`${id} -> ${status}`);
      }
    }

    expect(
      openEndpoints,
      `Open endpoints gevonden zonder auth. Als dit gewenst is, zet ze in OPEN_ENDPOINT_ALLOWLIST: ${openEndpoints.join(', ')}`
    ).toEqual([]);
  });
});
