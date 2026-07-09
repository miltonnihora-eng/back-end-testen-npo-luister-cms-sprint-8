import { test, expect, APIRequestContext } from '@playwright/test';

type EndpointCase = {
  name: string;
  path: string;
  expectedTypeHints: string[];
};

const ENDPOINTS: EndpointCase[] = [
  {
    name: 'mixed_collection_items',
    path: '/api/mixed_collection_items',
    expectedTypeHints: ['mixed'],
  },
  {
    name: 'podcast_collection_items',
    path: '/api/podcast_collection_items',
    expectedTypeHints: ['podcast'],
  },
  {
    name: 'podcast_episode_collection_items',
    path: '/api/podcast_episode_collection_items',
    expectedTypeHints: ['podcastepisode', 'podcast_episode'],
  },
  {
    name: 'podcast_mixed_collection_items',
    path: '/api/podcast_mixed_collection_items',
    expectedTypeHints: ['podcastmixed', 'podcast_mixed'],
  },
];

const GENERIC_COLLECTION_ITEMS = '/api/collection_items';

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

function makeContextWithToken(playwright: any, token: string): Promise<APIRequestContext> {
  return playwright.request.newContext({
    baseURL: process.env.API_BASE_URL ?? 'http://localhost:8000',
    extraHTTPHeaders: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
  });
}

async function fetchAccessTokenForUser(username: string, password: string): Promise<string> {
  const realmUrl = process.env.KEYCLOAK_REALM_URL || 'https://sso.tst.cms.bijnpo.nl/auth/realms/NPO-CMS-TST';
  const tokenUrl = `${realmUrl}/protocol/openid-connect/token`;
  const clientId = process.env.KEYCLOAK_CLIENT_ID || 'npo-cms';
  const clientSecret = process.env.KEYCLOAK_CLIENT_SECRET;
  const scope = process.env.KEYCLOAK_SCOPE || 'openid profile email';
  const redirectUri = process.env.KEYCLOAK_REDIRECT_URI || `${process.env.API_BASE_URL ?? 'https://tst.luister-cms.api.npox.nl'}/auth/callback`;
  const authUrl =
    process.env.KEYCLOAK_AUTH_URL ||
    `${realmUrl}/protocol/openid-connect/auth?client_id=${encodeURIComponent(clientId)}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&scope=${encodeURIComponent(scope)}&approval_prompt=auto`;

  const requestToken = async (body: URLSearchParams): Promise<string> => {
    if (clientSecret) {
      body.set('client_secret', clientSecret);
    }

    const response = await fetch(tokenUrl, {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    });

    const text = await response.text();
    if (!response.ok) {
      throw new Error(`Token request failed for ${username} with ${response.status}: ${text.slice(0, 300)}`);
    }

    let payload: any = null;
    try {
      payload = JSON.parse(text);
    } catch {
      throw new Error(`Token response for ${username} is not valid JSON.`);
    }

    const token = payload?.access_token ?? payload?.token?.access_token;
    if (typeof token !== 'string' || !token.trim()) {
      throw new Error(`Token response for ${username} did not include access_token.`);
    }

    return token.trim();
  };

  const extractFormAction = (html: string): string | null => {
    const match = html.match(/action="([^"]+login-actions\/authenticate[^"]+)"/i);
    if (!match) {
      return null;
    }
    return match[1].replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  };

  const getCookies = (response: Response): string => {
    const cookieEntries = (response.headers as any).getSetCookie?.() ?? [];
    return cookieEntries.map((cookie: string) => cookie.split(';')[0]).join('; ');
  };

  const fetchAuthorizationCode = async (): Promise<string> => {
    const authResponse = await fetch(authUrl, {
      redirect: 'manual',
      headers: {
        accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
    });

    let authHtml = await authResponse.text();
    let cookieHeader = getCookies(authResponse);

    if (authResponse.status >= 300 && authResponse.status < 400) {
      const location = authResponse.headers.get('location');
      if (location) {
        const nextUrl = location.startsWith('http') ? location : new URL(location, realmUrl).toString();
        const nextResponse = await fetch(nextUrl, {
          redirect: 'manual',
          headers: {
            accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            ...(cookieHeader ? { cookie: cookieHeader } : {}),
          },
        });
        authHtml = await nextResponse.text();
        const nextCookies = getCookies(nextResponse);
        cookieHeader = [cookieHeader, nextCookies].filter(Boolean).join('; ');
      }
    }

    const formAction = extractFormAction(authHtml);
    if (!formAction) {
      throw new Error(`Could not find login form action for ${username}.`);
    }

    const loginResponse = await fetch(formAction, {
      method: 'POST',
      redirect: 'manual',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        ...(cookieHeader ? { cookie: cookieHeader } : {}),
      },
      body: new URLSearchParams({ username, password }).toString(),
    });

    const location = loginResponse.headers.get('location');
    if (!location) {
      throw new Error(`Login flow for ${username} did not return redirect location.`);
    }

    const callbackUrl = location.startsWith('http') ? location : new URL(location, realmUrl).toString();
    const code = new URL(callbackUrl).searchParams.get('code');
    if (!code) {
      throw new Error(`Authorization code not found in callback redirect for ${username}.`);
    }

    return code;
  };

  try {
    return await requestToken(
      new URLSearchParams({
        grant_type: 'password',
        client_id: clientId,
        username,
        password,
        scope,
      })
    );
  } catch (error: any) {
    const message = String(error?.message ?? error);
    if (!message.includes('unauthorized_client')) {
      throw error;
    }

    const code = await fetchAuthorizationCode();
    return requestToken(
      new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: clientId,
        code,
        redirect_uri: redirectUri,
        scope,
      })
    );
  }
}

function withQuery(path: string, pairs: Array<[string, string]>): string {
  const params = new URLSearchParams();
  for (const [key, value] of pairs) {
    params.append(key, value);
  }
  return `${path}?${params.toString()}`;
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
  if (Array.isArray(body?.['hydra:member'])) {
    return body['hydra:member'];
  }
  return [];
}

function readId(entity: any): string | null {
  const id = entity?.id;
  return typeof id === 'string' && id.trim() ? id.trim() : null;
}

function collectionTotal(body: any, fallbackLength: number): number {
  if (typeof body?.totalItems === 'number') {
    return body.totalItems;
  }
  if (typeof body?.['hydra:totalItems'] === 'number') {
    return body['hydra:totalItems'];
  }
  if (typeof body?.total === 'number') {
    return body.total;
  }
  return fallbackLength;
}

function readType(entity: any): string {
  const candidates = [
    entity?.type,
    entity?.itemType,
    entity?.collectionItemType,
    entity?.['@type'],
    entity?.kind,
  ];

  const found = candidates.find((value) => typeof value === 'string' && value.trim());
  return typeof found === 'string' ? found.toLowerCase() : '';
}

function readTitle(entity: any): string {
  return typeof entity?.title === 'string' ? entity.title : '';
}

function readCollectionId(entity: any): string | null {
  if (typeof entity?.collectionId === 'string' && entity.collectionId.trim()) {
    return entity.collectionId.trim();
  }
  if (typeof entity?.collection_id === 'string' && entity.collection_id.trim()) {
    return entity.collection_id.trim();
  }
  return null;
}

function readPublicationBegin(entity: any): string | null {
  const candidates = [
    entity?.publicationBegin,
    entity?.publication_begin,
    entity?.publicationStart,
    entity?.publishedAt,
  ];
  const found = candidates.find((value) => typeof value === 'string' && value.trim());
  return typeof found === 'string' ? found : null;
}

function readPublicationEnd(entity: any): string | null {
  const candidates = [
    entity?.publicationEnd,
    entity?.publication_end,
  ];
  const found = candidates.find((value) => typeof value === 'string' && value.trim());
  return typeof found === 'string' ? found : null;
}

function parseDate(value: string): number | null {
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

function isSortedAsc(values: string[]): boolean {
  for (let index = 1; index < values.length; index += 1) {
    if (values[index - 1].localeCompare(values[index]) > 0) {
      return false;
    }
  }
  return true;
}

async function loadCollectionItems(request: APIRequestContext): Promise<any[]> {
  const response = await request.get(withQuery(GENERIC_COLLECTION_ITEMS, [['itemsPerPage', '150']]));
  if (response.status() !== 200) {
    return [];
  }
  const body = await response.json();
  return collectionItems(body);
}

function buildGenericMap(items: any[]): Map<string, any> {
  const map = new Map<string, any>();
  for (const item of items) {
    const id = readId(item);
    if (id) {
      map.set(id, item);
    }
  }
  return map;
}

test.describe('NPOLCMS-274 collection item endpoints', () => {
  let request: APIRequestContext;
  let seedItems: any[];
  let genericById: Map<string, any>;

  test.beforeEach(async ({ playwright }) => {
    request = await makeRequestContext(playwright);
    seedItems = await loadCollectionItems(request);
    genericById = buildGenericMap(seedItems);
  });

  test.afterEach(async () => {
    await request.dispose();
  });

  for (const endpoint of ENDPOINTS) {
    test(`GET ${endpoint.path} is routable`, async () => {
      const response = await request.get(endpoint.path);
      expect(response.status()).toBe(200);

      const body = await response.json();
      const items = collectionItems(body);
      expect(Array.isArray(items)).toBeTruthy();

      const itemTypes = items.map(readType).filter((value) => value.length > 0);
      if (itemTypes.length > 0) {
        expect(itemTypes.every((type) => endpoint.expectedTypeHints.some((hint) => type.includes(hint)))).toBeTruthy();
      }
    });

    test(`GET ${endpoint.path} enforces auth`, async ({ playwright }) => {

      const secondaryUsername = process.env.LUISTERZCURATOR_USERNAME ?? 'luister.zcurator';
      const secondaryPassword =
        process.env.LUISTERZCURATOR_PASSWORD ??
        process.env.TEST_PASSWORD ??
        process.env.KEYCLOAK_PASSWORD ??
        '';
      expect(secondaryPassword, 'Missing password for secondary role user (zcurator).').toBeTruthy();

      const noRoleToken = await fetchAccessTokenForUser(secondaryUsername, secondaryPassword);

      const unauthenticated = await makeUnauthenticatedContext(playwright);
      const unauthorizedRoleContext = await makeContextWithToken(playwright, noRoleToken!);

      try {
        const withoutToken = await unauthenticated.get(endpoint.path);
        const withoutRequiredRole = await unauthorizedRoleContext.get(endpoint.path);

        // Ticket AC states 403 for missing role.
        expect(withoutToken.status()).toBe(403);
        expect(withoutRequiredRole.status()).toBe(403);
      } finally {
        await unauthenticated.dispose();
        await unauthorizedRoleContext.dispose();
      }
    });

    test(`GET ${endpoint.path} supports filters sort/search/collectionId/publication`, async () => {
      const baselineResponse = await request.get(withQuery(endpoint.path, [['itemsPerPage', '30']]));
      expect(baselineResponse.status()).toBe(200);
      const baselineBody = await baselineResponse.json();
      const baselineItems = collectionItems(baselineBody);

      if (baselineItems.length === 0) {
        test.skip(true, `No data available for ${endpoint.name}`);
      }

      const first = baselineItems[0];
      const title = readTitle(first);
      const searchToken = title.split(/\s+/).find((part) => part.trim().length >= 3) ?? title;
      const collectionId = readCollectionId(first);
      const publicationBegin = readPublicationBegin(first);
      const publicationEnd = readPublicationEnd(first);

      const query: Array<[string, string]> = [
        ['itemsPerPage', '30'],
        ['sort[title]', 'asc'],
      ];
      if (searchToken) {
        query.push(['search[title]', searchToken]);
      }
      if (collectionId) {
        query.push(['collectionId', collectionId]);
      }
      if (publicationBegin) {
        query.push(['publicationBegin[gte]', publicationBegin]);
      }
      if (publicationEnd) {
        query.push(['publicationEnd[lte]', publicationEnd]);
      }

      const response = await request.get(withQuery(endpoint.path, query));
      expect(response.status()).toBe(200);

      const body = await response.json();
      const items = collectionItems(body);

      if (searchToken) {
        const needle = searchToken.toLowerCase();
        expect(items.every((item) => readTitle(item).toLowerCase().includes(needle))).toBeTruthy();
      }
      if (collectionId) {
        expect(items.every((item) => readCollectionId(item) === collectionId)).toBeTruthy();
      }
      if (publicationBegin) {
        const floor = parseDate(publicationBegin);
        if (floor !== null) {
          expect(
            items.every((item) => {
              const value = readPublicationBegin(item);
              if (!value) return true;
              const parsed = parseDate(value);
              return parsed === null || parsed >= floor;
            })
          ).toBeTruthy();
        }
      }
      if (publicationEnd) {
        const ceiling = parseDate(publicationEnd);
        if (ceiling !== null) {
          expect(
            items.every((item) => {
              const value = readPublicationEnd(item);
              if (!value) return true;
              const parsed = parseDate(value);
              return parsed === null || parsed <= ceiling;
            })
          ).toBeTruthy();
        }
      }

      const titles = items.map(readTitle).filter((v) => v.length > 0).map((v) => v.toLowerCase());
      if (titles.length > 1) {
        expect(isSortedAsc(titles)).toBeTruthy();
      }
    });

    test(`GET ${endpoint.path} returns type-specific fields beyond generic endpoint`, async () => {
      const response = await request.get(withQuery(endpoint.path, [['itemsPerPage', '30']]));
      expect(response.status()).toBe(200);

      const body = await response.json();
      const items = collectionItems(body);
      if (items.length === 0) {
        test.skip(true, `No data available for ${endpoint.name}`);
      }

      const candidate = items.find((item) => {
        const id = readId(item);
        return !!id && genericById.has(id);
      });
      if (!candidate) {
        test.skip(true, `No overlapping id found with generic endpoint for ${endpoint.name}`);
      }

      const generic = genericById.get(readId(candidate)!);
      const specificKeys = Object.keys(candidate);
      const genericKeys = new Set(Object.keys(generic ?? {}));
      const additionalKeys = specificKeys.filter((key) => !genericKeys.has(key));
      expect(additionalKeys.length).toBeGreaterThan(0);
    });

    test(`GET ${endpoint.path} pagination default/custom/cap and one-call retrieval`, async () => {
      const defaultResponse = await request.get(endpoint.path);
      const customResponse = await request.get(withQuery(endpoint.path, [['itemsPerPage', '10']]));
      const cappedResponse = await request.get(withQuery(endpoint.path, [['itemsPerPage', '200']]));

      expect(defaultResponse.status()).toBe(200);
      expect(customResponse.status()).toBe(200);
      expect(cappedResponse.status()).toBe(200);

      const defaultBody = await defaultResponse.json();
      const customBody = await customResponse.json();
      const cappedBody = await cappedResponse.json();

      const defaultItems = collectionItems(defaultBody);
      const customItems = collectionItems(customBody);
      const cappedItems = collectionItems(cappedBody);
      const total = collectionTotal(customBody, customItems.length);

      expect(defaultItems.length).toBeLessThanOrEqual(30);
      expect(cappedItems.length).toBeLessThanOrEqual(150);
      expect(customItems.length).toBeLessThanOrEqual(10);
      if (total >= 10) {
        expect(customItems.length).toBe(10);
      }
    });
  }

  test('GET /api/collection_items pagination is client-customizable and capped', async () => {
    const defaultResponse = await request.get(GENERIC_COLLECTION_ITEMS);
    const onePerPageResponse = await request.get(withQuery(GENERIC_COLLECTION_ITEMS, [['itemsPerPage', '1']]));
    const cappedResponse = await request.get(withQuery(GENERIC_COLLECTION_ITEMS, [['itemsPerPage', '200']]));

    expect(defaultResponse.status()).toBe(200);
    expect(onePerPageResponse.status()).toBe(200);
    expect(cappedResponse.status()).toBe(200);

    const defaultBody = await defaultResponse.json();
    const onePerPageBody = await onePerPageResponse.json();
    const cappedBody = await cappedResponse.json();

    const defaultItems = collectionItems(defaultBody);
    const onePerPageItems = collectionItems(onePerPageBody);
    const cappedItems = collectionItems(cappedBody);
    const defaultTotal = collectionTotal(defaultBody, defaultItems.length);

    expect(defaultItems.length).toBeLessThanOrEqual(30);
    expect(cappedItems.length).toBeLessThanOrEqual(150);
    if (defaultTotal > 0) {
      expect(onePerPageItems.length).toBeLessThanOrEqual(1);
    }
  });
});
