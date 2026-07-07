import { defineConfig } from '@playwright/test';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.resolve(__dirname, '.env') });

function resolveApiAccessToken(rawToken?: string): string | undefined {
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

const apiToken = resolveApiAccessToken(process.env.API_TOKEN);
const frontendAuthStatePath = process.env.FRONTEND_AUTH_STATE_PATH ?? '.auth/frontend-user.json';

export default defineConfig({
  testDir: '.',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: [
    ['list'],
    ['html', { open: 'never' }],
    ['json', { outputFile: 'test-results/test-run-log.json' }],
    ['junit', { outputFile: 'test-results/test-run-log.xml' }],
  ],
  use: {
    ignoreHTTPSErrors: true,
  },
  projects: [
    {
      name: 'api',
      testMatch: ['api/**/*.spec.ts'],
      use: {
        baseURL: process.env.API_BASE_URL ?? 'http://localhost:8000',
        extraHTTPHeaders: {
          'Accept': 'application/json',
          'Content-Type': 'application/json',
          ...(process.env.API_TOKEN
            ? { 'Authorization': `Bearer ${process.env.API_TOKEN}` }
            : {}),
        },
      },
    },
    {
      name: 'frontend',
      testMatch: ['frontend/**/*.spec.ts'],
      use: {
        baseURL: process.env.FRONTEND_BASE_URL,
        storageState: frontendAuthStatePath,
        extraHTTPHeaders: {
          ...(apiToken
            ? { Authorization: `Bearer ${apiToken}` }
            : {}),
        },
      },
    },
    {
      name: 'frontend-setup',
      testMatch: ['frontend/auth.setup.ts'],
      use: {
        baseURL: process.env.FRONTEND_BASE_URL,
      },
    },
  ],
});
