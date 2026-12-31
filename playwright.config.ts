import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? '100%' : undefined,
  timeout: 30000,
  expect: {
    timeout: process.env.CI ? 10_000 : 5000,
  },
  reporter: [
    ['html', { outputFolder: 'playwright-report' }],
    ['json', { outputFile: 'test-results/results.json' }],
    ['github'],
  ],
  use: {
    baseURL: 'http://127.0.0.1:3100',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: 'bun run build && PORT=3100 bun run start',
    url: 'http://127.0.0.1:3100',
    reuseExistingServer: false,
    timeout: 300 * 1000,
    env: {
      VISITOR_SECRET: 'only-for-the-end-to-end-test-server',
      CONNECTOR_KEYS: `1:${Buffer.alloc(32).toString('base64')}`,
      CONNECTOR_GITHUB_ID: 'only-for-tests',
      CONNECTOR_GITHUB_SECRET: 'only-for-tests',
      CONNECTOR_GITHUB_SLUG: 'only-for-tests',
      CONNECTOR_LINEAR_LOCAL_ID: 'only-for-tests',
      CONNECTOR_NOTION_LOCAL_ID: 'only-for-tests',
    },
  },
});
