import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e/browser',
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: process.env.WEBSITE_URL ?? 'http://localhost:3000/',
    trace: 'retain-on-failure',
  },
});
