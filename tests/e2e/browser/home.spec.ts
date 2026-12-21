import { expect, test } from '../helpers/fixtures.js';

test('homepage shows the library title and download options', async ({ page }) => {
  await page.goto('/', { waitUntil: 'load' });

  await expect(page).toHaveTitle('Open Fixture Library');
  await expect(page.locator('h1').first()).toHaveText('Open Fixture Library');

  const downloadTitle = page.locator('.download-button > .title');
  await expect(downloadTitle).toHaveText(/^Download all \d+ fixtures$/);

  const pluginLinks = page.locator('.download-button > ul > li > a');
  expect(await pluginLinks.count()).toBeGreaterThan(10);
  await expect(pluginLinks.filter({ hasText: 'AGLight' })).toHaveAttribute('href', '/download.aglight');
  await expect(pluginLinks.filter({ hasText: 'DMXControl 3' })).toHaveAttribute('title', /^Download DMXControl 3/);

  await expect(page.getByRole('link', { name: 'Download instructions' })).toHaveAttribute('href', '/about/plugins');
});

test('homepage renders recent fixtures and contributors', async ({ page }) => {
  await page.goto('/', { waitUntil: 'load' });

  const recentFixtures = page.locator('section.card', { hasText: 'Recently updated fixtures' }).locator('ul.list > li');
  expect(await recentFixtures.count()).toBeGreaterThan(0);
  await expect(recentFixtures.first().locator('time')).toHaveAttribute('datetime', /^\d{4}-\d{2}-\d{2}$/);

  const recentContributors = page.locator('section.card', { hasText: 'Recent contributors' }).locator('ul.list > li');
  expect(await recentContributors.count()).toBeGreaterThan(0);
  await expect(recentContributors.first()).toContainText(/latest: /);
});

test('theme switcher toggles the theme', async ({ page }) => {
  await page.goto('/', { waitUntil: 'load' });

  const switcher = page.locator('button.theme-switcher');
  await expect(switcher).toBeVisible();
  await expect(switcher).toHaveAttribute('title', /^Switch to (?:light|dark) theme$/);

  const initialTheme = await page.locator('html').getAttribute('data-theme');
  const initialTitle = await switcher.getAttribute('title');

  await switcher.click();

  await expect(page.locator('html')).not.toHaveAttribute('data-theme', initialTheme ?? '');
  await expect(switcher).toHaveAttribute('title', initialTitle === 'Switch to dark theme' ? 'Switch to light theme' : 'Switch to dark theme');

  const toggledTheme = await page.locator('html').getAttribute('data-theme');
  expect(new Set([initialTheme, toggledTheme])).toStrictEqual(new Set(['light', 'dark']));
});

test('theme switcher hydrates without a server/client title mismatch', async ({ page }) => {
  const hydrationMessages: string[] = [];
  page.on('console', (message) => {
    if (/hydration/i.test(message.text())) {
      hydrationMessages.push(message.text());
    }
  });

  await page.goto('/', { waitUntil: 'load' });
  // Give Vue's post-hydration warnings a chance to be logged.
  await page.evaluate(() => new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  }));

  expect(hydrationMessages).toStrictEqual([]);
});
