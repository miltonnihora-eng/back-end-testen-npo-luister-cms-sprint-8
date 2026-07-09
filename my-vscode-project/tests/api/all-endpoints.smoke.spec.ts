import { test, expect, APIRequestContext, APIResponse } from '@playwright/test';
import { GENERATED_ENDPOINT_INVENTORY } from './generated-endpoint-inventory';

type EndpointCase = {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  data?: Record<string, unknown>;
};

const ZERO_UUID = '00000000-0000-0000-0000-000000000000';

const REQUEST_PAYLOADS: Record<string, Record<string, unknown>> = {
  'PATCH /api/podcasts/{id}': { publicationStatus: 'published' },
  'POST /api/block/{id}/depublish': {},
  'POST /api/block/{id}/publish': {},
  'POST /api/collection': { title: 'Smoke collection', type: 'podcast' },
  'POST /api/collection-block': { type: 'placeholder' },
  'POST /api/collection-block/{id}/replace-collection': { collectionId: ZERO_UUID },
  'POST /api/collection-featured': { collectionId: ZERO_UUID, featuredId: ZERO_UUID },
  'POST /api/collections/{id}/configure-collection-item-positions': { orderedCollectionItemIds: [] },
  'POST /api/featured': { type: 'podcast', itemId: ZERO_UUID },
  'POST /api/featured/{id}/publish': {},
  'POST /api/featured/{id}/unpublish': {},
  'POST /api/hero-block': { title: 'Smoke hero block' },
  'POST /api/information-block': { title: 'Smoke info block' },
  'POST /api/placeholder-block': { type: 'placeholder' },
  'PUT /api/featured/{id}': { title: 'Smoke featured update' },
  'PUT /api/placeholder-block/{id}': { title: 'smoke' },
  'PUT /api/uitgelicht/{id}': { title: 'Smoke uitgelicht update' },
};

const ENDPOINTS: EndpointCase[] = GENERATED_ENDPOINT_INVENTORY.map((endpoint) => {
  const key = `${endpoint.method} ${endpoint.path}`;
  return {
    ...endpoint,
    data: REQUEST_PAYLOADS[key],
  };
});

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

function resolvePath(path: string): string {
  return path
    .replaceAll('{uuid}', ZERO_UUID)
    .replaceAll('{id}', ZERO_UUID)
    .replaceAll('{numericId}', '1');
}

async function callEndpoint(request: APIRequestContext, endpoint: EndpointCase): Promise<APIResponse> {
  const path = resolvePath(endpoint.path);

  switch (endpoint.method) {
    case 'GET':
      return request.get(path);
    case 'POST':
      return request.post(path, { data: endpoint.data ?? {} });
    case 'PUT':
      return request.put(path, { data: endpoint.data ?? {} });
    case 'PATCH':
      return request.patch(path, { data: endpoint.data ?? {} });
    case 'DELETE':
      return request.delete(path);
  }
}

test.describe('Endpoint smoke sweep', () => {
  let request: APIRequestContext;

  test.beforeEach(async ({ playwright }) => {
    request = await makeRequestContext(playwright);
  });

  test.afterEach(async () => {
    await request.dispose();
  });

  test('loopt alle bekende API endpoints na en detecteert 5xx fouten', async () => {
    for (const endpoint of ENDPOINTS) {
      const response = await callEndpoint(request, endpoint);
      const status = response.status();

      expect.soft(
        status,
        `${endpoint.method} ${resolvePath(endpoint.path)} returned ${status} (expected non-5xx)`
      ).toBeLessThan(500);
    }
  });
});
