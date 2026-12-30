import { defineConfig, devices } from '@playwright/test';

const port = 4390;

export default defineConfig({
  testDir: 'test/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  timeout: 15_000,
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    // Transitions are tested on their own; elsewhere they only slow the checks.
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        // Real (non-overlay) scrollbars, so the scroll lock's layout check means something.
        launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] },
      },
    },
  ],
  webServer: {
    command: 'node scripts/serve.mjs',
    url: `http://127.0.0.1:${port}/test/e2e/fixture.html`,
    env: { PORT: String(port) },
    reuseExistingServer: false,
  },
});
