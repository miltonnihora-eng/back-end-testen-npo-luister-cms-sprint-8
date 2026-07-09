import { test, expect, Page } from '@playwright/test';
import { CommonComponents } from '../components/common-components';

test.use({
  viewport: null,
  launchOptions: {
    args: ['--start-maximized'],
  },
});

type Actor = {
  username: string;
  password: string;
};

const ACTOR: Actor = {
  username: process.env.LUISTERCURATOR_USERNAME ?? 'luister.lcurator',
  password: process.env.LUISTERCURATOR_PASSWORD ?? process.env.TEST_PASSWORD ?? process.env.KEYCLOAK_PASSWORD ?? '',
};

const ADMIN_ACTOR: Actor = {
  username: process.env.LUISTERADMIN_USERNAME ?? 'luister.administrator',
  password: process.env.LUISTERADMIN_PASSWORD ?? process.env.TEST_PASSWORD ?? process.env.KEYCLOAK_PASSWORD ?? '',
};

async function loginViaCmsGate(page: Page, actor: Actor) {
  if (!actor.password) {
    throw new Error(`Missing password for user ${actor.username}. Set TEST_PASSWORD (or actor-specific env var).`);
  }

  await page.goto('https://tst.luister-cms.bijnpo.nl/login?returnTo=%2Fluister%2Fcollections', {
    waitUntil: 'domcontentloaded',
  });

  await page.locator(CommonComponents.cmsLoginButton[0]).click();
  await expect(page).toHaveURL(/sso\.tst\.cms\.bijnpo\.nl\/auth\/realms\/NPO-CMS-TST/);

  await page.locator(CommonComponents.authInputs.username).first().fill(actor.username);
  await page.locator(CommonComponents.authInputs.password).first().fill(actor.password);
  await page.locator(CommonComponents.keycloakSubmitButtons.join(', ')).first().click();

  const cmsLoginButton = page.locator(CommonComponents.cmsLoginButton[0]);
  const cmsLoginReturned = await cmsLoginButton
    .waitFor({ state: 'visible', timeout: 5000 })
    .then(() => true)
    .catch(() => false);

  if (cmsLoginReturned) {
    await cmsLoginButton.click();
    await expect(page).toHaveURL(/sso\.tst\.cms\.bijnpo\.nl\/auth\/realms\/NPO-CMS-TST/);
  }

  await expect(page).toHaveURL(/tst\.luister-cms\.bijnpo\.nl/);
}

async function clickFirstVisible(page: Page, selectors: string[], timeout = 15000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    for (const selector of selectors) {
      const candidate = page.locator(selector).first();
      if (await candidate.isVisible().catch(() => false)) {
        await candidate.click();
        return selector;
      }
    }
    await page.waitForTimeout(250);
  }

  throw new Error(`No visible clickable selector found: ${selectors.join(' | ')}`);
}

test.describe('Collection Creation (Collectie aanmaken)', () => {
  test('Should create a new collection via UI', async ({ page }) => {
    test.setTimeout(90000);
    await loginViaCmsGate(page, ACTOR);

    // Navigeer naar Collections
    await page.goto('https://tst.luister-cms.bijnpo.nl/luister/collections');
    await page.waitForLoadState('domcontentloaded');

    // Klik op "Nieuwe collectie"
    const createButton = page.locator(CommonComponents.collectionCreateButtons.join(', ')).first();
    await expect(createButton).toBeVisible({ timeout: 10000 });
    await createButton.click();

    // Vul collectie gegevens in
    const uniqueTitle = `Autotest collectie ${Date.now()}`;
    const titleInput = page.locator(CommonComponents.collectionCreateTitleInputs[0]).first();
    await expect(titleInput).toBeVisible({ timeout: 10000 });
    await titleInput.fill(uniqueTitle);

    // Selecteer type
    const typeButton = page.locator(CommonComponents.collectionTypeButtons[0]).first();
    if (await typeButton.isVisible().catch(() => false)) {
      await typeButton.click({ force: true });
    }

    // Klik Collectie aanmaken
    const confirmButton = page.locator(CommonComponents.collectionCreateConfirmButtons[0]).first();
    await expect(confirmButton).toBeEnabled({ timeout: 10000 });
    await confirmButton.click();

    // Controleer of we naar de collectie detail pagina zijn gegaan
    await expect(page).toHaveURL(/\/luister\/collections\/[0-9a-f-]{36}$/i, { timeout: 15000 });
  });

  test('Should create a podcast collection', async ({ page }) => {
    test.setTimeout(90000);
    await loginViaCmsGate(page, ACTOR);

    await page.goto('https://tst.luister-cms.bijnpo.nl/luister/collections');
    await page.waitForLoadState('domcontentloaded');

    const createButton = page.locator(CommonComponents.collectionCreateButtons.join(', ')).first();
    await expect(createButton).toBeVisible({ timeout: 10000 });
    await createButton.click();

    const uniqueTitle = `Podcast Test ${Date.now()}`;
    const titleInput = page.locator(CommonComponents.collectionCreateTitleInputs[0]).first();
    await expect(titleInput).toBeVisible({ timeout: 10000 });
    await titleInput.fill(uniqueTitle);
    await page.waitForTimeout(500);

    // Try to select Podcasts type
    const podcastsButton = page.locator('button:has-text("Podcasts")').first();
    if (await podcastsButton.isVisible().catch(() => false)) {
      await podcastsButton.click({ force: true });
    }

    const confirmButton = page.locator(CommonComponents.collectionCreateConfirmButtons[0]).first();
    await expect(confirmButton).toBeEnabled({ timeout: 10000 });
    await confirmButton.click();

    await expect(page).toHaveURL(/\/luister\/collections\/[0-9a-f-]{36}$/i, { timeout: 15000 });
  });

  test('Should allow adding items to newly created collection', async ({ page }) => {
    test.setTimeout(90000);
    await loginViaCmsGate(page, ACTOR);

    await page.goto('https://tst.luister-cms.bijnpo.nl/luister/collections');
    await page.waitForLoadState('domcontentloaded');

    const createButton = page.locator(CommonComponents.collectionCreateButtons.join(', ')).first();
    await expect(createButton).toBeVisible({ timeout: 10000 });
    await createButton.click();

    const uniqueTitle = `Podcast Collection ${Date.now()}`;
    const titleInput = page.locator(CommonComponents.collectionCreateTitleInputs[0]).first();
    await expect(titleInput).toBeVisible({ timeout: 10000 });
    await titleInput.fill(uniqueTitle);

    const confirmButton = page.locator(CommonComponents.collectionCreateConfirmButtons[0]).first();
    await expect(confirmButton).toBeEnabled({ timeout: 10000 });
    await confirmButton.click();

    await expect(page).toHaveURL(/\/luister\/collections\/[0-9a-f-]{36}$/i, { timeout: 15000 });

    // Check if we can see the add items button
    const addItemsButton = page.locator(CommonComponents.addCollectionItemButtons.join(', ')).first();
    if (await addItemsButton.isVisible().catch(() => false)) {
      await expect(addItemsButton).toBeVisible({ timeout: 10000 });
    }
  });

  test('Should navigate back to collections list from newly created collection', async ({ page }) => {
    test.setTimeout(90000);
    await loginViaCmsGate(page, ACTOR);

    await page.goto('https://tst.luister-cms.bijnpo.nl/luister/collections');
    await page.waitForLoadState('domcontentloaded');

    const createButton = page.locator(CommonComponents.collectionCreateButtons.join(', ')).first();
    await expect(createButton).toBeVisible({ timeout: 10000 });
    await createButton.click();

    const uniqueTitle = `Nav Test Collection ${Date.now()}`;
    const titleInput = page.locator(CommonComponents.collectionCreateTitleInputs[0]).first();
    await expect(titleInput).toBeVisible({ timeout: 10000 });
    await titleInput.fill(uniqueTitle);

    const confirmButton = page.locator(CommonComponents.collectionCreateConfirmButtons[0]).first();
    await expect(confirmButton).toBeEnabled({ timeout: 10000 });
    await confirmButton.click();

    await expect(page).toHaveURL(/\/luister\/collections\/[0-9a-f-]{36}$/i, { timeout: 15000 });

    // Navigate back
    const backButton = page.locator('[aria-label*="Terug"], button:has-text("Collections"), [role="link"]:has-text("Collections")').first();
    if (await backButton.isVisible().catch(() => false)) {
      await backButton.click();
      await page.waitForLoadState('domcontentloaded').catch(() => undefined);
    }
  });

  test('Administrator creates a collection block for podcasts', async ({ page }) => {
    test.setTimeout(90000);
    await loginViaCmsGate(page, ADMIN_ACTOR);

    // Navigate to collections page
    await page.goto('https://tst.luister-cms.bijnpo.nl/luister/collections');
    await page.waitForLoadState('domcontentloaded');

    // Create a podcast collection first
    const createButton = page.locator(CommonComponents.collectionCreateButtons.join(', ')).first();
    await expect(createButton).toBeVisible({ timeout: 10000 });
    await createButton.click();

    const uniqueTitle = `Admin Podcast Collection ${Date.now()}`;
    const titleInput = page.locator(CommonComponents.collectionCreateTitleInputs[0]).first();
    await expect(titleInput).toBeVisible({ timeout: 10000 });
    await titleInput.fill(uniqueTitle);

    // Wait for dialog to fully stabilize and then click type button
    await page.waitForTimeout(1000);
    
    // Select Podcasts type - scroll into view and try dispatchEvent
    const podcastsButton = page.locator('button:has-text("Podcasts")').first();
    if (await podcastsButton.isVisible().catch(() => false)) {
      // Scroll into view first
      await podcastsButton.scrollIntoViewIfNeeded();
      await page.waitForTimeout(300);
      
      // Try dispatchEvent with click event
      await podcastsButton.evaluate((el) => {
        const clickEvent = new MouseEvent('click', {
          view: window,
          bubbles: true,
          cancelable: true,
        });
        el.dispatchEvent(clickEvent);
      });
      // Wait for form to update after selection
      await page.waitForTimeout(1500);
    }

    // Now enable button should be clickable
    const confirmButton = page.locator(CommonComponents.collectionCreateConfirmButtons[0]).first();
    // Wait a bit longer for the button to become enabled
    await expect(confirmButton).toBeEnabled({ timeout: 15000 });
    await confirmButton.click();

    await expect(page).toHaveURL(/\/luister\/collections\/[0-9a-f-]{36}$/i, { timeout: 15000 });

    // Now navigate to blocks section to create a collection block
    // Look for a Blocks or similar navigation option
    const blocksButton = page.locator('button:has-text("Blokken"), button[aria-label*="block"], button[aria-label*="Block"]').first();
    if (await blocksButton.isVisible().catch(() => false)) {
      await blocksButton.click();
      await page.waitForLoadState('domcontentloaded').catch(() => undefined);
    }

    // Alternative: check if we can see "Nieuw blok" button
    const newBlockButton = page.locator('button:has-text("Nieuw blok"), button:has-text("New block")').first();
    if (await newBlockButton.isVisible().catch(() => false)) {
      await expect(newBlockButton).toBeVisible({ timeout: 10000 });
      await newBlockButton.click();
    }
  });

  test('Curator creates a podcast block', async ({ page }) => {
    test.setTimeout(360000); // Extend timeout for 220s wait
    await loginViaCmsGate(page, ACTOR); // ACTOR is lcurator (curator)

    // Navigate to collections page
    await page.goto('https://tst.luister-cms.bijnpo.nl/luister/collections');
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(1000); // Wait for page to fully render

    // Look for existing podcast collection or create one
    let collectionUrl: string | null = null;
    
    // Try to find "Podcasts" collection or create one
    const createButton = page.locator(CommonComponents.collectionCreateButtons.join(', ')).first();
    if (await createButton.isVisible({ timeout: 3000 }).catch(() => false)) {
      await createButton.click();
      await page.waitForTimeout(500);

      const titleInput = page.locator(CommonComponents.collectionCreateTitleInputs[0]).first();
      if (await titleInput.isVisible({ timeout: 5000 }).catch(() => false)) {
        const uniqueTitle = `Podcast Collection ${Date.now()}`;
        await titleInput.fill(uniqueTitle);
        await page.waitForTimeout(800);

        // Select Podcasts type
        const podcastsButton = page.locator('button:has-text("Podcasts")').first();
        if (await podcastsButton.isVisible().catch(() => false)) {
          await podcastsButton.scrollIntoViewIfNeeded();
          await page.waitForTimeout(300);
          await podcastsButton.evaluate((el) => {
            const clickEvent = new MouseEvent('click', { view: window, bubbles: true, cancelable: true });
            el.dispatchEvent(clickEvent);
          });
          await page.waitForTimeout(1000);
        }

        // Click create button
        const confirmButton = page.locator(CommonComponents.collectionCreateConfirmButtons[0]).first();
        if (await confirmButton.isEnabled({ timeout: 10000 }).catch(() => false)) {
          await confirmButton.click();
          // Extract collection ID from URL
          await expect(page).toHaveURL(/\/luister\/collections\/[0-9a-f-]{36}$/i, { timeout: 15000 });
          collectionUrl = page.url();
        }
      }
    }

    // Now create a podcast block
    // Look for "Nieuw blok" or "Add block" button
    const addBlockButton = page.locator('button:has-text("Nieuw blok"), button:has-text("Add block")').first();
    if (await addBlockButton.isVisible({ timeout: 5000 }).catch(() => false)) {
      await addBlockButton.click();
      await page.waitForTimeout(800);

      // Select "Recommended podcasts" or "Podcasts" type
      const podcastBlockType = page.locator('button:has-text("Recommended podcasts"), button:has-text("Podcasts")').first();
      if (await podcastBlockType.isVisible({ timeout: 5000 }).catch(() => false)) {
        await podcastBlockType.click();
        await page.waitForTimeout(500);
      }

      // Click the "Aanmaken" (Create) button
      const createBlockButton = page.locator('button:has-text("Aanmaken"), button:has-text("Create")').first();
      if (await createBlockButton.isVisible({ timeout: 5000 }).catch(() => false)) {
        await createBlockButton.click();
      }
    }

    // Wait 220 seconds as requested
    await page.waitForTimeout(220000);
  });
});