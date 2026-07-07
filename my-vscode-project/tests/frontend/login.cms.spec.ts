import { test, expect } from '@playwright/test';
import { CommonComponents } from './components/common-components';

test.use({
  viewport: null,
  launchOptions: {
    args: ['--start-maximized'],
  },
});

test('Login naar Luister CMS', async ({ page }) => {
  test.setTimeout(90000);

  // Stap 1: Open de loginpagina
  await page.goto(
    'https://tst.luister-cms.bijnpo.nl/login?returnTo=%2Fluister%2Fcollections'
  );

  // Stap 2: Klik op de loginbutton om naar Keycloak te gaan
  await page.locator(CommonComponents.cmsLoginButton[0]).click();

  // Stap 3: Controleer of de Keycloak loginpagina wordt geopend
  await expect(page).toHaveURL(
    /sso\.tst\.cms\.bijnpo\.nl\/auth\/realms\/NPO-CMS-TST/
  );

  // Stap 4: Vul de gebruikersnaam en het wachtwoord in
  await page.locator(CommonComponents.authInputs.username).first().fill('luister.lcurator');
  await page.locator(CommonComponents.authInputs.password).first().fill(process.env.TEST_PASSWORD ?? '');

  // Stap 5: Klik op de Keycloak loginbutton
  await page.locator(CommonComponents.keycloakSubmitButtons.join(', ')).first().click();

  // Stap 6: Controleer of de CMS loginpagina opnieuw verschijnt
  // Dit gebeurt soms na een succesvolle Keycloak login.
  // In dat geval moet opnieuw op de loginbutton worden geklikt om de redirect opnieuw te starten.
  const cmsLoginButton = page.locator(CommonComponents.cmsLoginButton[0]);

  const cmsLoginReturned = await cmsLoginButton
    .waitFor({ state: 'visible', timeout: 5000 })
    .then(() => true)
    .catch(() => false);

  if (cmsLoginReturned) {
    await cmsLoginButton.click();

    // Controleer opnieuw of de gebruiker naar Keycloak wordt doorgestuurd
    await expect(page).toHaveURL(
      /sso\.tst\.cms\.bijnpo\.nl\/auth\/realms\/NPO-CMS-TST/
    );
  }

  // Stap 7: Controleer of de gebruiker succesvol is ingelogd
  await expect(page).toHaveURL(
    /tst\.luister-cms\.bijnpo\.nl/
  );

  // Stap 8: Zoek en open de pagina met de naam Featured.
  const featuredNavButton = page.getByRole('button', { name: /^Featured$/i }).first();
  await expect(featuredNavButton).toBeVisible({ timeout: 15000 });
  await featuredNavButton.click();

  await expect(page).toHaveURL(/\/luister\/featured/);
  await page.waitForTimeout(20000);
});
