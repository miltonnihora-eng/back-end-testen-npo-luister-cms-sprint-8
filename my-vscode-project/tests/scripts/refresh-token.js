const fs = require('fs');
const path = require('path');

const BASE_URL = process.env.API_BASE_URL || 'https://tst.luister-cms.api.npox.nl';
const REALM_URL = process.env.KEYCLOAK_REALM_URL || 'https://sso.tst.cms.bijnpo.nl/auth/realms/NPO-CMS-TST';
const CLIENT_ID = process.env.KEYCLOAK_CLIENT_ID || 'npo-cms';
const USERNAME = process.env.KEYCLOAK_USERNAME;
const PASSWORD = process.env.KEYCLOAK_PASSWORD;
const REDIRECT_URI = process.env.KEYCLOAK_REDIRECT_URI || `${BASE_URL}/auth/callback`;
const ENV_PATH = path.resolve(process.cwd(), '.env');

function requireValue(name, value) {
  if (!value) {
    throw new Error(`Missing required env var: ${name}`);
  }
}

function updateEnvToken(token) {
  const envRaw = fs.readFileSync(ENV_PATH, 'utf8');
  const tokenLine = `API_TOKEN=${token}`;
  if (/^API_TOKEN=.*$/m.test(envRaw)) {
    fs.writeFileSync(ENV_PATH, envRaw.replace(/^API_TOKEN=.*$/m, tokenLine));
  } else {
    const suffix = envRaw.endsWith('\n') ? '' : '\n';
    fs.writeFileSync(ENV_PATH, `${envRaw}${suffix}${tokenLine}\n`);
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

function extractAccessToken(jsonText) {
  const payload = JSON.parse(jsonText);
  return payload?.token?.access_token || payload?.access_token || null;
}

async function main() {
  requireValue('KEYCLOAK_USERNAME', USERNAME);
  requireValue('KEYCLOAK_PASSWORD', PASSWORD);

  const authUrl = `${REALM_URL}/protocol/openid-connect/auth?client_id=${encodeURIComponent(CLIENT_ID)}&redirect_uri=${encodeURIComponent(REDIRECT_URI)}&response_type=code&scope=openid`;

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

  const accessToken = extractAccessToken(callbackText);
  if (!accessToken) {
    throw new Error('No access_token found in callback response');
  }

  updateEnvToken(accessToken);
  console.log('Refreshed API_TOKEN in .env');
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
