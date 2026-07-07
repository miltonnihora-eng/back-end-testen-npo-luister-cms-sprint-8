const fs = require('fs');
const path = require('path');

const BASE_URL = process.env.API_BASE_URL || 'https://tst.luister-cms.api.npox.nl';
const REALM_URL = process.env.KEYCLOAK_REALM_URL || 'https://sso.tst.cms.bijnpo.nl/auth/realms/NPO-CMS-TST';
const CLIENT_ID = process.env.KEYCLOAK_CLIENT_ID || 'npo-cms';
const CLIENT_SECRET = process.env.KEYCLOAK_CLIENT_SECRET;
const KEYCLOAK_SCOPE = process.env.KEYCLOAK_SCOPE || 'openid profile email';
const KEYCLOAK_AUDIENCE = process.env.KEYCLOAK_AUDIENCE;
const KEYCLOAK_RESOURCE = process.env.KEYCLOAK_RESOURCE;
const KEYCLOAK_AUTH_URL = process.env.KEYCLOAK_AUTH_URL;
const KEYCLOAK_REFRESH_TOKEN = process.env.KEYCLOAK_REFRESH_TOKEN;
const USERNAME = process.env.KEYCLOAK_USERNAME;
const PASSWORD = process.env.KEYCLOAK_PASSWORD;
const REDIRECT_URI = process.env.KEYCLOAK_REDIRECT_URI || `${BASE_URL}/auth/callback`;
const TOKEN_URL = `${REALM_URL}/protocol/openid-connect/token`;
const ENV_PATH = path.resolve(process.cwd(), '.env');

function requireValue(name, value) {
  if (!value) {
    throw new Error(`Missing required env var: ${name}`);
  }
}

function upsertEnvValue(name, value) {
  if (typeof value !== 'string' || !value.trim()) {
    return;
  }

  const envRaw = fs.readFileSync(ENV_PATH, 'utf8');
  const envLine = `${name}=${value}`;
  const keyRegex = new RegExp(`^${name}=.*$`, 'm');

  if (keyRegex.test(envRaw)) {
    fs.writeFileSync(ENV_PATH, envRaw.replace(keyRegex, envLine));
  } else {
    const suffix = envRaw.endsWith('\n') ? '' : '\n';
    fs.writeFileSync(ENV_PATH, `${envRaw}${suffix}${envLine}\n`);
  }
}

function htmlDecode(value) {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

async function fetchText(url, options = {}) {
  const response = await fetch(url, options);
  const text = await response.text();
  return { response, text };
}

function extractFormAction(html) {
  const match = html.match(/action="([^"]+login-actions\/authenticate[^"]+)"/i);
  return match ? htmlDecode(match[1]) : null;
}

function parseJsonSafely(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function summarizeResponseBody(text) {
  const parsed = parseJsonSafely(text);
  if (!parsed) {
    return text.slice(0, 400);
  }

  const summary = {
    error: parsed.error,
    error_description: parsed.error_description,
    message: parsed.message,
  };

  return JSON.stringify(summary);
}

function extractTokensFromPayload(payload) {
  if (!payload || typeof payload !== 'object') {
    return null;
  }

  const accessToken = payload.access_token || payload.token?.access_token || null;
  const refreshToken = payload.refresh_token || payload.token?.refresh_token || null;

  if (!accessToken) {
    return null;
  }

  return {
    accessToken,
    refreshToken,
  };
}

function applyTokenEndpointOptionalParameters(body) {
  if (CLIENT_SECRET) {
    body.set('client_secret', CLIENT_SECRET);
  }
  if (KEYCLOAK_AUDIENCE) {
    body.set('audience', KEYCLOAK_AUDIENCE);
  }
  if (KEYCLOAK_RESOURCE) {
    body.set('resource', KEYCLOAK_RESOURCE);
  }
}

async function requestTokenFromKeycloak(body) {
  applyTokenEndpointOptionalParameters(body);

  const tokenResponse = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/x-www-form-urlencoded',
    },
    body: body.toString(),
  });

  const tokenText = await tokenResponse.text();
  if (!tokenResponse.ok) {
    throw new Error(
      `Token endpoint failed with status ${tokenResponse.status}: ${summarizeResponseBody(tokenText)}`
    );
  }

  const parsed = parseJsonSafely(tokenText);
  const tokens = extractTokensFromPayload(parsed);
  if (!tokens?.accessToken) {
    throw new Error('Token endpoint response did not include access_token');
  }

  return tokens;
}

async function fetchTokensFromPasswordGrant() {
  const body = new URLSearchParams({
    grant_type: 'password',
    client_id: CLIENT_ID,
    username: USERNAME,
    password: PASSWORD,
    scope: KEYCLOAK_SCOPE,
  });

  return requestTokenFromKeycloak(body);
}

async function fetchTokensFromRefreshGrant(refreshToken) {
  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    client_id: CLIENT_ID,
    refresh_token: refreshToken,
    scope: KEYCLOAK_SCOPE,
  });

  return requestTokenFromKeycloak(body);
}

async function fetchTokensFromAuthorizationCodeGrant(code) {
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    client_id: CLIENT_ID,
    code,
    redirect_uri: REDIRECT_URI,
    scope: KEYCLOAK_SCOPE,
  });

  return requestTokenFromKeycloak(body);
}

async function authenticateAndGetCallbackUrl() {
  requireValue('KEYCLOAK_USERNAME', USERNAME);
  requireValue('KEYCLOAK_PASSWORD', PASSWORD);

  const authUrl =
    KEYCLOAK_AUTH_URL ||
    `${REALM_URL}/protocol/openid-connect/auth?client_id=${encodeURIComponent(CLIENT_ID)}&redirect_uri=${encodeURIComponent(REDIRECT_URI)}&response_type=code&scope=${encodeURIComponent(KEYCLOAK_SCOPE)}&approval_prompt=auto`;

  const loginPage = await fetchText(authUrl, {
    redirect: 'manual',
    headers: {
      accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    },
  });

  let pageHtml = loginPage.text;
  let setCookie = loginPage.response.headers.getSetCookie?.() || [];
  let cookieHeader = setCookie.map((cookie) => cookie.split(';')[0]).join('; ');

  if (loginPage.response.status >= 300 && loginPage.response.status < 400) {
    const location = loginPage.response.headers.get('location');
    if (!location) {
      throw new Error('Missing login redirect location');
    }
    const nextUrl = location.startsWith('http') ? location : new URL(location, REALM_URL).toString();
    const nextPage = await fetchText(nextUrl, {
      redirect: 'manual',
      headers: {
        accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        cookie: cookieHeader,
      },
    });
    pageHtml = nextPage.text;
    const nextCookies = nextPage.response.headers.getSetCookie?.() || [];
    if (nextCookies.length) {
      cookieHeader = [cookieHeader, ...nextCookies.map((cookie) => cookie.split(';')[0])]
        .filter(Boolean)
        .join('; ');
    }
  }

  const formAction = extractFormAction(pageHtml);
  if (!formAction) {
    throw new Error('Could not find login form action');
  }

  const formUrl = formAction.startsWith('http')
    ? formAction
    : new URL(formAction, REALM_URL).toString();

  const body = new URLSearchParams({
    username: USERNAME,
    password: PASSWORD,
  });

  const loginSubmit = await fetch(formUrl, {
    method: 'POST',
    redirect: 'manual',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      cookie: cookieHeader,
    },
    body: body.toString(),
  });

  if (loginSubmit.status < 300 || loginSubmit.status >= 400) {
    throw new Error(`Login submit failed with status ${loginSubmit.status}`);
  }

  const callbackUrl = loginSubmit.headers.get('location');
  if (!callbackUrl) {
    throw new Error('Missing callback redirect after login submit');
  }

  return callbackUrl;
}

async function fetchTokensFromBrowserFlow() {
  const callbackUrl = await authenticateAndGetCallbackUrl();

  let callbackCode = null;
  try {
    const callbackUrlObj = new URL(callbackUrl);
    callbackCode = callbackUrlObj.searchParams.get('code');
  } catch {
    callbackCode = null;
  }

  if (callbackCode) {
    try {
      const tokens = await fetchTokensFromAuthorizationCodeGrant(callbackCode);
      console.log('Obtained access token via authorization_code exchange');
      return tokens;
    } catch (authCodeError) {
      console.warn(`authorization_code exchange failed (${authCodeError.message}). Falling back to callback response.`);
    }
  }

  const callbackResponse = await fetch(callbackUrl, {
    redirect: 'manual',
    headers: {
      accept: 'application/json',
    },
  });

  const callbackText = await callbackResponse.text();
  if (!callbackResponse.ok) {
    throw new Error(`Callback failed with status ${callbackResponse.status}: ${callbackText.slice(0, 400)}`);
  }

  const payload = parseJsonSafely(callbackText);
  const tokens = extractTokensFromPayload(payload);
  if (!tokens?.accessToken) {
    throw new Error('No access_token found in callback response');
  }

  console.log('Obtained access token via browser callback response');
  return tokens;
}

async function main() {
  let tokens = null;

  if (KEYCLOAK_REFRESH_TOKEN) {
    try {
      tokens = await fetchTokensFromRefreshGrant(KEYCLOAK_REFRESH_TOKEN);
      console.log('Obtained access token via refresh_token grant');
    } catch (refreshError) {
      console.warn(`refresh_token grant failed (${refreshError.message}). Continuing with fallback flows.`);
    }
  }

  if (!tokens) {
    try {
      requireValue('KEYCLOAK_USERNAME', USERNAME);
      requireValue('KEYCLOAK_PASSWORD', PASSWORD);
      tokens = await fetchTokensFromPasswordGrant();
      console.log('Obtained access token via password grant');
    } catch (passwordGrantError) {
      console.warn(`Password grant failed (${passwordGrantError.message}). Falling back to browser login flow.`);
      tokens = await fetchTokensFromBrowserFlow();
    }
  }

  upsertEnvValue('API_TOKEN', tokens.accessToken);
  if (tokens.refreshToken) {
    upsertEnvValue('KEYCLOAK_REFRESH_TOKEN', tokens.refreshToken);
  }

  console.log('Refreshed API_TOKEN in .env');
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
