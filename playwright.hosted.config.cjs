const { defineConfig, devices } = require('@playwright/test');
module.exports = defineConfig({
  testMatch: 'hosted.spec.cjs',
  timeout: 45000,
  retries: 1,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    { name: 'hosted-chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'hosted-iphone-webkit', use: { ...devices['iPhone 13'] } },
  ],
});
