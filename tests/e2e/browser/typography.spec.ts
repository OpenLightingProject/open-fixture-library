import { expect, test } from '../helpers/fixtures.js';

// Use load + document.fonts.ready instead of Nuxt's hydration wait, which doesn't exist on every site.
const VENDORED_FONT_DIR = '/fonts/AtkinsonHyperlegibleNext/';
const VENDORED_NORMAL = `${VENDORED_FONT_DIR}AtkinsonHyperlegibleNext-Variable.woff2`;
const VENDORED_ITALIC = `${VENDORED_FONT_DIR}AtkinsonHyperlegibleNext-Italic-Variable.woff2`;
const PROVIDER_FONT_URL = /\/_fonts\/|gstatic\.com|googleapis\.com/;
const FONT_FILE_URL = /\.woff2?($|\?)/;

test('body uses the vendored Atkinson Hyperlegible Next font', async ({ page }) => {
  // Record statuses too: a preload keeps the vendored URL in the list even when another face renders.
  const fontResponses: { url: string; status: number }[] = [];
  page.on('response', (response) => {
    if (FONT_FILE_URL.test(response.url())) {
      fontResponses.push({ url: response.url(), status: response.status() });
    }
  });

  await page.goto('/', { waitUntil: 'load' });
  // Force the italic face to load too; plain page text only uses the normal face.
  await page.evaluate(async () => {
    await document.fonts.load('italic 12pt "Atkinson Hyperlegible Next"');
    await document.fonts.ready;
  });

  // No provider-fetched (Google) font may appear, directly or through its proxy.
  expect(fontResponses.filter(({ url }) => PROVIDER_FONT_URL.test(url))).toStrictEqual([]);

  // The vendored files must have been fetched successfully.
  const statusFor = (url: string) => fontResponses
    .filter((response) => response.url.endsWith(url))
    .map((response) => response.status);
  expect(statusFor(VENDORED_NORMAL)).toContain(200);
  expect(statusFor(VENDORED_ITALIC)).toContain(200);

  const family = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
  expect(family).toContain('Atkinson Hyperlegible Next');
  // Metric-matched "… Fallback: …" families would mean a provider resolved the font.
  expect(family).not.toContain('Fallback:');

  expect(await page.evaluate(() => document.fonts.check('12pt "Atkinson Hyperlegible Next"'))).toBe(true);
  expect(await page.evaluate(() => document.fonts.check('italic 12pt "Atkinson Hyperlegible Next"'))).toBe(true);

  const preload = page.locator('link[rel="preload"][as="font"]');
  await expect(preload).toHaveAttribute('href', VENDORED_NORMAL);
  await expect(preload).toHaveAttribute('type', 'font/woff2');
  await expect(preload).toHaveAttribute('crossorigin', '');
});
