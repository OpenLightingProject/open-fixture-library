import type { Page } from '@playwright/test';
import { fillFixtureBasics, openEditor, openNewChannel, saveChannel } from '../helpers/editor';
import { expect, test } from '../helpers/fixtures';

/** Creates a channel with the given name in the first mode. */
async function createChannel(page: Page, channelName: string) {
  await openNewChannel(page);
  await page.locator('#channel-dialog select[name$="-type"]').first().selectOption('Intensity');
  await saveChannel(page, channelName);
}

test('channels can be reordered by dragging the drag handle', async ({ page }) => {
  await openEditor(page);
  await fillFixtureBasics(page, 'Drag Fixture');
  await createChannel(page, 'First');
  await createChannel(page, 'Second');

  const channelNames = page.locator('.mode-channels li .channel-name');
  await expect(channelNames).toHaveText(['First', 'Second']);

  const handle = page.locator('.mode-channels li').nth(1).locator('.drag-handle');
  const firstChannel = page.locator('.mode-channels li').first();
  await handle.dragTo(firstChannel);

  await expect(channelNames).toHaveText(['Second', 'First']);
});

test('selected categories can be reordered by dragging', async ({ page }) => {
  await openEditor(page);
  await fillFixtureBasics(page, 'Drag Fixture');
  await page.locator('.category-badge', { hasText: 'Color Changer' }).click();

  const selectedBadges = page.locator('.category-badge.selected');
  await expect(selectedBadges).toHaveText(['Dimmer', 'Color Changer']);

  await selectedBadges.nth(1).dragTo(selectedBadges.nth(0));

  await expect(selectedBadges).toHaveText(['Color Changer', 'Dimmer']);
});

test('channels can be reordered with the keyboard on the drag handle', async ({ page }) => {
  await openEditor(page);
  await fillFixtureBasics(page, 'Drag Fixture');
  await createChannel(page, 'First');
  await createChannel(page, 'Second');

  const channelNames = page.locator('.mode-channels li .channel-name');
  await expect(channelNames).toHaveText(['First', 'Second']);

  await page.locator('.mode-channels li').nth(1).locator('.drag-handle').focus();
  await page.keyboard.press('ArrowUp');

  await expect(channelNames).toHaveText(['Second', 'First']);
});
