import { expect, type Page } from '@playwright/test';

/** Opens the fixture editor and waits for the client-side form. */
export async function openEditor(page: Page) {
  await page.goto('/fixture-editor', { waitUntil: 'load' });
  await page.waitForSelector('form.only-js');
}

/** Fills the minimum fixture data needed for validation. */
export async function fillFixtureBasics(page: Page, fixtureName: string) {
  await page.selectOption('select[name="manufacturerKey"]', { index: 1 });
  await page.fill('input[name="fixture-name"]', fixtureName);
  await page.locator('.category-badge', { hasText: 'Dimmer' }).click();
  await page.fill('input[name="mode-0-name"]', 'Default');
  await page.fill('input[name="author"]', 'Tester');

  const links = page.locator('input[name^="links-"]');
  for (let index = 0; index < await links.count(); index++) {
    await links.nth(index).fill(`https://example.org/link-${index}`);
  }
}

/** Opens the channel dialog and switches from the channel picker to the create form. */
export async function openNewChannel(page: Page) {
  await page.locator('section[data-mode-uuid]').first().locator('a:has-text("add channel")').click();
  await expect(page.locator('#channel-dialog')).toBeVisible();

  // With unchosen channels available the dialog shows the picker first.
  const createChannelLink = page.locator('#channel-dialog a:has-text("create a new channel")');
  if (await createChannelLink.isVisible()) {
    await createChannelLink.click();
  }
}

/** Saves the channel dialog under the given channel name and waits for it to close. */
export async function saveChannel(page: Page, channelName: string) {
  await page.fill('#channel-dialog input[name="name"]', channelName);
  await page.locator('#channel-dialog input[name="name"]').blur();
  await page.locator('#channel-dialog button[type=submit]').click();
  await expect(page.locator('#channel-dialog')).toBeHidden();
}

/** Creates an Intensity channel in the currently open mode. */
export async function createIntensityChannel(page: Page) {
  await page.click('a:has-text("add channel")');
  await page.waitForSelector('#channel-dialog input[name="name"]');
  await page.fill('#channel-dialog input[name="name"]', 'Intensity');
  await page.locator('#channel-dialog select[name$="-type"]').first().selectOption('Intensity');
  await page.locator('#channel-dialog button[type=submit]').click();
  await expect(page.locator('#channel-dialog')).toBeHidden();
}
