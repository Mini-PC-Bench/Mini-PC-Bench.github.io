const { defineConfig, devices } = require('playwright/test');

module.exports = defineConfig({
  testDir: './tests/e2e',
  timeout: 30000,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [['html', { open: 'never' }], ['line']] : 'list',
  use: {
    baseURL: process.env.BASE_URL || 'http://127.0.0.1:8080',
    // No DOM snapshots: copying the full benchmark table at every step takes over 10 s, and past
    // the test timeout on CI. Failures still keep the steps, screenshots and video.
    trace: { mode: 'retain-on-failure', snapshots: false },
    screenshot: 'only-on-failure',
    video: 'retain-on-failure'
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] }
    }
  ],
  webServer: process.env.BASE_URL
    ? undefined
    : {
        command: 'python3 -m http.server 8080',
        url: 'http://127.0.0.1:8080',
        reuseExistingServer: true
      }
});
