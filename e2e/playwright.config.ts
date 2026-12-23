import { defineConfig, devices } from '@playwright/test';

// Set E2E_BASE_URL (and E2E_API_URL) to check a live site. Only the smoke tests run then: they
// look, and never create anything.
const live = Boolean(process.env.E2E_BASE_URL);
const app = { testIgnore: /smoke|slow/ };

export default defineConfig({
  testDir: '.',
  outputDir: '../test-results',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : 4,
  timeout: 30_000,
  // A live API may have to wake up first.
  expect: { timeout: live ? 30_000 : 10_000 },
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3100',
    actionTimeout: 10_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'smoke', testMatch: /smoke/, use: devices['Desktop Chrome'] },
    ...(live
      ? []
      : [
          { name: 'slow-network', testMatch: /slow/, use: devices['Desktop Chrome'] },
          { name: 'chrome', ...app, use: devices['Desktop Chrome'] },
          { name: 'firefox', ...app, use: devices['Desktop Firefox'] },
          { name: 'safari', ...app, use: devices['Desktop Safari'] },
          { name: 'iphone', ...app, use: devices['iPhone 15'] },
          { name: 'android', ...app, use: devices['Pixel 7'] },
          { name: 'ipad', ...app, use: devices['iPad (gen 7)'] },
        ]),
  ],
  ...(live
    ? {}
    : {
        webServer: [
          {
            command: 'npx tsx e2e/server.mts',
            cwd: '..',
            url: 'http://localhost:4100/health/ready',
            timeout: 120_000,
          },
          {
            command: 'npx next start -p 3100',
            cwd: '../apps/web',
            url: 'http://localhost:3100',
          },
        ],
      }),
});
