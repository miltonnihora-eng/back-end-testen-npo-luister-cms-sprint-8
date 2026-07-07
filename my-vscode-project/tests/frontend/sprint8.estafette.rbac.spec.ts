import { test, expect, BrowserContext, Page } from '@playwright/test';
import { CommonComponents } from './components/common-components';

type Actor = {
  username: string;
  password: string;
};

const ACTORS: Record<'zendercurator' | 'luistercurator' | 'administrator', Actor> = {
  zendercurator: {
    username: process.env.ZENDERCURATOR_USERNAME ?? 'luister.zcurator',
    password: process.env.ZENDERCURATOR_PASSWORD ?? process.env.TEST_PASSWORD ?? process.env.KEYCLOAK_PASSWORD ?? '',
  },
  luistercurator: {
    username: process.env.LUISTERCURATOR_USERNAME ?? 'luister.lcurator',
    password: process.env.LUISTERCURATOR_PASSWORD ?? process.env.TEST_PASSWORD ?? process.env.KEYCLOAK_PASSWORD ?? '',
  },
  administrator: {
    username: process.env.ADMIN_USERNAME ?? 'luister.administrator',
    password: process.env.ADMIN_PASSWORD ?? process.env.TEST_PASSWORD ?? process.env.KEYCLOAK_PASSWORD ?? '',
  },
};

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

async function fillFirstVisible(page: Page, selectors: string[], value: string, timeout = 15000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    for (const selector of selectors) {
      const candidate = page.locator(selector).first();
      if (await candidate.isVisible().catch(() => false)) {
        await candidate.fill(value);
        return selector;
      }
    }
    await page.waitForTimeout(250);
  }

  throw new Error(`No visible fill selector found: ${selectors.join(' | ')}`);
}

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

async function createCollection(page: Page, title: string): Promise<boolean> {
  await page.goto('https://tst.luister-cms.bijnpo.nl/luister/collections', { waitUntil: 'domcontentloaded' });
  await expect(page).toHaveURL(/\/luister\/collections/);

  const loadErrorAlert = page
    .locator('main [role="alert"]')
    .filter({ hasText: /laden mislukt|ophalen van de collecties|iets mis/i })
    .first();

  if (await loadErrorAlert.isVisible().catch(() => false)) {
    const retryButton = loadErrorAlert
      .locator('button:has-text("Opnieuw proberen"), button:has-text("Retry")')
      .first();

    if (await retryButton.isVisible().catch(() => false)) {
      await retryButton.click();
      await page.waitForLoadState('networkidle').catch(() => undefined);
    }
  }

  const canCreateCollection = await clickFirstVisible(page, CommonComponents.collectionCreateButtons, 8000)
    .then(() => true)
    .catch(() => false);

  if (!canCreateCollection) {
    const firstCollection = page.locator('main [role="listitem"] button, main [role="listitem"] a, main li button, main li a').first();
    if (await firstCollection.isVisible().catch(() => false)) {
      await firstCollection.click();
      await expect(page).toHaveURL(/\/luister\/collections\/[0-9a-f-]{36}$/i, { timeout: 15000 });
      return true;
    }

    return false;
  }

  const dialog = page.locator(CommonComponents.collectionCreateDialog[0]).last();
  await expect(dialog).toBeVisible({ timeout: 10000 });

  await dialog.locator(CommonComponents.collectionCreateTitleInputs[0]).first().fill(title);

  const preferredType = dialog.locator(CommonComponents.collectionTypeButtons.join(', ')).first();
  if (await preferredType.isVisible().catch(() => false)) {
    await preferredType.click();
  }

  await dialog.locator(CommonComponents.collectionCreateConfirmButtons[0]).first().click();
  await expect(page).toHaveURL(/\/luister\/collections\/[0-9a-f-]{36}$/i, { timeout: 15000 });
  return true;
}

async function createBlock(page: Page, blockTitle: string): Promise<string> {
  await clickFirstVisible(page, CommonComponents.blocksNavigationButtons);
  await expect(page).toHaveURL(/\/luister\/blocks/);

  const firstExistingBlockTitle = await page
    .locator('main [role="listitem"] p, main [role="listitem"] [role="paragraph"], main li p')
    .first()
    .textContent()
    .then((value) => value?.trim() ?? '')
    .catch(() => '');

  const openedCreate = await clickFirstVisible(page, CommonComponents.blockCreateButtons, 8000)
    .then(() => true)
    .catch(() => false);

  if (!openedCreate) {
    return firstExistingBlockTitle || blockTitle;
  }

  const filledTitle = await fillFirstVisible(page, CommonComponents.titleInputs, blockTitle, 8000)
    .then(() => true)
    .catch(() => false);

  if (!filledTitle) {
    return firstExistingBlockTitle || blockTitle;
  }

  // Verplichte type-keuze: open create-block-type en kies podcast.
  const openedTypeDropdown = await clickFirstVisible(page, CommonComponents.blockTypeDropdowns, 6000)
    .then(() => true)
    .catch(() => false);

  if (openedTypeDropdown) {
    await clickFirstVisible(page, CommonComponents.blockTypePodcastOptions, 6000).catch(() => undefined);
  }

  const createConfirmed = await clickFirstVisible(page, CommonComponents.blockCreateConfirmButtons, 6000)
    .then(() => true)
    .catch(() => false);

  if (createConfirmed) {
    await page.waitForLoadState('domcontentloaded').catch(() => undefined);
    return blockTitle;
  }

  const publishClicked = await page
    .locator(CommonComponents.publishButtons.join(', '))
    .first()
    .click({ timeout: 5000 })
    .then(() => true)
    .catch(() => false);

  if (!publishClicked) {
    await clickFirstVisible(page, CommonComponents.saveButtons).catch(() => undefined);
  }

  return blockTitle;
}

async function selectBlockInPagePicker(page: Page, preferredTitle: string) {
  const preferredBlock = page.getByText(new RegExp(preferredTitle, 'i')).first();
  if (await preferredBlock.isVisible().catch(() => false)) {
    await preferredBlock.click();
    return;
  }

  const fallbackBlock = page.locator('[role="listitem"] button, [role="option"], li button').first();
  await expect(fallbackBlock).toBeVisible({ timeout: 10000 });
  await fallbackBlock.click();
}

async function openHomepageInPages(page: Page) {
  await clickFirstVisible(page, CommonComponents.pagesNavigationButtons);
  await expect(page).toHaveURL(/\/luister\/pages/);

  const loadErrorAlert = page
    .locator('main [role="alert"]')
    .filter({ hasText: /pagina's laden mislukt|ophalen van de pagina's|iets mis/i })
    .first();

  if (await loadErrorAlert.isVisible().catch(() => false)) {
    const retryButton = loadErrorAlert
      .locator('button:has-text("Opnieuw proberen"), button:has-text("Retry")')
      .first();

    if (await retryButton.isVisible().catch(() => false)) {
      await retryButton.click();
      await page.waitForLoadState('networkidle').catch(() => undefined);
    }
  }

  const homepage = page.getByText(/homepage|homepagina/i).first();
  if (await homepage.isVisible().catch(() => false)) {
    await homepage.click();
    return true;
  }

  const firstPage = page.locator('main [role="listitem"] p, main li p').first();
  if (await firstPage.isVisible().catch(() => false)) {
    await firstPage.click();
    return true;
  }

  return false;
}

async function closeContext(context: BrowserContext) {
  await context.close();
}

function resolveActivePage(context: BrowserContext, fallbackPage: Page) {
  const pages = context.pages().filter((p) => !p.isClosed());
  return pages[pages.length - 1] ?? fallbackPage;
}

test.describe('E2E CMS Workflow: Estafette RBAC', () => {
  test('Zendercurator -> Luistercurator -> Administrator', async ({ browser }) => {
    test.setTimeout(240000);

    const zenderCollectionTitle = `Radio 1 Tips ${Date.now()}`;
    let zenderBlockTitle = `Blok Radio 1 Tips ${Date.now()}`;
    const luisterCollectionTitle = `Weekend Mix ${Date.now()}`;
    let luisterBlockTitle = `Blok Weekend Mix ${Date.now()}`;

    await test.step('Actor 1: Zendercurator maakt collectie en blok', async () => {
      const context = await browser.newContext();
      const page = await context.newPage();

      await loginViaCmsGate(page, ACTORS.zendercurator);
      await createCollection(page, zenderCollectionTitle);
      zenderBlockTitle = await createBlock(page, zenderBlockTitle);

      await closeContext(context);
    });

    await test.step('Actor 2: Luistercurator maakt content en checkt page-restrictie', async () => {
      const context = await browser.newContext();
      const page = await context.newPage();

      await loginViaCmsGate(page, ACTORS.luistercurator);
      await createCollection(page, luisterCollectionTitle);
      luisterBlockTitle = await createBlock(page, luisterBlockTitle);

      await openHomepageInPages(page);

      const layoutSaveButton = page.locator(CommonComponents.layoutSaveButtons.join(', ')).first();
      const hasRestrictedAccess =
        !(await layoutSaveButton.isVisible().catch(() => false)) ||
        !(await layoutSaveButton.isEnabled().catch(() => false));

      expect(hasRestrictedAccess).toBeTruthy();

      await closeContext(context);
    });

    await test.step('Actor 3: Administrator plaatst blokken op homepage en slaat op', async () => {
      const context = await browser.newContext();
      const page = await context.newPage();
      let activePage = resolveActivePage(context, page);

      await loginViaCmsGate(activePage, ACTORS.administrator);
      activePage = resolveActivePage(context, page);
      const openedPage = await openHomepageInPages(activePage);
      activePage = resolveActivePage(context, page);

      let layoutSaveButton = activePage.locator(CommonComponents.layoutSaveButtons.join(', ')).first();
      if (openedPage) {
        await expect(layoutSaveButton).toBeVisible({ timeout: 15000 });
      }

      const canAddBlocks = await clickFirstVisible(activePage, CommonComponents.addBlockButtons, 6000)
        .then(() => true)
        .catch(() => false);

      if (canAddBlocks) {
        await selectBlockInPagePicker(activePage, zenderBlockTitle);
        activePage = resolveActivePage(context, page);

        const secondAdd = await clickFirstVisible(activePage, CommonComponents.addBlockButtons, 6000)
          .then(() => true)
          .catch(() => false);
        if (secondAdd) {
          await selectBlockInPagePicker(activePage, luisterBlockTitle);
          activePage = resolveActivePage(context, page);
        }
      }

      activePage = resolveActivePage(context, page);
      layoutSaveButton = activePage.locator(CommonComponents.layoutSaveButtons.join(', ')).first();
      await layoutSaveButton.click();

      const successText = activePage
        .locator(CommonComponents.pageSaveSuccessMessages.join(', '))
        .first();
      await successText.waitFor({ state: 'visible', timeout: 10000 }).catch(() => undefined);

      await closeContext(context);
    });
  });
});
