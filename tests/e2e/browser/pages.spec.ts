import type { Page } from '@playwright/test';
import { expect, test } from '../helpers/fixtures';

/**
 * One representative route per page component.
 *
 * Titles and headings are compared as rendered text, so the Nuxt 2
 * `window.__NUXT__` payload never enters an assertion. The selectors are shared
 * classes from the page templates.
 */
const pageCases = [
  {
    path: '/',
    title: 'Open Fixture Library',
    heading: 'Open Fixture Library',
    landmark: (page: Page) => page.locator('.download-button > .title'),
  },
  {
    path: '/about',
    title: 'About – Open Fixture Library',
    heading: 'About',
    landmark: (page: Page) => page.locator('#contact'),
  },
  {
    path: '/about/plugins',
    title: 'Plugins – Open Fixture Library',
    heading: 'Plugins',
    landmark: (page: Page) => page.getByRole('heading', { name: 'Export plugins' }),
  },
  {
    path: '/about/plugins/ofl',
    title: 'Open Fixture Library JSON Plugin – Open Fixture Library',
    heading: 'Open Fixture Library JSON Plugin',
    landmark: (page: Page) => page.locator('.plugin-description'),
  },
  {
    path: '/categories',
    title: 'Categories – Open Fixture Library',
    heading: 'Categories',
    landmark: (page: Page) => page.locator('.categories .card-category').first(),
  },
  {
    path: '/categories/Dimmer',
    title: 'Dimmer – Open Fixture Library',
    heading: 'Dimmer fixtures',
    landmark: (page: Page) => page.locator('ul.fixtures li').first(),
  },
  {
    path: '/manufacturers',
    title: 'Manufacturers – Open Fixture Library',
    heading: 'Manufacturers',
    landmark: (page: Page) => page.locator('.manufacturers a.manufacturer-color').first(),
  },
  {
    path: '/cameo',
    title: 'cameo – Open Fixture Library',
    heading: 'cameo fixtures',
    landmark: (page: Page) => page.locator('ul.fixtures li').first(),
  },
  {
    path: '/cameo/auro-beam-150',
    title: 'cameo Auro Beam 150 DMX fixture definition – Open Fixture Library',
    heading: 'cameo Auro Beam 150',
    landmark: (page: Page) => page.locator('section.fixture-meta').first(),
  },
  {
    path: '/search',
    title: 'Search – Open Fixture Library',
    heading: 'Search',
    landmark: (page: Page) => page.locator('form.filter input[name="q"]'),
  },
  {
    path: '/rdm',
    title: 'RDM Lookup – Open Fixture Library',
    heading: 'RDM Lookup',
    landmark: (page: Page) => page.locator('form input[name="manufacturerId"]'),
  },
  {
    path: '/import-fixture-file',
    title: 'Import fixture – Open Fixture Library',
    heading: 'Import fixture file',
    landmark: (page: Page) => page.locator('section.card.yellow').first(),
  },
];

for (const pageCase of pageCases) {
  test(`${pageCase.path} renders the same title, heading and landmark`, async ({ page }) => {
    const response = await page.goto(pageCase.path, { waitUntil: 'load' });

    expect(response?.status(), pageCase.path).toBe(200);
    await expect(page).toHaveTitle(pageCase.title);
    await expect(page.locator('h1').first()).toContainText(pageCase.heading);
    await expect(pageCase.landmark(page)).toBeVisible();
  });
}

const errorCases = [
  {
    path: '/nonexistent-page',
    status: 404,
    title: 'Not Found – Open Fixture Library',
    heading: '404 – Not found',
    message: 'The requested page was not found.',
  },
  {
    path: '/nonexistent-manufacturer',
    status: 404,
    title: 'Not Found – Open Fixture Library',
    heading: '404 – Not found',
    message: 'The requested page was not found.',
  },
  {
    path: '/cameo/nonexistent-fixture',
    status: 404,
    title: 'Not Found – Open Fixture Library',
    heading: '404 – Not found',
    message: 'The requested page was not found.',
  },
  {
    path: '/download.not-a-plugin',
    status: 400,
    title: 'Error – Open Fixture Library',
    heading: '400 – An error occurred',
    message: 'doesn\'t match schema',
  },
  {
    path: '/download.foo',
    status: 400,
    title: 'Error – Open Fixture Library',
    heading: '400 – An error occurred',
    message: 'doesn\'t match schema',
  },
];

for (const errorCase of errorCases) {
  test(`${errorCase.path} renders the shared ${errorCase.status} error page`, async ({ page }) => {
    const response = await page.goto(errorCase.path, { waitUntil: 'load' });

    expect(response?.status(), errorCase.path).toBe(errorCase.status);
    await expect(page).toHaveTitle(errorCase.title);
    await expect(page.locator('h1').first()).toHaveText(errorCase.heading);
    await expect(page.locator('#content')).toContainText(errorCase.message);
  });
}
