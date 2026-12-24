import { createIntensityChannel, fillFixtureBasics, openEditor, openNewChannel } from '../helpers/editor';
import { expect, test } from '../helpers/fixtures';

const VALIDATION_TIMEOUT = 20_000;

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

test('empty import form shows validation messages on submit', async ({ page }) => {
  await page.goto('/import-fixture-file', { waitUntil: 'load' });
  await page.waitForSelector('form.only-js');
  await page.click('form.only-js button[type=submit]');

  await expect(page.locator('section.plugin .error-message')).toContainText('Please select a value.');
  await expect(page.locator('section.file .error-message')).toContainText('Please fill out this field.');
  await expect(page.locator('section.author .error-message')).toContainText('Please fill out this field.');
  await expect(page.locator('select[name="plugin"]')).toBeFocused();
});

test('valid editor data reaches the fixture preview', async ({ page }) => {
  await openEditor(page);
  await fillFixtureBasics(page, 'Test Fixture');
  await createIntensityChannel(page);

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

test('an incomplete dimensions field shows its message on blur, before submit', async ({ page }) => {
  await openEditor(page);

  const width = page.locator('input[name="fixture-physical-dimensions-x"]');
  await width.scrollIntoViewIfNeeded();
  await width.fill('10');
  await page.locator('input[name="fixture-name"]').click();

  const dimensionsMessage = page.locator('section.fixture-physical-dimensions .error-message');
  await expect(dimensionsMessage).toBeVisible();
  await expect(dimensionsMessage).toContainText('Please fill out all dimensions.');

  await page.locator('input[name="fixture-physical-dimensions-y"]').fill('20');
  await page.locator('input[name="fixture-physical-dimensions-z"]').fill('30');
  await page.locator('input[name="fixture-name"]').click();
  await expect(dimensionsMessage).toBeHidden();
});

test('an incomplete capability DMX range shows its message on blur, before submit', async ({ page }) => {
  await openEditor(page);
  await openNewChannel(page);

  await page.locator('#channel-dialog input[name$="-dmxRange-start"]').fill('10');
  await page.locator('#channel-dialog input[name="name"]').click();

  const rangeMessage = page.locator('#channel-dialog details.capability .error-message')
    .filter({ hasText: 'Please fill out both start and end of the range.' });
  await expect(rangeMessage).toBeVisible();
});

test('a reversed capability DMX range shows its message on blur, before submit', async ({ page }) => {
  await openEditor(page);
  await openNewChannel(page);

  await page.locator('#channel-dialog input[name$="-dmxRange-start"]').fill('200');
  await page.locator('#channel-dialog input[name$="-dmxRange-end"]').fill('100');
  await page.locator('#channel-dialog input[name="name"]').click();

  const rangeMessage = page.locator('#channel-dialog details.capability .error-message')
    .filter({ hasText: 'The start value of a range must not be greater than its end.' });
  await expect(rangeMessage).toBeVisible();
});

test('an invalid optional numeric input reaches server-side validation', async ({ page }) => {
  await openEditor(page);
  await fillFixtureBasics(page, 'Test Fixture');
  await createIntensityChannel(page);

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
