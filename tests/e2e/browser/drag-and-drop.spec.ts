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

test('reordering channels with the keyboard keeps the focus and scroll position', async ({ page }) => {
  await openEditor(page);
  await fillFixtureBasics(page, 'Drag Fixture');
  await createIntensityChannel(page);
  await createIntensityChannel(page);
  await createIntensityChannel(page);

  const [firstUuid, secondUuid, thirdUuid] = await channelOrder(page);
  const handle = page.locator(`[data-channel-uuid="${thirdUuid}"] .drag-handle`);
  await handle.focus();
  const scrollPosition = await page.evaluate(() => window.scrollY);
  // otherwise the page could not scroll in either direction
  expect(scrollPosition).toBeGreaterThan(0);

  const steps = [
    { key: 'ArrowUp', order: [firstUuid, thirdUuid, secondUuid] },
    { key: 'ArrowUp', order: [thirdUuid, firstUuid, secondUuid] },
    // already at the top
    { key: 'ArrowUp', order: [thirdUuid, firstUuid, secondUuid] },
    { key: 'ArrowDown', order: [firstUuid, thirdUuid, secondUuid] },
    { key: 'ArrowDown', order: [firstUuid, secondUuid, thirdUuid] },
    // already at the bottom
    { key: 'ArrowDown', order: [firstUuid, secondUuid, thirdUuid] },
  ];

  for (const { key, order } of steps) {
    await page.keyboard.press(key);
    // give the browser time to scroll
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));

    expect(await channelOrder(page)).toStrictEqual(order);
    await expect(handle).toBeFocused();
    expect(await page.evaluate(() => window.scrollY)).toBe(scrollPosition);
  }
});
