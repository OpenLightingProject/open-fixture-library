import type { Page } from '@playwright/test';
import { fillFixtureBasics, openEditor } from '../helpers/editor';
import { expect, test } from '../helpers/fixtures';

const VALIDATION_TIMEOUT = 20_000;

/** Fills the editor with the minimum valid fixture data. */
async function fillValidFixture(page: Page) {
  await fillFixtureBasics(page, 'Test Fixture');

  // The mode needs at least one channel. Create an Intensity channel.
  await page.click('a:has-text("add channel")');
  await page.waitForSelector('#channel-dialog input[name="name"]');
  await page.fill('#channel-dialog input[name="name"]', 'Intensity');
  await page.locator('#channel-dialog select[name$="-type"]').first().selectOption('Intensity');
  await page.locator('#channel-dialog button[type=submit]').click();
  await expect(page.locator('#channel-dialog')).toBeHidden();
}

test('empty editor submission shows the existing validation messages', async ({ page }) => {
  await openEditor(page);
  await page.click('button.save-fixture');

  await expect(page.locator('.error-message:visible').filter({ hasText: 'Please select a value.' })).toBeVisible();
  await expect(page.locator('.error-message:visible').filter({ hasText: 'Please select at least one category.' })).toBeVisible();
  await expect(page.locator('.error-message:visible').filter({ hasText: 'A mode must contain at least one channel.' })).toBeVisible();

  await expect(page.locator('label:has(input[name="fixture-name"]) .error-message')).toContainText('Please fill out this field.');
  await expect(page.locator('label:has(input[name="author"]) .error-message')).toContainText('Please fill out this field.');

  // The first invalid field is focused by scrollToFirstInvalidField().
  await expect(page.locator('select[name="manufacturerKey"]')).toBeFocused();

  // The submit/preview dialog must not appear for an invalid form.
  await expect(page.locator('#submit-dialog')).toBeHidden();
});

test('valid editor data reaches the fixture preview', async ({ page }) => {
  await openEditor(page);
  await fillValidFixture(page);

  await page.click('button.save-fixture');
  await expect(page.locator('#submit-dialog')).toContainText('Your fixture validation was successful.', { timeout: VALIDATION_TIMEOUT });

  await page.getByRole('button', { name: 'Preview fixture' }).click();
  await expect(page.locator('#submit-dialog .fixture-page h1')).toContainText('Test Fixture');
});

test('an incomplete compound field shows its message on blur, before submit', async ({ page }) => {
  await openEditor(page);

  const start = page.locator('input[name="fixture-physical-lens-degreesMinMax-start"]');
  await start.scrollIntoViewIfNeeded();
  await start.fill('10');
  await page.locator('input[name="fixture-name"]').click();

  // The compound field is marked touched on blur, so the message appears before submit.
  const rangeMessage = page.locator('section.fixture-physical-lens-degreesMinMax .error-message');
  await expect(rangeMessage).toBeVisible();
  await expect(rangeMessage).toContainText('Please fill out both start and end of the range.');
  await expect(page.locator('#submit-dialog')).toBeHidden();
});

test('an invalid optional numeric input reaches server-side validation', async ({ page }) => {
  await openEditor(page);
  await fillValidFixture(page);

  // The 'invalid' sentinel is dropped, so the form reaches server-side validation.
  const rdmModelId = page.locator('input[name="rdmModelId"]');
  await rdmModelId.scrollIntoViewIfNeeded();
  await rdmModelId.click();
  await page.keyboard.type('e');
  await page.locator('input[name="fixture-name"]').click();

  await expect(page.locator('section.rdmModelId .error-message')).toBeHidden();

  await page.click('button.save-fixture');
  await expect(page.locator('#submit-dialog')).toContainText('Unfortunately, the fixture validation returned some issues.', { timeout: VALIDATION_TIMEOUT });
});
