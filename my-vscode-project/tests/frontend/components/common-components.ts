export const CommonComponents = {
  cmsLoginButton: [
    'xpath=//*[@id="root"]/div/div/div[3]/button',
  ],
  keycloakSubmitButtons: [
    'button:has-text("Log in")',
    'button:has-text("Sign In")',
    'button:has-text("Inloggen")',
  ],
  authInputs: {
    username: 'input[name="username"], input#username',
    password: '#password, input[name="password"]',
  },
  appShellMarkers: [
    '[data-testid="app-shell"]',
    '[data-testid="dashboard-shell"]',
    'main',
  ],
  globalNavigation: [
    '[data-testid="global-nav"]',
    'nav[aria-label*="hoofd"]',
    'nav[aria-label*="main"]',
  ],
  primaryActionButtons: [
    'button[data-testid="create"]',
    'button:has-text("Nieuw")',
    'button:has-text("Toevoegen")',
    'button:has-text("Opslaan")',
  ],
  collectionCreateButtons: [
    'button[aria-label="Nieuwe collectie"]',
    'button:has-text("Nieuwe collectie")',
  ],
  collectionCreateConfirmButtons: [
    'button:has-text("Collectie aanmaken")',
  ],
  collectionCreateDialog: [
    '[role="dialog"]',
  ],
  collectionCreateTitleInputs: [
    '#create-collection-title',
  ],
  collectionTypeButtons: [
    'button:has-text("Collecties")',
    'button:has-text("Collection")',
  ],
  addCollectionItemButtons: [
    'button[data-testid="add-podcasts"]',
    'button:has-text("Podcasts toevoegen")',
  ],
  collectionItemChoiceButtons: [
    '[role="listitem"] button',
    'li button',
  ],
  collectionItemConfirmButtons: [
    'button:has-text("Bevestig")',
    'button:has-text("Confirm")',
    'button:has-text("Toevoegen")',
  ],
  blocksNavigationButtons: [
    'button:has-text("Blocks")',
    'a:has-text("Blocks")',
  ],
  pagesNavigationButtons: [
    'button:has-text("Pages")',
    'a:has-text("Pages")',
  ],
  collectionsNavigationButtons: [
    'button:has-text("Collections")',
    'a:has-text("Collections")',
  ],
  blockCreateButtons: [
    'main button:has-text("Nieuw blok")',
    'main button:has-text("Nieuw CollectionBlock")',
    'main button:has-text("Nieuw block")',
  ],
  blockCreateConfirmButtons: [
    'xpath=//*[@id="radix-_r_l_"]/div/div[3]/button[2]',
    '[id^="radix-"] [data-slot="dialog-footer"] button:nth-child(2)',
    '[role="dialog"] button:has-text("Blok aanmaken")',
    '[role="dialog"] button:has-text("Create block")',
  ],
  blockTypeDropdowns: [
    'xpath=//*[@id="create-block-type"]',
    '#create-block-type',
  ],
  blockTypePodcastOptions: [
    '[role="option"]:has-text("podcast")',
    'li:has-text("podcast")',
    'button:has-text("podcast")',
    'text=/podcast/i',
  ],
  titleInputs: [
    'input[name="title"]',
    'input[placeholder*="Titel" i]',
    'input[placeholder*="Title" i]',
  ],
  publishButtons: [
    'button:has-text("Publish")',
    'button:has-text("Publiceer")',
  ],
  homepageEntries: [
    'text=Homepage',
    'text=Homepagina',
  ],
  layoutSaveButtons: [
    'button:has-text("Lay-out opslaan")',
    'button:has-text("Layout opslaan")',
    'button:has-text("Opslaan")',
  ],
  addBlockButtons: [
    'button:has-text("Blok toevoegen")',
    'button:has-text("Block toevoegen")',
    'button:has-text("Add block")',
  ],
  pageSaveSuccessMessages: [
    'text=Pagina succesvol opgeslagen',
    'text=Succesvol opgeslagen',
  ],
  dragHandles: [
    'xpath=//*[@id="collection-1ad1e00b-2ec0-3f88-830c-7bc3812bb0c4"]/div/div[2]/div[2]/button[1]/svg',
    'xpath=//*[starts-with(@id,"collection-")]/div/div[2]/div[2]/button[1]/svg',
    'button[aria-label*="Volgorde wijzigen"]',
  ],
  saveButtons: [
    'button:has-text("Opslaan")',
    'button[data-testid="save"]',
    'button[name="save"]',
  ],
  successFeedback: [
    '[role="status"]',
    '[role="alert"]',
    '[data-testid="toast"]',
    '[data-sonner-toaster]'
  ],
  searchInputs: [
    'input[type="search"]',
    'input[placeholder*="Zoek"]',
    'input[aria-label*="Zoek"]',
  ],
  feedbackToasts: [
    '[role="status"]',
    '[data-testid="toast"]',
    '[data-sonner-toaster]',
  ],
  interactiveElements: [
    'button',
    'input',
    'select',
    'textarea',
    '[role="button"]',
    '[role="link"]',
  ],
};
