import { expect, test as base } from '@playwright/test';

export { expect };

const IGNORED_CONSOLE_ERROR = /ERR_CERT_AUTHORITY_INVALID|embetty\.open-fixture-library\.org/;

/**
 * Playwright test with a global console guard that fails on page errors or
 * console errors/warnings; error pages are exempt.
 */
export const test = base.extend<{ allowedConsoleErrors: string[] }>({
  allowedConsoleErrors: [[], { option: true }],
  page: async ({ allowedConsoleErrors, page }, use) => {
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
        || IGNORED_CONSOLE_ERROR.test(text)
        || allowedConsoleErrors.some((pattern) => text.includes(pattern));
      if (isExpectedError) {
        return;
      }

      problems.push(`${message.type()}: ${text}`);
    });

    await use(page);

    expect(problems, 'page-level console errors').toEqual([]);
  },
});
