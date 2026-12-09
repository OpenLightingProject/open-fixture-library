import { expect, test as base } from '@playwright/test';

export { expect };

/**
 * Playwright test with a global console guard: every test fails on uncaught
 * page errors or console errors/warnings, so specs don't need their own
 * listeners. Error pages (HTTP 4xx/5xx) are exempt, as they log their own
 * failure by design.
 */
export const test = base.extend({
  page: async ({ page }, use) => {
    const problems: string[] = [];
    let documentStatus = 0;

    page.on('response', (response) => {
      if (response.request().isNavigationRequest() && response.frame() === page.mainFrame()) {
        documentStatus = response.status();
      }
    });

    page.on('pageerror', (error) => {
      problems.push(`pageerror: ${error.message}`);
    });
    page.on('console', (message) => {
      if (message.type() !== 'error' && message.type() !== 'warning') {
        return;
      }

      const text = message.text();

      // Error pages log the very error they render, and the sandbox
      // certificate store does not trust the embetty server.
      const isExpectedError = documentStatus >= 400
        || /ERR_CERT_AUTHORITY_INVALID|embetty\.open-fixture-library\.org/.test(text);
      if (isExpectedError) {
        return;
      }

      problems.push(`${message.type()}: ${text}`);
    });

    await use(page);

    expect(problems, 'page-level console errors').toEqual([]);
  },
});
