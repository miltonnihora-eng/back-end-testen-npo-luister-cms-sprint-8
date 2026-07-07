import { expect, Page } from '@playwright/test';
import { BasePage } from './base.page';

const keycloakAuthUrl = process.env.KEYCLOAK_AUTH_URL;

export class LoginPage extends BasePage {
  constructor(page: Page) {
    super(page);
  }

  async loginIfRequired(username: string | undefined, password: string | undefined) {
    const cmsLoginGateButton = this.page
      .locator('//*[@id="root"]/div/div/div[3]/button, button:has-text("Login met Keycloak"), button:has-text("Login with Keycloak")')
      .first();

    if (await cmsLoginGateButton.isVisible().catch(() => false)) {
      await cmsLoginGateButton.click({ force: true });
      await this.page.waitForLoadState('domcontentloaded').catch(() => undefined);
    }

    const loginInput = this.page.locator(
      'input[name="username"], #username, input[autocomplete="username"], input[type="email"]'
    ).first();
    const passwordInput = this.page.locator(
      'input[name="password"], #password, input[autocomplete="current-password"], input[type="password"]'
    ).first();

    await loginInput.waitFor({ state: 'visible', timeout: 5000 }).catch(() => undefined);

    if (!(await loginInput.isVisible().catch(() => false)) && keycloakAuthUrl) {
      await this.page.goto(keycloakAuthUrl, { waitUntil: 'domcontentloaded' });
      await this.page.waitForLoadState('networkidle').catch(() => undefined);
      await loginInput.waitFor({ state: 'visible', timeout: 15000 }).catch(() => undefined);
    }

    if (!(await loginInput.isVisible().catch(() => false))) {
      if (/\/login\?returnTo=/i.test(this.page.url())) {
        throw new Error('Could not leave CMS login gate. Keycloak redirect did not complete.');
      }
      return;
    }

    expect(username, 'Set FRONTEND_USERNAME or KEYCLOAK_USERNAME in .env for UI login').toBeTruthy();
    expect(password, 'Set FRONTEND_PASSWORD or KEYCLOAK_PASSWORD in .env for UI login').toBeTruthy();

    await loginInput.fill(username!);
    await passwordInput.fill(password!);

    const submitButton = this.page.getByRole('button', { name: /log in|sign in|inloggen/i }).first();

    if (await submitButton.isVisible().catch(() => false)) {
      await submitButton.click();
      await this.page.waitForLoadState('domcontentloaded').catch(() => undefined);
    }

    if (/\/auth\/callback/i.test(this.page.url())) {
      await this.page.waitForLoadState('networkidle').catch(() => undefined);
    }

    await expect(this.page).not.toHaveURL(/\/login/i, { timeout: 15000 });
  }
}
