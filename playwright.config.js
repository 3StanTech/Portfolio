import { defineConfig, devices } from '@playwright/test';

const ci = Boolean(process.env.CI), port = Number(process.env.PORT ?? 4173);
// CI installs Playwright's own browsers; on a developer's machine the installed Chrome is used and
// WebKit is skipped unless it is asked for (WEBKIT=1, after `npx playwright install webkit`).
const chrome = ci ? {} : { channel: 'chrome' };
const webkit = ci || Boolean(process.env.WEBKIT);

export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  forbidOnly: ci,
  retries: 0,
  workers: ci ? 4 : undefined,
  reporter: ci ? [['github'], ['list']] : 'line',
  use: { baseURL: `http://127.0.0.1:${port}` },
  webServer: { command: `node tests/serve.mjs ${port}`, url: `http://127.0.0.1:${port}/`, reuseExistingServer: !ci },
  projects: [
    { name: 'chromium', testIgnore: 'speed.spec.js', use: { ...devices['Desktop Chrome'], ...chrome } },
    ...(webkit ? [{ name: 'webkit', testIgnore: ['speed.spec.js', 'pages.spec.js'], use: { ...devices['Desktop Safari'] } }] : []),
    // Alone and one at a time, so nothing else competes for the processor while it is timed.
    { name: 'speed', testMatch: 'speed.spec.js', workers: 1, fullyParallel: false, dependencies: ['chromium', ...(webkit ? ['webkit'] : [])], use: { ...devices['Desktop Chrome'], ...chrome } },
  ],
});
