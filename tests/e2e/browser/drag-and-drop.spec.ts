import type { Page } from '@playwright/test';
import { assert } from 'vitest';
import { createIntensityChannel, fillFixtureBasics, openEditor } from '../helpers/editor';
import { expect, test } from '../helpers/fixtures';

/** Returns the channel UUIDs in their currently rendered order. */
async function channelOrder(page: Page) {
  const order = await page.locator('ol.mode-channels li').evaluateAll((items) => (
    items.map((item) => item.getAttribute('data-channel-uuid'))
  ));
  return order.filter((uuid): uuid is string => uuid !== null);
}

test('channels can be reordered by dragging the drag handle', async ({ page }) => {
  await openEditor(page);
  await fillFixtureBasics(page, 'Drag Fixture');
  await createIntensityChannel(page);
  await createIntensityChannel(page);

  const [firstUuid, secondUuid] = await channelOrder(page);
  const handle = page.locator('ol.mode-channels li').nth(1).locator('.drag-handle');
  const firstChannel = page.locator('ol.mode-channels li').first();
  const handleBox = await handle.boundingBox();
  const firstChannelBox = await firstChannel.boundingBox();
  assert.isNotNull(handleBox);
  assert.isNotNull(firstChannelBox);

  await page.mouse.move(handleBox.x + handleBox.width / 2, handleBox.y + handleBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    firstChannelBox.x + firstChannelBox.width / 2,
    firstChannelBox.y + firstChannelBox.height / 2,
    { steps: 20 },
  );
  await page.mouse.up();

  expect(await channelOrder(page)).toStrictEqual([secondUuid, firstUuid]);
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
  await createIntensityChannel(page);
  await createIntensityChannel(page);

  const [firstUuid, secondUuid] = await channelOrder(page);
  await page.locator('ol.mode-channels li').nth(1).locator('.drag-handle').focus();
  await page.keyboard.press('ArrowUp');

  expect(await channelOrder(page)).toStrictEqual([secondUuid, firstUuid]);
});
